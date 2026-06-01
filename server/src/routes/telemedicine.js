/**
 * Telemedicine Video Session Routes
 *
 * Physicians create video sessions, patients join.
 * Tracks session lifecycle: SCHEDULED → ACTIVE → COMPLETED.
 * Supports in-call SOAP notes and post-call summary.
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const authCheck = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }
        const token = authHeader.substring(7);
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
    }
};

router.use(authCheck);

// ============================================================================
// LIST SESSIONS
// ============================================================================

/**
 * GET /api/telemedicine
 * Physician: their sessions. Patient: their sessions.
 * Query: ?status=SCHEDULED|ACTIVE|COMPLETED
 */
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;
        const { status } = req.query;

        let where = {};
        if (userType === 'PHYSICIAN') {
            const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
            if (!physician) return res.json([]);
            where.physicianId = physician.id;
        } else {
            where.patientUserId = userId;
        }
        if (status) where.status = status;

        const sessions = await prisma.videoSession.findMany({
            where,
            include: {
                clinic: { select: { name: true } },
                physician: {
                    select: { specialty: true, user: { select: { displayName: true } } }
                }
            },
            orderBy: { createdAt: 'desc' }
        });

        // Enrich with patient name and appointment data
        const enriched = await Promise.all(sessions.map(async (s) => {
            const patient = await prisma.user.findUnique({
                where: { id: s.patientUserId },
                select: { displayName: true }
            });
            let appointment = null;
            if (s.appointmentId) {
                appointment = await prisma.appointment.findUnique({
                    where: { id: s.appointmentId },
                    select: { appointmentDate: true, startTime: true, reason: true }
                });
            }
            return { ...s, patientName: patient?.displayName, appointment };
        }));

        return res.json(enriched);
    } catch (error) {
        console.error('[Telemedicine] List error:', error);
        return res.status(500).json({ error: 'Failed to list sessions' });
    }
});

// ============================================================================
// WAITING ROOM QUEUE (H4)
// ============================================================================

/**
 * GET /api/telemedicine/queue
 * Physician: returns SCHEDULED sessions where patient has checked in.
 * Ordered by check-in time (first come, first served).
 */
router.get('/queue', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        const sessions = await prisma.videoSession.findMany({
            where: {
                physicianId: physician.id,
                status: 'SCHEDULED'
            },
            include: {
                clinic: { select: { name: true } }
            },
            orderBy: { createdAt: 'asc' }
        });

        // Filter to checked-in patients and enrich
        const queue = [];
        for (const s of sessions) {
            let meta = {};
            try {
                if (s.notes && s.notes.startsWith('__meta:')) {
                    meta = JSON.parse(s.notes.substring(7));
                }
            } catch { }
            if (!meta.checkedInAt) continue;

            const patient = await prisma.user.findUnique({
                where: { id: s.patientUserId },
                select: { displayName: true }
            });

            const waitMs = Date.now() - new Date(meta.checkedInAt).getTime();
            queue.push({
                ...s,
                patientName: patient?.displayName,
                checkedInAt: meta.checkedInAt,
                waitMinutes: Math.round(waitMs / 60000)
            });
        }

        // Sort by check-in time
        queue.sort((a, b) => new Date(a.checkedInAt) - new Date(b.checkedInAt));

        return res.json(queue);
    } catch (error) {
        console.error('[Telemedicine] Queue error:', error);
        return res.status(500).json({ error: 'Failed to get queue' });
    }
});

// ============================================================================
// CREATE SESSION
// ============================================================================

/**
 * POST /api/telemedicine
 * Physician creates a video session.
 * Body: { clinicId, patientUserId, appointmentId? }
 */
