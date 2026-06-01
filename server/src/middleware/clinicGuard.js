/**
 * Clinic Guard Middleware
 * 
 * Reads X-Clinic-Id header, validates the user has access,
 * and attaches req.clinicId + req.clinicRole to the request.
 * 
 * Usage: router.use(clinicGuard) — after authCheck
 * If no header is present, req.clinicId is null (unscoped).
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const clinicGuard = async (req, res, next) => {
    const clinicId = req.headers['x-clinic-id'];

    if (!clinicId) {
        req.clinicId = null;
        req.clinicRole = null;
        req.clinicPermissions = null;
        return next();
    }

    try {
        const clinic = await prisma.clinic.findUnique({
            where: { id: clinicId },
            include: {
                physician: { select: { userId: true } },
                staffMembers: {
                    where: { userId: req.user.id, isActive: true },
                    select: { role: true, permissions: true }
                }
            }
        });

        if (!clinic) {
            return res.status(404).json({ error: 'Clinic not found' });
        }

        const isOwner = clinic.physician.userId === req.user.id;
        const staffRecord = clinic.staffMembers[0];

        if (!isOwner && !staffRecord) {
            return res.status(403).json({ error: 'No access to this clinic' });
        }

        req.clinicId = clinicId;
        req.clinicRole = isOwner ? 'OWNER' : staffRecord.role;
        req.clinicPermissions = isOwner
            ? {
                canCreatePatients: true,
                canViewNotes: true,
                canEditNotes: true,
                canViewPrescriptions: true,
                canManageAppointments: true
            }
            : (staffRecord.permissions || {});

        next();
    } catch (error) {
        console.error('[ClinicGuard] Error:', error);
        return res.status(500).json({ error: 'Failed to validate clinic access' });
    }
};

module.exports = clinicGuard;
