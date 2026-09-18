/**
 * Social Graph — Doctor-Patient Connections
 *
 * Facebook-style friend system for healthcare.
 * Either party can initiate; the other accepts/rejects.
 * Physicians see "My Patients", patients see "My Doctors".
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const prisma = require('../lib/prisma');
const logger = require('../lib/logger');
const { cacheMiddleware } = require('../lib/cacheMiddleware');



router.use(authCheck);

// ============================================================================
// LIST CONNECTIONS
// ============================================================================

/**
 * GET /api/connections
 * Returns all connections for the current user (physician or patient).
 * Query: ?status=ACCEPTED|PENDING|REJECTED (default: all)
 *        ?search=<name> — filter by patient/physician name
 * Staff users with X-Clinic-Id see the physician's patients instead.
 */
router.get('/', cacheMiddleware(15), async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;
        const statusFilter = req.query.status;
        const searchQ = req.query.search?.trim();
        const clinicIdHeader = req.headers['x-clinic-id'] || req.query.clinicId;

        const where = {};
        if (statusFilter) where.status = statusFilter;

        let connections;

        // Staff context: search the physician's patients
        if (userType !== 'PHYSICIAN' && clinicIdHeader) {
            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId: clinicIdHeader, isActive: true }
            });
            if (staffRecord) {
                const clinic = await prisma.clinic.findUnique({
                    where: { id: clinicIdHeader },
                    include: { physician: { select: { userId: true } } }
                });
                if (clinic?.physician?.userId) {
                    connections = await prisma.doctorPatientConnection.findMany({
                        where: {
                            physicianUserId: clinic.physician.userId,
                            ...where,
                            ...(searchQ ? {
                                patientUser: {
                                    displayName: { contains: searchQ, mode: 'insensitive' }
                                }
                            } : {})
                        },
                        include: {
                            patientUser: {
                                select: { id: true, displayName: true, email: true, phone: true }
                            },
                            subprofile: {
                                select: { id: true, name: true, relation: true, dateOfBirth: true, gender: true }
                            }
                        },
                        orderBy: { createdAt: 'desc' }
                    });
                    return res.json(connections);
                }
            }
        }

        if (userType === 'PHYSICIAN') {
            connections = await prisma.doctorPatientConnection.findMany({
                where: { physicianUserId: userId, subprofileId: null, ...where },
                include: {
                    patientUser: {
                        select: { id: true, displayName: true, email: true, phone: true }
                    },
                    subprofile: {
                        select: { id: true, name: true, relation: true, dateOfBirth: true, gender: true }
                    }
                },
                orderBy: { createdAt: 'desc' }
            });
        } else {
            // Patient or others — show their doctor connections
            connections = await prisma.doctorPatientConnection.findMany({
                where: { patientUserId: userId, ...where },
                include: {
                    physicianUser: {
                        select: {
                            id: true, displayName: true, email: true, phone: true,
                            physicianProfile: {
                                select: { specialty: true, verified: true }
                            }
                        }
                    },
                    subprofile: {
                        select: { id: true, name: true, relation: true }
                    }
                },
                orderBy: { createdAt: 'desc' }
            });
        }

        return res.json(connections);
    } catch (error) {
        logger.error({ err: error }, '[Connections] List error');
        return res.status(500).json({ error: 'Failed to list connections' });
    }
});

// ============================================================================
// REQUEST CONNECTION
// ============================================================================

/**
 * POST /api/connections/request
 * Send a connection request.
 * Body: { targetEmail, subprofileId?, clinicId? }
 * Physician, patient, or clinic staff can initiate.
 */
router.post('/request', async (req, res) => {
    try {
        const { targetEmail, subprofileId, clinicId } = req.body;
        const userId = req.user.id;
        let userType = req.user.userType;
        let actingAsPhysicianId = null;

        if (!targetEmail) {
            return res.status(400).json({ error: 'Target email is required' });
        }

        // Staff fallback: resolve physician from clinic
        const staffClinicId = clinicId || req.headers['x-clinic-id'];
        if (userType !== 'PHYSICIAN' && staffClinicId) {
            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId: staffClinicId, isActive: true }
            });
            if (staffRecord) {
                const clinic = await prisma.clinic.findUnique({
                    where: { id: staffClinicId },
                    include: { physician: { select: { userId: true } } }
                });
                if (clinic?.physician?.userId) {
                    actingAsPhysicianId = clinic.physician.userId;
                }
            }
        }

        // Find target user
        const targetUser = await prisma.user.findUnique({
            where: { email: targetEmail },
            select: { id: true, userType: true, displayName: true }
        });

        if (!targetUser) {
            return res.status(404).json({ error: 'User not found. They must register on Tebrazi first.' });
        }

        // Determine physician and patient sides
        let physicianUserId, patientUserId;

        if (actingAsPhysicianId && targetUser.userType === 'PATIENT') {
            // Staff acting on behalf of physician
            physicianUserId = actingAsPhysicianId;
            patientUserId = targetUser.id;
        } else if (userType === 'PHYSICIAN' && targetUser.userType === 'PATIENT') {
            physicianUserId = userId;
            patientUserId = targetUser.id;
        } else if (userType === 'PATIENT' && targetUser.userType === 'PHYSICIAN') {
            physicianUserId = targetUser.id;
            patientUserId = userId;
        } else {
            return res.status(400).json({
                error: 'Connections must be between a physician and a patient'
            });
        }

        // Check for existing connection
        const existing = await prisma.doctorPatientConnection.findFirst({
            where: {
                physicianUserId,
                patientUserId,
                subprofileId: subprofileId || null
            }
        });

        if (existing) {
            if (existing.status === 'ACCEPTED') {
                return res.status(409).json({ error: 'Already connected' });
            }
            if (existing.status === 'PENDING') {
                return res.status(409).json({ error: 'Connection request already pending' });
            }
            // If REJECTED, allow re-request by updating
            const updated = await prisma.doctorPatientConnection.update({
                where: { id: existing.id },
                data: { status: 'PENDING', initiatedBy: userId }
            });
            return res.json({ ...updated, message: 'Connection request re-sent' });
        }

        const connection = await prisma.doctorPatientConnection.create({
            data: {
                physicianUserId,
                patientUserId,
                subprofileId: subprofileId || null,
                status: 'PENDING',
                initiatedBy: userId
            },
            include: {
                physicianUser: { select: { displayName: true, email: true } },
                patientUser: { select: { displayName: true, email: true } }
            }
        });

        return res.status(201).json(connection);
    } catch (error) {
        logger.error({ err: error }, '[Connections] Request error');
        return res.status(500).json({ error: 'Failed to send connection request' });
    }
});

// ============================================================================
// ACCEPT / REJECT
// ============================================================================

/**
 * PUT /api/connections/:id/accept
 */
