/**
 * Clinic Permission Middleware
 * Checks if the current user has the required permission for a clinic action.
 * 
 * Usage in routes:
 *   router.get('/patients', requireClinicAccess('canViewPatientFiles'), handler)
 *   router.post('/appointments', requireClinicAccess('canManageAppointments'), handler)
 * 
 * The middleware sets req.clinicStaff and req.clinicPermissions on success.
 * Physicians bypass all permission checks (full access).
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { getPermissions } = require('../services/clinicPermissions');

/**
 * Middleware factory: require specific clinic permission.
 * Checks X-Clinic-Id header or clinicId param to determine which clinic.
 * 
 * @param {string} permission - Permission key (e.g., 'canViewPatientFiles')
 * @returns Express middleware
 */
function requireClinicAccess(permission) {
    return async (req, res, next) => {
        try {
            const userId = req.user?.id;
            if (!userId) return res.status(401).json({ error: 'Authentication required' });

            const clinicId = req.headers['x-clinic-id'] || req.query.clinicId || req.body?.clinicId;

            // Check if user is the clinic's physician (full access)
            if (clinicId) {
                const clinic = await prisma.clinic.findFirst({
                    where: { id: clinicId },
                    include: { physician: { select: { userId: true } } }
                });

                if (clinic?.physician?.userId === userId) {
                    // Physician — full access, skip permission check
                    req.clinicId = clinicId;
                    req.isPhysician = true;
                    req.clinicPermissions = {}; // all permissions
                    return next();
                }
            }

            // Check if user is a physician at any clinic (backward compat)
            const physicianProfile = await prisma.physicianProfile.findUnique({
                where: { userId },
                include: { clinics: { where: { isActive: true }, take: 1, select: { id: true } } }
            });

            if (physicianProfile) {
                req.clinicId = clinicId || physicianProfile.clinics?.[0]?.id;
                req.isPhysician = true;
                req.clinicPermissions = {};
                return next();
            }

            // Check ClinicStaff role
            const staffQuery = { userId, isActive: true };
            if (clinicId) staffQuery.clinicId = clinicId;

            const staff = await prisma.clinicStaff.findFirst({
                where: staffQuery,
                include: { clinic: { select: { id: true, name: true, physicianId: true } } }
            });

            if (!staff) {
                return res.status(403).json({ error: 'You are not staff at this clinic' });
            }

            // Get permissions for this role
            const permissions = getPermissions(staff.role, staff.permissions);

            // Check specific permission
            if (permission && !permissions[permission]) {
                return res.status(403).json({
                    error: `Insufficient permissions: ${permission} not allowed for ${staff.role}`,
                    role: staff.role,
                    requiredPermission: permission
                });
            }

            // Attach to request
            req.clinicId = staff.clinicId;
            req.clinicStaff = staff;
            req.clinicPermissions = permissions;
            req.isPhysician = false;
            req.staffRole = staff.role;

            return next();
        } catch (error) {
            console.error('[ClinicPermission] Error:', error);
            return res.status(500).json({ error: 'Permission check failed' });
        }
    };
}

/**
 * Lightweight middleware: just check if user has ANY clinic access.
 * No specific permission required.
 */
function requireAnyClinicAccess() {
    return requireClinicAccess(null);
}

module.exports = {
    requireClinicAccess,
    requireAnyClinicAccess,
};