router.post('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, patientUserId, appointmentId } = req.body;

        if (!clinicId || !patientUserId) {
            return res.status(400).json({ error: 'clinicId and patientUserId are required' });
        }

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.status(400).json({ error: 'Physician profile required' });

        // Verify clinic ownership
        const clinic = await prisma.clinic.findFirst({
            where: { id: clinicId, physicianId: physician.id }
        });
        if (!clinic) return res.status(403).json({ error: 'Not your clinic' });

        const session = await prisma.videoSession.create({
            data: {
                clinicId,
                physicianId: physician.id,
                patientUserId,
                appointmentId: appointmentId || null,
                status: 'SCHEDULED'
            },
            include: {
                clinic: { select: { name: true } },
                physician: { select: { user: { select: { displayName: true } } } }
            }
        });

        // T1: Notify patient about the scheduled video session
        try {
            const { createNotification } = require('../services/notificationService');
            await createNotification({
                userId: patientUserId,
                type: 'VIDEO_SESSION_SCHEDULED',
                title: 'Video Consultation Scheduled',
                message: `Dr. ${session.physician?.user?.displayName || 'Your doctor'} has scheduled a video consultation.`,
                data: { sessionId: session.id },
                sendEmail: true
            });
        } catch (e) { console.warn('[Telemedicine] Notification error:', e.message); }

        return res.status(201).json(session);
    } catch (error) {
        console.error('[Telemedicine] Create error:', error);
        return res.status(500).json({ error: 'Failed to create session' });
    }
});

// ============================================================================
// GET SESSION (join room)
// ============================================================================

/**
 * GET /api/telemedicine/:id
 * Returns session details including roomId for video connection.
 */
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const session = await prisma.videoSession.findUnique({
            where: { id },
            include: {
                clinic: { select: { name: true } },
                physician: {
                    select: { specialty: true, user: { select: { displayName: true } } }
                }
            }
        });

        if (!session) return res.status(404).json({ error: 'Session not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && session.physicianId === physician.id;
        const isPatient = session.patientUserId === userId;

        if (!isPhysician && !isPatient) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patient = await prisma.user.findUnique({
            where: { id: session.patientUserId },
            select: { displayName: true }
        });

        return res.json({ ...session, patientName: patient?.displayName });
    } catch (error) {
        console.error('[Telemedicine] Get error:', error);
        return res.status(500).json({ error: 'Failed to get session' });
    }
});

// ============================================================================
// SESSION DETAIL (H1)
// ============================================================================

/**
 * GET /api/telemedicine/:id/detail
 * Returns full session detail for history viewer.
 */
router.get('/:id/detail', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const session = await prisma.videoSession.findUnique({
            where: { id },
            include: {
                clinic: { select: { name: true, address: true } },
                physician: {
                    select: { specialty: true, user: { select: { displayName: true } } }
                }
            }
        });

        if (!session) return res.status(404).json({ error: 'Session not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && session.physicianId === physician.id;
        const isPatient = session.patientUserId === userId;
        if (!isPhysician && !isPatient) return res.status(403).json({ error: 'Access denied' });

        const patient = await prisma.user.findUnique({
            where: { id: session.patientUserId },
            select: { displayName: true, phone: true }
        });

        // Get linked appointment if exists
        let appointment = null;
        if (session.appointmentId) {
            appointment = await prisma.appointment.findUnique({
                where: { id: session.appointmentId },
                select: { appointmentDate: true, startTime: true, reason: true, status: true }
            });
        }

        // Strip meta prefix from notes for display
        let displayNotes = session.notes || '';
        if (displayNotes.startsWith('__meta:')) {
            try {
                const meta = JSON.parse(displayNotes.substring(7));
                displayNotes = meta.clinicalNotes || '';
            } catch { displayNotes = ''; }
        }

        return res.json({
            ...session,
            notes: displayNotes,
            patientName: patient?.displayName,
            patientPhone: patient?.phone,
            linkedAppointment: appointment
        });
    } catch (error) {
        console.error('[Telemedicine] Detail error:', error);
        return res.status(500).json({ error: 'Failed to get session detail' });
    }
});

// ============================================================================
// START SESSION
// ============================================================================

/**
 * PUT /api/telemedicine/:id/start
 * Physician starts the session.
 */
router.put('/:id/start', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const session = await prisma.videoSession.findUnique({ where: { id } });
        if (!session) return res.status(404).json({ error: 'Session not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || session.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your session' });
        }

        const updated = await prisma.videoSession.update({
            where: { id },
            data: { status: 'ACTIVE', startedAt: new Date() }
        });

        // T2: Notify patient that doctor is ready
        try {
            const { createNotification } = require('../services/notificationService');
            const doc = await prisma.physicianProfile.findUnique({
                where: { id: session.physicianId },
                select: { user: { select: { displayName: true } } }
            });
            await createNotification({
                userId: session.patientUserId,
                type: 'VIDEO_SESSION_STARTED',
                title: 'Your Doctor is Ready',
                message: `Dr. ${doc?.user?.displayName || 'Your doctor'} has started your video consultation. Join now!`,
                data: { sessionId: id }
            });
        } catch (e) { console.warn('[Telemedicine] Start notification error:', e.message); }

        return res.json(updated);
    } catch (error) {
        console.error('[Telemedicine] Start error:', error);
        return res.status(500).json({ error: 'Failed to start session' });
    }
});