router.put('/:id/accept', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const conn = await prisma.doctorPatientConnection.findUnique({ where: { id } });
        if (!conn) return res.status(404).json({ error: 'Connection not found' });

        // Only the non-initiator can accept
        if (conn.initiatedBy === userId) {
            return res.status(400).json({ error: 'Cannot accept your own request' });
        }

        // Must be one of the two parties
        if (conn.physicianUserId !== userId && conn.patientUserId !== userId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        if (conn.status !== 'PENDING') {
            return res.status(400).json({ error: `Connection is already ${conn.status.toLowerCase()}` });
        }

        const updated = await prisma.doctorPatientConnection.update({
            where: { id },
            data: { status: 'ACCEPTED', connectedAt: new Date() }
        });

        return res.json({ ...updated, message: 'Connection accepted' });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Accept error');
        return res.status(500).json({ error: 'Failed to accept connection' });
    }
});

/**
 * PUT /api/connections/:id/reject
 */
router.put('/:id/reject', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const conn = await prisma.doctorPatientConnection.findUnique({ where: { id } });
        if (!conn) return res.status(404).json({ error: 'Connection not found' });

        if (conn.physicianUserId !== userId && conn.patientUserId !== userId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const updated = await prisma.doctorPatientConnection.update({
            where: { id },
            data: { status: 'REJECTED' }
        });

        return res.json({ ...updated, message: 'Connection rejected' });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Reject error');
        return res.status(500).json({ error: 'Failed to reject connection' });
    }
});

// ============================================================================
// ASSIGN / UNASSIGN DOCTOR TO FAMILY SUBPROFILE
// ============================================================================

/**
 * POST /api/connections/assign-subprofile
 * Patient assigns one of their connected doctors to a family member.
 * Body: { physicianUserId, subprofileId }
 */
router.post('/assign-subprofile', async (req, res) => {
    try {
        const userId = req.user.id;
        const { physicianUserId, subprofileId } = req.body;

        if (!physicianUserId || !subprofileId) {
            return res.status(400).json({ error: 'physicianUserId and subprofileId are required' });
        }

        // Verify the patient owns this subprofile
        const profile = await prisma.patientProfile.findUnique({ where: { userId } });
        if (!profile) return res.status(400).json({ error: 'Patient profile not found' });

        const subprofile = await prisma.familySubprofile.findFirst({
            where: { id: subprofileId, patientProfileId: profile.id }
        });
        if (!subprofile) return res.status(404).json({ error: 'Family member not found' });

        // Verify there's an accepted parent connection with this doctor
        const parentConn = await prisma.doctorPatientConnection.findFirst({
            where: { physicianUserId, patientUserId: userId, subprofileId: null, status: 'ACCEPTED' }
        });
        if (!parentConn) {
            return res.status(400).json({ error: 'You must be connected to this doctor first' });
        }

        // Check if already assigned
        const existing = await prisma.doctorPatientConnection.findFirst({
            where: { physicianUserId, patientUserId: userId, subprofileId }
        });
        if (existing) {
            return res.status(409).json({ error: 'This doctor is already assigned to this family member' });
        }

        const connection = await prisma.doctorPatientConnection.create({
            data: {
                physicianUserId,
                patientUserId: userId,
                subprofileId,
                status: 'ACCEPTED',
                initiatedBy: userId,
                connectedAt: new Date()
            },
            include: {
                physicianUser: {
                    select: {
                        id: true, displayName: true,
                        physicianProfile: { select: { specialty: true } }
                    }
                },
                subprofile: { select: { id: true, name: true, relation: true } }
            }
        });

        return res.status(201).json(connection);
    } catch (error) {
        logger.error({ err: error }, '[Connections] Assign subprofile error');
        return res.status(500).json({ error: 'Failed to assign doctor to family member' });
    }
});

/**
 * DELETE /api/connections/unassign-subprofile/:subprofileId/:physicianUserId
 * Patient removes a doctor assignment from a family member.
 */
router.delete('/unassign-subprofile/:subprofileId/:physicianUserId', async (req, res) => {
    try {
        const userId = req.user.id;
        const { subprofileId, physicianUserId } = req.params;

        const conn = await prisma.doctorPatientConnection.findFirst({
            where: { physicianUserId, patientUserId: userId, subprofileId }
        });
        if (!conn) return res.status(404).json({ error: 'Assignment not found' });

        await prisma.doctorPatientConnection.delete({ where: { id: conn.id } });
        return res.json({ message: 'Doctor unassigned from family member' });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Unassign subprofile error');
        return res.status(500).json({ error: 'Failed to unassign doctor' });
    }
});

// ============================================================================
// REMOVE CONNECTION
// ============================================================================

/**
 * DELETE /api/connections/:id
 * Either party can disconnect.
 */
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        let conn = await prisma.doctorPatientConnection.findUnique({ where: { id } });

        // Fallback: if id looks like a user ID (not a connection ID),
        // try to find the connection by physician+patient user IDs
        if (!conn) {
            conn = await prisma.doctorPatientConnection.findFirst({
                where: {
                    OR: [
                        { physicianUserId: userId, patientUserId: id },
                        { patientUserId: userId, physicianUserId: id }
                    ]
                }
            });
        }

        if (!conn) return res.status(404).json({ error: 'Connection not found' });

        if (conn.physicianUserId !== userId && conn.patientUserId !== userId) {
            return res.status(403).json({ error: 'Access denied' });
        }

        await prisma.doctorPatientConnection.delete({ where: { id: conn.id } });
        return res.json({ message: 'Connection removed' });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Delete error');
        return res.status(500).json({ error: 'Failed to remove connection' });
    }
});

// ============================================================================
// SEARCH (find physicians or patients to connect with)
// ============================================================================

/**
 * GET /api/connections/search?q=<name or email>
 * Physicians search for patients, patients search for physicians.
 */
router.get('/search', async (req, res) => {
    try {
        const { q, clinicId } = req.query;
        if (!q || q.length < 2) {
            return res.json([]);
        }

        const userId = req.user.id;
        let userType = req.user.userType;
        let actingAsPhysicianId = null;

        // Staff context: search for patients on behalf of physician
        const staffClinicId = clinicId || req.headers['x-clinic-id'];
        if (userType !== 'PHYSICIAN' && staffClinicId) {
            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId: staffClinicId, isActive: true }
            });
            if (staffRecord) {
                const clinic = await prisma.clinic.findUnique({
                    where: { id: staffClinicId },
                    include: { physician: { select: { userId: true } } }
                });
                if (clinic?.physician?.userId) {
                    actingAsPhysicianId = clinic.physician.userId;
                    userType = 'PHYSICIAN'; // act as physician for search
                }
            }
        }

        const targetType = userType === 'PHYSICIAN' ? 'PATIENT' : 'PHYSICIAN';

        const users = await prisma.user.findMany({
            where: {
                userType: targetType,
                active: true,
                OR: [
                    { displayName: { contains: q, mode: 'insensitive' } },
                    { email: { contains: q, mode: 'insensitive' } },
                    { phone: { contains: q, mode: 'insensitive' } }
                ]
            },
            select: {
                id: true,
                displayName: true,
                email: true,
                phone: true,
                userType: true,
                createdAt: true
            },
            take: 10
        });

        // Enrich with connection status (use physician ID for staff context)
        const lookupId = actingAsPhysicianId || userId;
        const existingConns = await prisma.doctorPatientConnection.findMany({
            where: {
                OR: [
                    { physicianUserId: lookupId, patientUserId: { in: users.map(u => u.id) } },
                    { patientUserId: lookupId, physicianUserId: { in: users.map(u => u.id) } }
                ]
            },
            select: { physicianUserId: true, patientUserId: true, status: true }
        });

        const enriched = users.map(u => {
            const conn = existingConns.find(c => c.physicianUserId === u.id || c.patientUserId === u.id);
            return { ...u, connectionStatus: conn?.status || null };
        });

        return res.json(enriched);
    } catch (error) {
        logger.error({ err: error }, '[Connections] Search error');
        return res.status(500).json({ error: 'Search failed' });
    }
});

