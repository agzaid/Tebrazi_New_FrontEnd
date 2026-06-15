/**
 * User Type Guard Middleware
 * 
 * Restricts endpoints to specific user types (PHYSICIAN, PATIENT, ADMIN).
 * Must be used AFTER authenticateJWT.
 *
 * Usage:
 *   router.post('/prescriptions', authenticateJWT, requireUserType('PHYSICIAN'), ...)
 *   router.post('/book', authenticateJWT, requireUserType('PATIENT'), ...)
 */
function requireUserType(...allowedTypes) {
    return (req, res, next) => {
        if (!req.user || !req.user.userType) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        if (!allowedTypes.includes(req.user.userType)) {
            return res.status(403).json({
                error: `Access denied. This endpoint is restricted to: ${allowedTypes.join(', ')}`
            });
        }
        next();
    };
}

module.exports = requireUserType;