// ============================================================================
// END SESSION
// ============================================================================

/**
 * PUT /api/telemedicine/:id/end
 * Physician ends the session. Calculates duration.
 * Body: { notes?, summary? }
 */
router.put('/:id/end', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { notes, summary } = req.body;

        const session = await prisma.videoSession.findUnique({ where: { id } });
        if (!session) return res.status(404).json({ error: 'Session not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || session.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your session' });
        }

        const now = new Date();
        const duration = session.startedAt
            ? Math.round((now - new Date(session.startedAt)) / 1000)
            : null;

        const updated = await prisma.videoSession.update({
            where: { id },
            data: {
                status: 'COMPLETED',
                endedAt: now,
                duration,
                notes: notes || session.notes,
                summary: summary || null
            }
        });

        return res.json(updated);
    } catch (error) {
        console.error('[Telemedicine] End error:', error);
        return res.status(500).json({ error: 'Failed to end session' });
    }
});

// ============================================================================
// UPDATE IN-CALL NOTES
// ============================================================================

/**
 * PUT /api/telemedicine/:id/notes
 * Physician saves notes during the call.
 * Body: { notes }
 */
router.put('/:id/notes', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { notes } = req.body;

        const session = await prisma.videoSession.findUnique({ where: { id } });
        if (!session) return res.status(404).json({ error: 'Session not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || session.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your session' });
        }

        const updated = await prisma.videoSession.update({
            where: { id },
            data: { notes }
        });

        return res.json(updated);
    } catch (error) {
        console.error('[Telemedicine] Notes error:', error);
        return res.status(500).json({ error: 'Failed to save notes' });
    }
});

// ============================================================================
// CANCEL SESSION
// ============================================================================

router.put('/:id/cancel', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const session = await prisma.videoSession.findUnique({ where: { id } });
        if (!session) return res.status(404).json({ error: 'Session not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && session.physicianId === physician.id;
        const isPatient = session.patientUserId === userId;

        if (!isPhysician && !isPatient) {
            return res.status(403).json({ error: 'Not your session' });
        }

        const updated = await prisma.videoSession.update({
            where: { id },
            data: { status: 'CANCELLED' }
        });

        return res.json({ ...updated, message: 'Session cancelled' });
    } catch (error) {
        console.error('[Telemedicine] Cancel error:', error);
        return res.status(500).json({ error: 'Failed to cancel' });
    }
});

// ============================================================================
// PATIENT CHECK-IN (H4)
// ============================================================================

/**
 * PUT /api/telemedicine/:id/check-in
 * Patient checks in to the waiting room.
 */
router.put('/:id/check-in', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const session = await prisma.videoSession.findUnique({ where: { id } });
        if (!session) return res.status(404).json({ error: 'Session not found' });
        if (session.patientUserId !== userId) return res.status(403).json({ error: 'Not your session' });
        if (session.status !== 'SCHEDULED') return res.status(400).json({ error: 'Session not in scheduled state' });

        // Store check-in metadata in notes field with __meta: prefix
        let meta = {};
        if (session.notes && session.notes.startsWith('__meta:')) {
            try { meta = JSON.parse(session.notes.substring(7)); } catch { }
        }
        meta.checkedInAt = new Date().toISOString();
        meta.clinicalNotes = meta.clinicalNotes || '';

        const updated = await prisma.videoSession.update({
            where: { id },
            data: { notes: '__meta:' + JSON.stringify(meta) }
        });

        return res.json({ ...updated, message: 'Checked in successfully' });
    } catch (error) {
        console.error('[Telemedicine] Check-in error:', error);
        return res.status(500).json({ error: 'Failed to check in' });
    }
});

module.exports = router;