// ============================================================================
// QUICK ADD BY PHONE (Physician-initiated, auto-accept)
// ============================================================================

/**
 * POST /api/connections/add-by-phone
 * Physician enters a phone number:
 *   - If a PATIENT account exists → auto-create ACCEPTED connection
 *   - If not found → return { found: false } so client shows create form
 */
router.post('/add-by-phone', async (req, res) => {
    try {
        const userId = req.user.id;
        if (req.user.userType !== 'PHYSICIAN') {
            return res.status(403).json({ error: 'Only physicians can add patients' });
        }

        const { phone } = req.body;
        if (!phone) return res.status(400).json({ error: 'Phone number is required' });

        const normalizedPhone = phone.replace(/[\s\-]/g, '');

        // Look up existing PATIENT account by phone
        const patient = await prisma.user.findFirst({
            where: {
                phone: normalizedPhone,
                userType: 'PATIENT',
                active: true,
            },
            select: { id: true, displayName: true, email: true, phone: true, profilePictureUrl: true }
        });

        if (!patient) {
            return res.json({ found: false, phone: normalizedPhone });
        }

        // Check if already connected
        const existingConn = await prisma.doctorPatientConnection.findFirst({
            where: { physicianUserId: userId, patientUserId: patient.id }
        });

        if (existingConn) {
            return res.json({
                found: true,
                alreadyConnected: true,
                patient,
                connectionStatus: existingConn.status,
                message: `${patient.displayName} is already in your patient list`
            });
        }

        // Auto-create ACCEPTED connection (no approval needed)
        const connection = await prisma.doctorPatientConnection.create({
            data: {
                physicianUserId: userId,
                patientUserId: patient.id,
                status: 'ACCEPTED',
                initiatedBy: userId,
                connectedAt: new Date(),
            }
        });

        // Notify patient
        const { createNotification } = require('../services/notificationService');
        const physician = await prisma.user.findUnique({
            where: { id: userId },
            select: { displayName: true }
        });
        await createNotification({
            userId: patient.id,
            type: 'CONNECTION_ACCEPTED',
            title: 'New Doctor Connection',
            message: `Dr. ${physician?.displayName || 'Your Doctor'} has added you as a patient.`,
            data: { physicianUserId: userId },
        }).catch(() => {}); // Non-blocking

        return res.json({
            found: true,
            alreadyConnected: false,
            patient,
            connection: { id: connection.id, status: connection.status },
            message: `${patient.displayName} added to your patient list`
        });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Add by phone error');
        return res.status(500).json({ error: 'Failed to add patient' });
    }
});

// ============================================================================
// CREATE PATIENT (Physician-initiated, no app required)
// ============================================================================

/**
 * POST /api/connections/create-patient
 * Physician or staff creates a patient account directly. Patient doesn't need the app.
 * Auto-connects and creates SELF subprofile. Patient can later claim via password reset.
 */
router.post('/create-patient', async (req, res) => {
    try {
        const userId = req.user.id;
        let physicianUserId = null;
        let physicianDisplayName = null;

        if (req.user.userType === 'PHYSICIAN') {
            physicianUserId = userId;
        } else {
            // Staff fallback
            const staffClinicId = req.body.clinicId || req.headers['x-clinic-id'];
            if (!staffClinicId) return res.status(400).json({ error: 'clinicId is required for staff' });
            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId: staffClinicId, isActive: true }
            });
            if (!staffRecord) return res.status(403).json({ error: 'Not authorized' });
            const clinic = await prisma.clinic.findUnique({
                where: { id: staffClinicId },
                include: { physician: { select: { userId: true } } }
            });
            if (!clinic?.physician?.userId) return res.status(404).json({ error: 'Clinic physician not found' });
            physicianUserId = clinic.physician.userId;
        }

        const { name, phone, email, dateOfBirth, gender, address, whatsappNumber } = req.body;
        if (!name) return res.status(400).json({ error: 'Patient name is required' });
        if (!phone && !email) return res.status(400).json({ error: 'Phone or email is required' });

        // Generate a placeholder email if none provided (phone-based identifier)
        const patientEmail = email || `patient-${phone.replace(/[^0-9]/g, '')}@tebrazi.local`;

        // Check if user already exists
        const existing = await prisma.user.findFirst({
            where: { OR: [{ email: patientEmail }, ...(phone ? [{ phone }] : [])] }
        });
        if (existing) {
            return res.status(409).json({ error: 'A patient with this email or phone already exists. Search for them instead.' });
        }

        // Create patient account with random password (they'll reset later)
        const bcrypt = require('bcrypt');
        const crypto = require('crypto');
        const tempPassword = crypto.randomBytes(16).toString('hex');
        const passwordHash = await bcrypt.hash(tempPassword, 10);

        // Get physician's organization
        const physician = await prisma.user.findUnique({
            where: { id: physicianUserId },
            select: { currentOrganizationId: true, displayName: true }
        });

        const newPatient = await prisma.user.create({
            data: {
                displayName: name,
                email: patientEmail,
                phone: phone || null,
                passwordHash,
                userType: 'PATIENT',
                role: 'USER',
                currentOrganizationId: physician?.currentOrganizationId || null,
            }
        });

        // Create patient profile (required by FamilySubprofile relation)
        const patientProfile = await prisma.patientProfile.create({
            data: {
                userId: newPatient.id,
                address: address || null,
                whatsappNumber: whatsappNumber || null,
            }
        });

        // Create SELF subprofile
        await prisma.familySubprofile.create({
            data: {
                patientProfileId: patientProfile.id,
                name: name,
                relation: 'SELF',
                dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
                gender: gender || null,
            }
        });

        // Auto-connect physician ↔ patient (skip pending, direct ACCEPTED)
        await prisma.doctorPatientConnection.create({
            data: {
                physicianUserId,
                patientUserId: newPatient.id,
                status: 'ACCEPTED',
                initiatedBy: physicianUserId,
                connectedAt: new Date(),
            }
        });

        // Send notification
        const { createNotification } = require('../services/notificationService');
        await createNotification({
            userId: newPatient.id,
            type: 'CONNECTION_ACCEPTED',
            title: 'Welcome to Tebrazi',
            message: `Dr. ${physician?.displayName || 'Your Doctor'} has added you as a patient.`,
            data: { physicianUserId },
        });

        return res.json({
            success: true,
            patient: {
                id: newPatient.id,
                displayName: newPatient.displayName,
                email: newPatient.email,
                phone: newPatient.phone,
            },
            message: 'Patient created and connected successfully'
        });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Create patient error');
        return res.status(500).json({ error: 'Failed to create patient' });
    }
});

