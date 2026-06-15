/**
 * Audit Middleware
 * 
 * Logs critical operations (CREATE, UPDATE, DELETE) to the activity_logs table.
 * Fire-and-forget: never blocks the response, never fails the request.
 *
 * Usage:
 *   router.post('/visits', auditLog('CREATE', 'visit'), handler);
 *   router.delete('/clinics/:id', auditLog('DELETE', 'clinic'), handler);
 */

const prisma = require('../lib/prisma');

/**
 * Create audit middleware for a specific action and resource type.
 * Intercepts res.json() to capture the resource ID from the response.
 */
function auditLog(action, resource) {
    return (req, res, next) => {
        const originalJson = res.json.bind(res);
        res.json = (data) => {
            // Only log successful operations
            if (res.statusCode < 400 && req.user?.id) {
                const resourceId = req.params?.id || data?.id || null;
                prisma.activityLog.create({
                    data: {
                        userId: req.user.id,
                        action,
                        resource,
                        resourceId: resourceId ? String(resourceId) : null,
                        metadata: {
                            method: req.method,
                            path: req.originalUrl,
                            ...(req.body?.reason ? { reason: req.body.reason } : {}),
                        },
                        ipAddress: req.ip || req.connection?.remoteAddress || null,
                        userAgent: req.get('User-Agent')?.slice(0, 256) || null,
                    }
                }).catch(() => {}); // Fire-and-forget — never block the response
            }
            return originalJson(data);
        };
        next();
    };
}

/**
 * Log a manual audit event (for use inside route handlers).
 */
async function logAudit(userId, action, resource, resourceId, metadata = {}) {
    try {
        await prisma.activityLog.create({
            data: {
                userId,
                action,
                resource,
                resourceId: resourceId ? String(resourceId) : null,
                metadata,
            }
        });
    } catch {
        // Silent — audit never breaks the app
    }
}

module.exports = { auditLog, logAudit };