// ============================================================================
// CREATE CLINIC PATIENT (Walk-in — no Tebrazi account required)
// ============================================================================

/**
 * POST /api/connections/clinic-patients
 * Physician or clinic staff creates a local patient chart for a walk-in patient.
 * No platform account is created. The chart can be linked to a Tebrazi
 * account later via /link-account.
 */
router.post('/clinic-patients', async (req, res) => {
    try {
        const userId = req.user.id;
        const { name, phone, email, dateOfBirth, gender, bloodType, allergies, chronicConditions, notes, clinicId } = req.body;
        if (!name || !name.trim()) return res.status(400).json({ error: 'Patient name is required' });

        // Resolve physician & clinic: direct physician or staff fallback
        let resolvedPhysicianUserId = null;
        let resolvedClinicId = clinicId || null;

        if (req.user.userType === 'PHYSICIAN') {
            resolvedPhysicianUserId = userId;
            if (!resolvedClinicId) {
                const physician = await prisma.physicianProfile.findUnique({
                    where: { userId },
                    include: { clinics: { take: 1, select: { id: true } } }
                });
                resolvedClinicId = physician?.clinics?.[0]?.id || null;
            }
        } else {
            // Staff fallback: resolve physician from clinic assignment
            const staffClinicId = resolvedClinicId || req.headers['x-clinic-id'];
            if (!staffClinicId) return res.status(400).json({ error: 'clinicId is required for staff' });

            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId: staffClinicId, isActive: true }
            });
            if (!staffRecord) return res.status(403).json({ error: 'Not authorized' });

            const clinic = await prisma.clinic.findUnique({
                where: { id: staffClinicId },
                include: { physician: { select: { userId: true } } }
            });
            if (!clinic) return res.status(404).json({ error: 'Clinic not found' });
            resolvedPhysicianUserId = clinic.physician.userId;
            resolvedClinicId = staffClinicId;
        }

        const patient = await prisma.clinicPatient.create({
            data: {
                physicianUserId: resolvedPhysicianUserId,
                clinicId: resolvedClinicId,
                name: name.trim(),
                phone: phone?.trim() || null,
                email: email?.trim() || null,
                dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
                gender: gender || null,
                bloodType: bloodType || null,
                allergies: Array.isArray(allergies) ? allergies : [],
                chronicConditions: Array.isArray(chronicConditions) ? chronicConditions : [],
                notes: notes?.trim() || null,
                isActive: true,
            }
        });

        return res.status(201).json({ success: true, patient, message: `${patient.name} added successfully` });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Create clinic patient error');
        return res.status(500).json({ error: 'Failed to create patient file' });
    }
});

// ============================================================================
// LIST CLINIC PATIENTS
// ============================================================================

router.get('/clinic-patients', async (req, res) => {
    try {
        const userId = req.user.id;

        // Resolve physician: direct or staff fallback
        let physicianUserId = null;
        if (req.user.userType === 'PHYSICIAN') {
            physicianUserId = userId;
        } else {
            const staffClinicId = req.query.clinicId || req.headers['x-clinic-id'];
            if (staffClinicId) {
                const staffRecord = await prisma.clinicStaff.findFirst({
                    where: { userId, clinicId: staffClinicId, isActive: true }
                });
                if (staffRecord) {
                    const clinic = await prisma.clinic.findUnique({
                        where: { id: staffClinicId },
                        include: { physician: { select: { userId: true } } }
                    });
                    physicianUserId = clinic?.physician?.userId || null;
                }
            }
        }
        if (!physicianUserId) return res.json([]);

        const patients = await prisma.clinicPatient.findMany({
            where: { physicianUserId, isActive: true },
            orderBy: { name: 'asc' },
            include: { _count: { select: { visits: true } } }
        });

        return res.json(patients);
    } catch (error) {
        logger.error({ err: error }, '[Connections] List clinic patients error');
        return res.status(500).json({ error: 'Failed to load clinic patients' });
    }
});

// ============================================================================
// LINK CLINIC PATIENT TO TEBRAZI ACCOUNT
// ============================================================================

/**
 * DELETE /api/connections/clinic-patients/:id
 * Deletes a clinic patient file (physician-owned, non-platform patient).
 * Only the physician who created the record can delete it.
 */
router.delete('/clinic-patients/:id', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        // Verify ownership
        const patient = await prisma.clinicPatient.findFirst({
            where: { id, physicianUserId: userId },
        });

        if (!patient) {
            return res.status(404).json({ error: 'Patient file not found or not authorized' });
        }

        // Delete related records first (visits, appointments, etc.), then the patient
        await prisma.$transaction(async (tx) => {
            // Delete related visits for this clinic patient
            await tx.visit.deleteMany({ where: { clinicPatientId: id } });
            // Delete related appointments
            await tx.appointment.deleteMany({ where: { clinicPatientId: id } });
            // Delete patient notes
            await tx.patientNote.deleteMany({ where: { clinicPatientId: id } });
            // Delete patient tags
            await tx.patientTag.deleteMany({ where: { clinicPatientId: id } });
            // Delete the clinic patient record
            await tx.clinicPatient.delete({ where: { id } });
        });

        return res.json({ success: true, message: `${patient.name} deleted successfully` });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Delete clinic patient error');
        return res.status(500).json({ error: 'Failed to delete patient file' });
    }
});

/**
 * POST /api/connections/link-account
 * Links a ClinicPatient to a real Tebrazi User account.
 * Once linked, shared data (Rx, investigations) flows to the patient's app.
 */
router.post('/link-account', async (req, res) => {
    try {
        const userId = req.user.id;
        if (req.user.userType !== 'PHYSICIAN') {
            return res.status(403).json({ error: 'Only physicians can link accounts' });
        }

        const { clinicPatientId, patientEmail, patientPhone } = req.body;
        if (!clinicPatientId) return res.status(400).json({ error: 'clinicPatientId is required' });
        if (!patientEmail && !patientPhone) return res.status(400).json({ error: 'Patient email or phone is required' });

        // Verify clinic patient belongs to this physician
        const cp = await prisma.clinicPatient.findFirst({
            where: { id: clinicPatientId, physicianUserId: userId }
        });
        if (!cp) return res.status(404).json({ error: 'Clinic patient not found' });
        if (cp.linkedUserId) return res.status(409).json({ error: 'Already linked to an account' });

        // Find the Tebrazi user
        const targetUser = await prisma.user.findFirst({
            where: {
                userType: 'PATIENT',
                active: true,
                OR: [
                    ...(patientEmail ? [{ email: patientEmail }] : []),
                    ...(patientPhone ? [{ phone: patientPhone }] : [])
                ]
            },
            select: { id: true, displayName: true, email: true }
        });
        if (!targetUser) return res.status(404).json({ error: 'No Tebrazi account found with that email/phone' });

        // Link the clinic patient to the user
        await prisma.clinicPatient.update({
            where: { id: clinicPatientId },
            data: { linkedUserId: targetUser.id, linkedAt: new Date() }
        });

        // Also create a DoctorPatientConnection if not exists
        const existingConn = await prisma.doctorPatientConnection.findFirst({
            where: { physicianUserId: userId, patientUserId: targetUser.id }
        });
        if (!existingConn) {
            await prisma.doctorPatientConnection.create({
                data: {
                    physicianUserId: userId,
                    patientUserId: targetUser.id,
                    status: 'ACCEPTED',
                    initiatedBy: userId,
                    connectedAt: new Date()
                }
            });
        }

        return res.json({
            success: true,
            linkedUser: { id: targetUser.id, displayName: targetUser.displayName, email: targetUser.email },
            message: `Linked to ${targetUser.displayName}'s Tebrazi account`
        });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Link account error');
        return res.status(500).json({ error: 'Failed to link account' });
    }
});

// ============================================================================
// INVITE PATIENT BY EMAIL
// ============================================================================

router.post('/invite-email', async (req, res) => {
    try {
        const { email } = req.body;
        if (!email) return res.status(400).json({ error: 'Email is required' });

        const physician = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: { displayName: true }
        });

        // Generate invite token from physician ID
        const crypto = require('crypto');
        const token = crypto.createHash('sha256').update(`physician-invite-${req.user.id}`).digest('hex').slice(0, 16);
        const signupUrl = `${process.env.CLIENT_URL || 'http://localhost:5174'}/signup?ref=dr-${token}&physician=${req.user.id}`;

        const { sendEmail } = require('../services/emailService');
        await sendEmail({
            to: email,
            subject: `Dr. ${physician?.displayName || 'Your Doctor'} invited you to Tebrazi`,
            html: `
                <div style="font-family:Arial,sans-serif;max-width:500px;margin:0 auto;padding:24px">
                    <h2 style="color:#E0AA3E">You've been invited to Tebrazi</h2>
                    <p>Dr. <strong>${physician?.displayName || 'Your Doctor'}</strong> has invited you to join Tebrazi — your secure digital health platform.</p>
                    <p>Create your account to connect with your doctor, access your medical records, prescriptions, and more.</p>
                    <a href="${signupUrl}" style="display:inline-block;padding:12px 28px;background:#E0AA3E;color:#000;text-decoration:none;border-radius:8px;font-weight:bold;margin:16px 0">Create Account</a>
                    <p style="color:#888;font-size:12px">If you didn't expect this invitation, you can safely ignore this email.</p>
                </div>
            `,
            text: `Dr. ${physician?.displayName} invited you to Tebrazi. Sign up at: ${signupUrl}`
        });

        return res.json({ success: true, message: 'Invitation sent' });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Invite email error');
        return res.status(500).json({ error: 'Failed to send invitation' });
    }
});

// ============================================================================
// PHYSICIAN INVITE LINK & QR
// ============================================================================

router.get('/invite-link', async (req, res) => {
    try {
        const crypto = require('crypto');
        const token = crypto.createHash('sha256').update(`physician-invite-${req.user.id}`).digest('hex').slice(0, 16);
        const physician = await prisma.user.findUnique({
            where: { id: req.user.id },
            select: { displayName: true }
        });
        const baseUrl = process.env.CLIENT_URL || 'http://localhost:5174';
        const inviteUrl = `${baseUrl}/signup?ref=dr-${token}&physician=${req.user.id}`;

        return res.json({
            inviteUrl,
            physicianName: physician?.displayName || 'Doctor',
            token: `dr-${token}`
        });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Invite link error');
        return res.status(500).json({ error: 'Failed to generate link' });
    }
});

// ============================================================================
// PATIENT CLINICAL SUMMARIES (Physician Dashboard)
// ============================================================================

/**
 * GET /api/connections/patient-summaries
 * Returns clinical context for all connected patients:
 * lastVisit, visitCount, conditionsCount, medsCount, familyCount, followUpStatus, unreadMsgs
 */
router.get('/patient-summaries', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json({});

        const connections = await prisma.doctorPatientConnection.findMany({
            where: { physicianUserId: userId, status: 'ACCEPTED' },
            select: { patientUserId: true }
        });

        const patientIds = [...new Set(connections.map(c => c.patientUserId))];
        const summaries = {};
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        // Process all patients concurrently instead of sequentially
        const summaryEntries = await Promise.allSettled(patientIds.map(async (pid) => {
            const [lastVisit, visitCount, conditions, meds, familyCount, overdueFollowUp, unread] = await Promise.all([
                prisma.visit.findFirst({
                    where: { physicianId: physician.id, patientUserId: pid },
                    orderBy: { visitDate: 'desc' },
                    select: { visitDate: true, chiefComplaint: true }
                }),
                prisma.visit.count({
                    where: { physicianId: physician.id, patientUserId: pid }
                }),
                prisma.chronicCondition.count({
                    where: { subprofile: { patientProfile: { userId: pid } } }
                }),
                prisma.currentMedication.count({
                    where: { subprofile: { patientProfile: { userId: pid } } }
                }),
                // Count only family members this physician has access to
                // (subprofile connections + visited subprofiles)
                (async () => {
                    const [subConns, visitedSubs] = await Promise.all([
                        prisma.doctorPatientConnection.findMany({
                            where: { physicianUserId: userId, patientUserId: pid, subprofileId: { not: null }, status: 'ACCEPTED' },
                            select: { subprofileId: true }
                        }),
                        prisma.visit.findMany({
                            where: { patientUserId: pid, physicianId: physician.id, subprofileId: { not: null } },
                            select: { subprofileId: true },
                            distinct: ['subprofileId']
                        })
                    ]);
                    return new Set([...subConns.map(c => c.subprofileId), ...visitedSubs.map(v => v.subprofileId)]).size;
                })(),
                prisma.visit.findFirst({
                    where: {
                        physicianId: physician.id,
                        patientUserId: pid,
                        status: 'COMPLETED',
                        followUpDate: { lte: today }
                    },
                    select: { followUpDate: true }
                }),
                prisma.message.count({
                    where: {
                        senderUserId: pid,
                        receiverUserId: userId,
                        isRead: false
                    }
                })
            ]);

            return [pid, {
                lastVisitDate: lastVisit?.visitDate || null,
                lastComplaint: lastVisit?.chiefComplaint || null,
                visitCount,
                conditionsCount: conditions,
                medsCount: meds,
                familyCount, // already excludes SELF
                hasOverdueFollowUp: !!overdueFollowUp,
                followUpDate: overdueFollowUp?.followUpDate || null,
                unreadMessages: unread
            }];
        }));

        for (const result of summaryEntries) {
            if (result.status === 'fulfilled') {
                const [pid, data] = result.value;
                summaries[pid] = data;
            }
        }

        return res.json(summaries);
    } catch (error) {
        logger.error({ err: error }, '[Connections] Patient summaries error');
        return res.status(500).json({ error: 'Failed to load summaries' });
    }
});

// ============================================================================
// FULL PATIENT CHART (Physician opens patient file)
// ============================================================================

/**
 * GET /api/connections/clinic-patients/:id/full-chart
 * Aggregates ALL clinical data for a single patient (ClinicPatient or connected User).
 */
router.get('/clinic-patients/:id/full-chart', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        // Resolve physician: direct or via clinic staff
        let physicianUserId = userId;
        let physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) {
            // Staff fallback: resolve physician from clinic context
            const clinicId = req.headers['x-clinic-id'];
            if (!clinicId) return res.status(403).json({ error: 'Access denied' });
            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId, isActive: true }
            });
            if (!staffRecord) return res.status(403).json({ error: 'Not authorized for this clinic' });
            const clinic = await prisma.clinic.findUnique({
                where: { id: clinicId },
                select: { physicianId: true, physician: { select: { userId: true } } }
            });
            if (!clinic?.physicianId) return res.status(404).json({ error: 'Clinic physician not found' });
            physician = await prisma.physicianProfile.findUnique({ where: { id: clinic.physicianId } });
            physicianUserId = clinic.physician.userId;
        }
        if (!physician) return res.status(400).json({ error: 'No physician profile' });

        // Try ClinicPatient first
        let clinicPatient = await prisma.clinicPatient.findFirst({
            where: { id, physicianUserId }
        });

        // If not a clinic patient, check if it's a connected user ID
        let patientUserId = clinicPatient?.linkedUserId || null;
        let isClinicPatient = !!clinicPatient;

        if (!clinicPatient) {
            // Assume 'id' is a patientUserId from connections
            const conn = await prisma.doctorPatientConnection.findFirst({
                where: { physicianUserId, patientUserId: id, status: 'ACCEPTED' }
            });
            if (!conn) return res.status(404).json({ error: 'Patient not found' });
            patientUserId = id;
        }

        // Build query conditions for visits
        const visitWhere = { physicianId: physician.id };
        if (isClinicPatient) {
            visitWhere.clinicPatientId = id;
        } else {
            visitWhere.patientUserId = patientUserId;
        }
        // Filter by subprofile (family member) if specified
        const { subprofileId } = req.query;
        if (subprofileId) {
            visitWhere.subprofileId = subprofileId;
        }

        // Fetch visits with prescriptions and investigations
        const visits = await prisma.visit.findMany({
            where: visitWhere,
            include: {
                clinic: { select: { name: true } },
                prescriptions: { select: { id: true, medications: true, status: true, createdAt: true } },
                investigations: { select: { id: true, name: true, type: true, status: true, resultUrl: true, resultNotes: true, requestedAt: true, completedAt: true } },
            },
            orderBy: { visitDate: 'desc' }
        });

        // Extract all medications from prescriptions
        const medications = [];
        visits.forEach(v => {
            (v.prescriptions || []).forEach(rx => {
                const meds = Array.isArray(rx.medications) ? rx.medications : (typeof rx.medications === 'object' ? [rx.medications] : []);
                meds.forEach(m => medications.push({ ...m, prescriptionId: rx.id, visitDate: v.visitDate, status: rx.status }));
            });
        });

        // Extract all investigations
        const investigations = [];
        visits.forEach(v => {
            (v.investigations || []).forEach(inv => {
                investigations.push({ ...inv, visitDate: v.visitDate });
            });
        });

        // Get conditions from diagnosis across visits
        const conditions = [];
        const seenConditions = new Set();
        visits.forEach(v => {
            (v.diagnosis || []).forEach(d => {
                if (!seenConditions.has(d.toLowerCase())) {
                    seenConditions.add(d.toLowerCase());
                    conditions.push({ name: d, diagnosedDate: v.visitDate });
                }
            });
        });

        // Get follow-up info
        const latestVisitWithFollowUp = visits.find(v => v.followUpDate);
        const followUp = latestVisitWithFollowUp ? {
            date: latestVisitWithFollowUp.followUpDate,
            notes: latestVisitWithFollowUp.followUpNotes,
            isOverdue: new Date(latestVisitWithFollowUp.followUpDate) < new Date(),
            visitId: latestVisitWithFollowUp.id
        } : null;

        // Get notes and tags — check both by patientUserId and clinicPatientId
        let notes = [], tags = [];
        const noteWhereOR = [];
        const tagWhereOR = [];
        if (patientUserId) {
            noteWhereOR.push({ physicianUserId, patientUserId });
            tagWhereOR.push({ physicianUserId, patientUserId });
        }
        if (isClinicPatient) {
            noteWhereOR.push({ physicianUserId, clinicPatientId: id });
            tagWhereOR.push({ physicianUserId, clinicPatientId: id });
        }
        if (noteWhereOR.length > 0) {
            const noteData = await prisma.patientNote.findFirst({
                where: { OR: noteWhereOR }
            });
            if (noteData) notes = [noteData];
            tags = await prisma.patientTag.findMany({
                where: { OR: tagWhereOR }
            });
        }

        // Get health documents (owned + shared with this physician)
        let documents = [];
        if (patientUserId) {
            const [ownedDocs, sharedDocs] = await Promise.all([
                prisma.healthDocument.findMany({
                    where: { patientUserId },
                    orderBy: { createdAt: 'desc' },
                    take: 20
                }),
                prisma.documentShare.findMany({
                    where: {
                        sharedByUserId: patientUserId,
                        sharedWithUserId: physicianUserId,
                        status: 'ACTIVE',
                        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }]
                    },
                    include: {
                        document: true
                    },
                    orderBy: { sharedAt: 'desc' }
                })
            ]);
            // Merge — add shared flag, avoid duplicates
            const ownedIds = new Set(ownedDocs.map(d => d.id));
            documents = [
                ...ownedDocs,
                ...sharedDocs
                    .filter(s => !ownedIds.has(s.document.id))
                    .map(s => ({ ...s.document, isShared: true, shareId: s.id, sharedAt: s.sharedAt, viewedAt: s.viewedAt }))
            ];
        }

        // Demographics
        let demographics = {};
        if (isClinicPatient) {
            demographics = {
                name: clinicPatient.name,
                phone: clinicPatient.phone,
                email: clinicPatient.email,
                dateOfBirth: clinicPatient.dateOfBirth,
                gender: clinicPatient.gender,
                bloodType: clinicPatient.bloodType,
                nationalId: clinicPatient.nationalId,
                allergies: clinicPatient.allergies || [],
                chronicConditions: clinicPatient.chronicConditions || [],
                isClinicPatient: true,
                linkedUserId: clinicPatient.linkedUserId,
            };
        } else if (patientUserId) {
            const user = await prisma.user.findUnique({
                where: { id: patientUserId },
                select: { displayName: true, email: true, phone: true }
            });
            const profile = await prisma.patientProfile.findUnique({
                where: { userId: patientUserId },
                include: { allergies: true, conditions: true }
            });
            demographics = {
                name: user?.displayName,
                phone: user?.phone,
                email: user?.email,
                dateOfBirth: profile?.dateOfBirth,
                gender: profile?.gender,
                bloodType: profile?.bloodType,
                allergies: (profile?.allergies || []).map(a => a.allergen),
                chronicConditions: (profile?.conditions || []).filter(c => c.isActive).map(c => c.condition),
                isClinicPatient: false,
            };

            // Override with subprofile (family member) info if viewing a subprofile
            if (subprofileId) {
                const subprofile = await prisma.familySubprofile.findUnique({
                    where: { id: subprofileId },
                    include: { allergies: true, conditions: true }
                });
                if (subprofile) {
                    demographics = {
                        ...demographics,
                        name: subprofile.name,
                        dateOfBirth: subprofile.dateOfBirth,
                        gender: subprofile.gender,
                        bloodType: subprofile.bloodType,
                        allergies: (subprofile.allergies || []).map(a => a.allergen),
                        chronicConditions: (subprofile.conditions || []).filter(c => c.isActive).map(c => c.condition),
                        isClinicPatient: false,
                        parentName: user?.displayName,
                        subprofile: { id: subprofile.id, name: subprofile.name, relation: subprofile.relation },
                    };
                }
            }
        }

        return res.json({
            demographics,
            visits: visits.map(v => ({
                id: v.id,
                visitDate: v.visitDate,
                status: v.status,
                chiefComplaint: v.chiefComplaint,
                diagnosis: v.diagnosis,
                diagnosisCodes: v.diagnosisCodes,
                subjective: v.subjective,
                objective: v.objective,
                assessment: v.assessment,
                plan: v.plan,
                followUpDate: v.followUpDate,
                followUpNotes: v.followUpNotes,
                completedAt: v.completedAt,
                clinicName: v.clinic?.name,
                rxCount: v.prescriptions?.length || 0,
                invCount: v.investigations?.length || 0,
            })),
            medications,
            investigations,
            conditions,
            followUp,
            notes,
            tags,
            documents,
            stats: {
                totalVisits: visits.length,
                lastVisitDate: visits[0]?.visitDate || null,
                activeMedications: medications.filter(m => m.status !== 'DISPENSED').length,
                pendingInvestigations: investigations.filter(i => i.status !== 'COMPLETED').length,
            }
        });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Full chart error');
        return res.status(500).json({ error: 'Failed to load patient chart' });
    }
});

// ============================================================================
// CLINIC-PATIENT NOTES & TAGS
// ============================================================================

/**
 * PUT /api/connections/clinic-patients/:id/notes
 * Upsert physician note for a clinic-only patient.
 */
router.put('/clinic-patients/:id/notes', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { content } = req.body;

        // Verify ownership
        const cp = await prisma.clinicPatient.findFirst({ where: { id, physicianUserId: userId } });
        if (!cp) return res.status(404).json({ error: 'Patient not found' });

        // Upsert: use clinicPatientId to find existing note
        const existing = await prisma.patientNote.findFirst({
            where: { physicianUserId: userId, clinicPatientId: id }
        });

        let note;
        if (existing) {
            note = await prisma.patientNote.update({
                where: { id: existing.id },
                data: { content: content || '' }
            });
        } else {
            note = await prisma.patientNote.create({
                data: {
                    physicianUserId: userId,
                    patientUserId: userId, // placeholder — required by unique constraint
                    clinicPatientId: id,
                    content: content || ''
                }
            });
        }

        return res.json(note);
    } catch (error) {
        logger.error({ err: error }, '[Connections] Clinic patient note error');
        return res.status(500).json({ error: 'Failed to save note' });
    }
});

/**
 * POST /api/connections/clinic-patients/:id/tags
 * Add a tag to a clinic-only patient.
 */
router.post('/clinic-patients/:id/tags', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { tag, color } = req.body;

        if (!tag) return res.status(400).json({ error: 'tag is required' });
        if (tag.length > 30) return res.status(400).json({ error: 'Tag name exceeds 30 character limit' });

        const cp = await prisma.clinicPatient.findFirst({ where: { id, physicianUserId: userId } });
        if (!cp) return res.status(404).json({ error: 'Patient not found' });

        const created = await prisma.patientTag.create({
            data: {
                physicianUserId: userId,
                patientUserId: userId, // placeholder — required by unique constraint
                clinicPatientId: id,
                tag: tag.trim(),
                color: color || '#6B7280'
            }
        });

        return res.status(201).json(created);
    } catch (error) {
        if (error.code === 'P2002') return res.status(409).json({ error: 'Tag already exists' });
        logger.error({ err: error }, '[Connections] Clinic patient tag error');
        return res.status(500).json({ error: 'Failed to add tag' });
    }
});

/**
 * DELETE /api/connections/clinic-patients/:id/tags/:tagId
 * Remove a tag from a clinic-only patient.
 */
router.delete('/clinic-patients/:id/tags/:tagId', async (req, res) => {
    try {
        const userId = req.user.id;
        const { tagId } = req.params;

        await prisma.patientTag.deleteMany({
            where: { id: tagId, physicianUserId: userId }
        });

        return res.json({ message: 'Tag removed' });
    } catch (error) {
        logger.error({ err: error }, '[Connections] Delete tag error');
        return res.status(500).json({ error: 'Failed to remove tag' });
    }
});

// ============================================================================
// CONNECTION PIN — Instant 4-digit pairing codes
// ============================================================================

/**
 * POST /api/connections/generate-pin
 * 
 * Physician generates a 4-digit PIN for a patient to enter.
 * PIN expires in 5 minutes. Only one active PIN per physician at a time.
 */
router.post('/generate-pin', async (req, res) => {
    try {
        const userId = req.user.id;
        const clinicId = req.body.clinicId || req.headers['x-clinic-id'] || null;

        // Resolve physician: direct or via clinic staff
        let physicianUserId = userId;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) {
            // Check if user is clinic staff
            if (!clinicId) {
                return res.status(403).json({ error: 'Only physicians or clinic staff can generate PINs' });
            }
            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId, isActive: true }
            });
            if (!staffRecord) {
                return res.status(403).json({ error: 'Not authorized for this clinic' });
            }
            // Resolve the clinic's physician
            const clinic = await prisma.clinic.findUnique({
                where: { id: clinicId },
                select: { physician: { select: { userId: true } } }
            });
            if (!clinic?.physician) {
                return res.status(404).json({ error: 'Clinic physician not found' });
            }
            physicianUserId = clinic.physician.userId;
        }

        // Expire all existing active PINs for this physician
        await prisma.connectionPin.updateMany({
            where: {
                physicianUserId,
                usedAt: null,
                expiresAt: { gt: new Date() }
            },
            data: { expiresAt: new Date() } // force-expire
        });

        // Generate unique 4-digit PIN
        let pin;
        let attempts = 0;
        do {
            pin = String(Math.floor(1000 + Math.random() * 9000)); // 1000-9999
            const existing = await prisma.connectionPin.findFirst({
                where: { pin, usedAt: null, expiresAt: { gt: new Date() } }
            });
            if (!existing) break;
            attempts++;
        } while (attempts < 20);

        if (attempts >= 20) {
            return res.status(500).json({ error: 'Could not generate unique PIN, try again' });
        }

        const expiresAt = new Date();
        expiresAt.setMinutes(expiresAt.getMinutes() + 5);

        const created = await prisma.connectionPin.create({
            data: {
                physicianUserId,
                clinicId: clinicId || null,
                pin,
                expiresAt
            }
        });

        // Get physician info for display
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { displayName: true }
        });

        return res.json({
            pin: created.pin,
            expiresAt: created.expiresAt,
            physicianName: user?.displayName,
            expiresInSeconds: 300
        });

    } catch (error) {
        logger.error({ err: error }, '[Connections] Generate PIN error');
        return res.status(500).json({ error: 'Failed to generate PIN' });
    }
});

/**
 * POST /api/connections/connect-by-pin
 * 
 * Patient enters a 4-digit PIN to instantly connect with a physician.
 * Creates an ACCEPTED DoctorPatientConnection.
 */
router.post('/connect-by-pin', authCheck, async (req, res) => {
    try {
        const patientUserId = req.user.id;
        const { pin } = req.body;

        if (!pin || pin.length !== 4) {
            return res.status(400).json({ error: 'Please enter a 4-digit PIN' });
        }

        // Find active PIN
        const connectionPin = await prisma.connectionPin.findFirst({
            where: {
                pin,
                usedAt: null,
                expiresAt: { gt: new Date() }
            }
        });

        if (!connectionPin) {
            return res.status(404).json({ error: 'Invalid or expired PIN. Ask your doctor for a new code.' });
        }

        const physicianUserId = connectionPin.physicianUserId;

        // Prevent self-connect
        if (physicianUserId === patientUserId) {
            return res.status(400).json({ error: 'Cannot connect to yourself' });
        }

        // Check if already connected
        const existing = await prisma.doctorPatientConnection.findFirst({
            where: { physicianUserId, patientUserId, subprofileId: null }
        });

        if (existing) {
            // Mark PIN as used
            await prisma.connectionPin.update({
                where: { id: connectionPin.id },
                data: { usedAt: new Date(), usedByUserId: patientUserId }
            });

            // If previously rejected or pending, re-accept via PIN
            if (existing.status !== 'ACCEPTED') {
                await prisma.doctorPatientConnection.update({
                    where: { id: existing.id },
                    data: { status: 'ACCEPTED', connectedAt: new Date() }
                });
                const physician = await prisma.user.findUnique({
                    where: { id: physicianUserId },
                    select: { displayName: true, physicianProfile: { select: { specialty: true } } }
                });
                return res.json({
                    message: 'Connected successfully!',
                    connection: { ...existing, status: 'ACCEPTED' },
                    physician: { name: physician?.displayName, specialty: physician?.physicianProfile?.specialty }
                });
            }

            return res.json({
                message: 'Already connected',
                alreadyConnected: true,
                connection: existing
            });
        }

        // Create connection (instantly ACCEPTED — PIN is the verification)
        const [connection] = await prisma.$transaction([
            prisma.doctorPatientConnection.create({
                data: {
                    physicianUserId,
                    patientUserId,
                    status: 'ACCEPTED',
                    initiatedBy: patientUserId,
                    connectedAt: new Date()
                }
            }),
            prisma.connectionPin.update({
                where: { id: connectionPin.id },
                data: { usedAt: new Date(), usedByUserId: patientUserId }
            })
        ]);

        // Get physician info for success message
        const physician = await prisma.user.findUnique({
            where: { id: physicianUserId },
            select: {
                displayName: true,
                physicianProfile: { select: { specialty: true } }
            }
        });

        // Send notification to physician
        try {
            const patient = await prisma.user.findUnique({
                where: { id: patientUserId },
                select: { displayName: true }
            });
            await prisma.notification.create({
                data: {
                    userId: physicianUserId,
                    type: 'CONNECTION',
                    title: 'New Patient Connected',
                    message: `${patient?.displayName || 'A patient'} connected via clinic PIN`,
                    data: { connectionId: connection.id, patientUserId }
                }
            });
        } catch (notifErr) {
            logger.error({ err: notifErr }, '[Connections] PIN notification error (non-blocking)');
        }

        return res.json({
            message: 'Connected successfully!',
            connection,
            physician: {
                name: physician?.displayName,
                specialty: physician?.physicianProfile?.specialty
            }
        });

    } catch (error) {
        logger.error({ err: error }, '[Connections] Connect by PIN error');
        return res.status(500).json({ error: 'Failed to connect' });
    }
});

/**
 * GET /api/connections/qr-info/:physicianId
 * 
 * Public endpoint — returns physician info for the QR landing page.
 * No auth required (patient might not be logged in yet).
 */
router.get('/qr-info/:physicianId', async (req, res) => {
    try {
        const { physicianId } = req.params;

        const physician = await prisma.user.findUnique({
            where: { id: physicianId },
            select: {
                id: true,
                displayName: true,
                profilePictureUrl: true,
                physicianProfile: {
                    select: { specialty: true, verified: true }
                }
            }
        });

        if (!physician || !physician.physicianProfile) {
            return res.status(404).json({ error: 'Physician not found' });
        }

        // Get their primary clinic
        const clinic = await prisma.clinic.findFirst({
            where: {
                physician: { userId: physicianId },
                isActive: true
            },
            select: { name: true, address: true, city: true }
        });

        return res.json({
            id: physician.id,
            name: physician.displayName,
            profilePicture: physician.profilePictureUrl,
            specialty: physician.physicianProfile.specialty,
            verified: physician.physicianProfile.verified,
            clinic: clinic ? {
                name: clinic.name,
                address: clinic.address,
                city: clinic.city
            } : null
        });

    } catch (error) {
        logger.error({ err: error }, '[Connections] QR info error');
        return res.status(500).json({ error: 'Failed to fetch physician info' });
    }
});

/**
 * GET /api/connections/qr-code
 * 
 * Generates a QR code as base64 data URL for the physician's invite link.
 * Uses the `qrcode` npm package — no external API dependency.
 */
router.get('/qr-code', authCheck, async (req, res) => {
    try {
        const userId = req.user.id;
        const QRCode = require('qrcode');

        const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
        const connectUrl = `${baseUrl}/connect/${userId}`;

        const qrDataUrl = await QRCode.toDataURL(connectUrl, {
            width: 300,
            margin: 2,
            color: { dark: '#000000', light: '#ffffff' }
        });

        return res.json({
            qrCode: qrDataUrl,
            connectUrl
        });

    } catch (error) {
        logger.error({ err: error }, '[Connections] QR code generation error');
        return res.status(500).json({ error: 'Failed to generate QR code' });
    }
});

module.exports = router;
