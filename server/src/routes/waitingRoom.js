/**
 * Virtual Waiting Room Routes
 *
 * Manages per-clinic daily patient queues.
 * Physicians: manage queue, add walk-ins, call patients, auto-populate from appointments.
 * Patients: check their queue position and estimated wait time.
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const prisma = require('../lib/prisma');
const logger = require('../lib/logger');


// ============================================================================
// PUBLIC: TV Display Board (no auth required)
// ============================================================================

/**
 * GET /api/waiting-room/:clinicId/tv
 * Public endpoint for waiting room TV displays. No authentication needed.
 * Returns today's active queue with clinic branding.
 */
router.get('/:clinicId/tv', async (req, res) => {
    try {
        const { clinicId } = req.params;
        const now = new Date();
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

        const clinic = await prisma.clinic.findUnique({
            where: { id: clinicId },
            select: { name: true, specialty: true, physician: { select: { user: { select: { displayName: true } } } } }
        });
        if (!clinic) return res.status(404).json({ error: 'Clinic not found' });

        const queue = await prisma.waitingQueue.findMany({
            where: { clinicId, queueDate: { gte: start, lte: end } },
            orderBy: { queueNumber: 'asc' },
            select: {
                id: true, queueNumber: true, patientName: true,
                status: true, source: true, reason: true,
                subprofileName: true, checkedInAt: true, calledAt: true
            }
        });

        const waiting = queue.filter(q => q.status === 'WAITING');
        const beingSeen = queue.filter(q => q.status === 'BEING_SEEN');
        const completed = queue.filter(q => q.status === 'COMPLETED');

        res.json({
            clinicName: clinic.name,
            specialty: clinic.specialty,
            physicianName: clinic.physician?.user?.displayName || 'Doctor',
            queue: queue.filter(q => ['WAITING', 'BEING_SEEN'].includes(q.status)),
            currentlyBeingSeen: beingSeen[0] || null,
            stats: { total: queue.length, waiting: waiting.length, beingSeen: beingSeen.length, completed: completed.length }
        });
    } catch (err) {
        logger.error({ err }, '[WaitingRoom] TV endpoint error');
        res.status(500).json({ error: 'Failed to load queue' });
    }
});

router.use(authCheck);

// Helper: get start/end of today (UTC-normalized to midnight)
function todayRange() {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    return { start, end };
}

// Helper: get next queue number for a clinic today
async function nextQueueNumber(clinicId) {
    const { start, end } = todayRange();
    const last = await prisma.waitingQueue.findFirst({
        where: { clinicId, queueDate: { gte: start, lte: end } },
        orderBy: { queueNumber: 'desc' },
        select: { queueNumber: true }
    });
    return (last?.queueNumber || 0) + 1;
}

// ============================================================================
// PHYSICIAN: Get today's queue for a clinic
// ============================================================================

/**
 * GET /api/waiting-room/:clinicId
 * Returns today's full queue for a clinic, ordered by queueNumber.
 */
router.get('/:clinicId', async (req, res) => {
    try {
        const { clinicId } = req.params;
        const { start, end } = todayRange();

        const queue = await prisma.waitingQueue.findMany({
            where: { clinicId, queueDate: { gte: start, lte: end } },
            orderBy: { queueNumber: 'asc' }
        });

        const waiting = queue.filter(q => q.status === 'WAITING').length;
        const beingSeen = queue.filter(q => q.status === 'BEING_SEEN').length;
        const completed = queue.filter(q => q.status === 'COMPLETED').length;

        // Get clinic name
        const clinic = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { name: true } });

        return res.json({
            clinicName: clinic?.name || 'Clinic',
            queue,
            stats: { total: queue.length, waiting, beingSeen, completed }
        });
    } catch (error) {
        logger.error({ err: error }, '[WaitingRoom] Get queue error');
        return res.status(500).json({ error: 'Failed to get queue' });
    }
});

// ============================================================================
// PHYSICIAN: Add patient to queue
// ============================================================================

/**
 * POST /api/waiting-room/:clinicId/add
 * Body: { patientUserId?, patientName, source?, appointmentId?, reason?, subprofileId?, subprofileName? }
 */
router.post('/:clinicId/add', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId } = req.params;
        const { patientUserId, patientName, source, appointmentId, reason, subprofileId, subprofileName } = req.body;

        if (!patientName) return res.status(400).json({ error: 'Patient name is required' });

        const { start, end } = todayRange();

        // Check if patient already in today's queue for this clinic
        if (patientUserId) {
            const existing = await prisma.waitingQueue.findFirst({
                where: {
                    clinicId, patientUserId,
                    queueDate: { gte: start, lte: end },
                    status: { in: ['WAITING', 'BEING_SEEN'] }
                }
            });
            if (existing) return res.status(400).json({ error: 'Patient is already in the queue' });
        }

        const queueNumber = await nextQueueNumber(clinicId);

        const entry = await prisma.waitingQueue.create({
            data: {
                clinicId,
                physicianUserId: userId,
                patientUserId: patientUserId || null,
                subprofileId: subprofileId || null,
                subprofileName: subprofileName || null,
                patientName,
                queueNumber,
                source: source || 'WALK_IN',
                appointmentId: appointmentId || null,
                reason: reason || null,
                queueDate: new Date(new Date().setHours(0, 0, 0, 0))
            }
        });

        // Notify the clinic's physician that a patient was added to queue
        try {
            const clinic = await prisma.clinic.findUnique({
                where: { id: clinicId },
                select: { name: true, physician: { select: { userId: true } } }
            });
            if (clinic?.physician?.userId && clinic.physician.userId !== userId) {
                const { createNotification } = require('../services/notificationService');
                await createNotification({
                    userId: clinic.physician.userId,
                    type: 'PATIENT_ARRIVED',
                    title: 'Patient in Queue',
                    message: `${patientName} has been added to the waiting room at ${clinic.name || 'your clinic'}`,
                    data: { clinicId, queueId: entry.id, patientUserId: patientUserId || null }
                });
            }
        } catch (e) { logger.warn({ err: e }, '[WaitingRoom] Notification error'); }

        return res.status(201).json(entry);
    } catch (error) {
        logger.error({ err: error }, '[WaitingRoom] Add patient error');
        return res.status(500).json({ error: 'Failed to add patient' });
    }
});

// ============================================================================
// PHYSICIAN: Auto-populate queue from today's appointments
// ============================================================================

/**
 * POST /api/waiting-room/:clinicId/auto-populate
 * Imports today's CONFIRMED/PENDING appointments into the queue.
 */
router.post('/:clinicId/auto-populate', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId } = req.params;
        const { start, end } = todayRange();

        // Resolve physician: direct or via clinic staff
        let physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        let physicianUserId = userId;
        if (!physician) {
            // Staff fallback: resolve physician from the clinic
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

        if (!physician) return res.status(400).json({ error: 'Physician profile required' });

        // Get today's appointments for this clinic
        const appointments = await prisma.appointment.findMany({
            where: {
                clinicId,
                physicianId: physician.id,
                appointmentDate: { gte: start, lte: end },
                status: { in: ['PENDING', 'CONFIRMED'] }
            },
            include: {
                subprofile: { select: { id: true, name: true, relation: true } }
            },
            orderBy: { startTime: 'asc' }
        });

        if (appointments.length === 0) {
            return res.json({ added: 0, message: 'No appointments found for today' });
        }

        // Get existing queue entries to avoid duplicates
        const existingEntries = await prisma.waitingQueue.findMany({
            where: { clinicId, queueDate: { gte: start, lte: end } },
            select: { appointmentId: true, patientUserId: true }
        });
        const existingApptIds = new Set(existingEntries.filter(e => e.appointmentId).map(e => e.appointmentId));
        const existingPatientIds = new Set(existingEntries.filter(e => e.patientUserId).map(e => e.patientUserId));

        // Filter out appointments already in queue
        const newAppointments = appointments.filter(a =>
            !existingApptIds.has(a.id) && !existingPatientIds.has(a.patientUserId)
        );

        // Resolve patient names in batch
        const patientIds = [...new Set(newAppointments.map(a => a.patientUserId))];
        const patients = await prisma.user.findMany({
            where: { id: { in: patientIds } },
            select: { id: true, displayName: true }
        });
        const nameMap = {};
        patients.forEach(p => { nameMap[p.id] = p.displayName; });

        // Create queue entries
        let currentNumber = await nextQueueNumber(clinicId);
        const created = [];
        for (const appt of newAppointments) {
            const entry = await prisma.waitingQueue.create({
                data: {
                    clinicId,
                    physicianUserId,
                    patientUserId: appt.patientUserId,
                    subprofileId: appt.subprofileId || null,
                    subprofileName: appt.subprofile ? `${appt.subprofile.name} (${appt.subprofile.relation})` : null,
                    patientName: nameMap[appt.patientUserId] || 'Patient',
                    queueNumber: currentNumber++,
                    source: 'APPOINTMENT',
                    appointmentId: appt.id,
                    reason: appt.reason || null,
                    queueDate: new Date(new Date().setHours(0, 0, 0, 0))
                }
            });
            created.push(entry);
        }

        return res.json({ added: created.length, total: existingEntries.length + created.length });
    } catch (error) {
        logger.error({ err: error }, '[WaitingRoom] Auto-populate error');
        return res.status(500).json({ error: 'Failed to auto-populate queue' });
    }
});

// ============================================================================
// PHYSICIAN: Update queue entry status
// ============================================================================

/**
 * PATCH /api/waiting-room/:id/status
 * Body: { status } — WAITING, BEING_SEEN, COMPLETED, NO_SHOW, CANCELLED
 */
router.patch('/:id/status', async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        const validStatuses = ['WAITING', 'BEING_SEEN', 'COMPLETED', 'NO_SHOW', 'CANCELLED'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: `Status must be one of: ${validStatuses.join(', ')}` });
        }

        const entry = await prisma.waitingQueue.findUnique({ where: { id } });
        if (!entry) return res.status(404).json({ error: 'Queue entry not found' });

        const updateData = { status };
        if (status === 'BEING_SEEN') updateData.calledAt = new Date();
        if (status === 'COMPLETED' || status === 'NO_SHOW' || status === 'CANCELLED') {
            updateData.completedAt = new Date();
        }

        const updated = await prisma.waitingQueue.update({ where: { id }, data: updateData });

        // Send notification to patient
        if (entry.patientUserId && (status === 'BEING_SEEN')) {
            try {
                const { createNotification } = require('../services/notificationService');
                const physician = await prisma.user.findUnique({ where: { id: entry.physicianUserId }, select: { displayName: true } });
                const clinic = await prisma.clinic.findUnique({ where: { id: entry.clinicId }, select: { name: true } });
                await createNotification({
                    userId: entry.patientUserId,
                    type: 'QUEUE_CALLED',
                    title: "It's your turn!",
                    message: `Dr. ${physician?.displayName || 'Your Doctor'} is ready for you at ${clinic?.name || 'the clinic'}.`,
                    data: { clinicId: entry.clinicId, queueId: entry.id }
                });
            } catch (notifErr) {
                logger.error({ err: notifErr }, '[WaitingRoom] Notification error');
            }
        }

        // Notify "you're next" to the next waiting patient
        if (status === 'BEING_SEEN') {
            try {
                const { start, end } = todayRange();
                const nextWaiting = await prisma.waitingQueue.findFirst({
                    where: {
                        clinicId: entry.clinicId,
                        queueDate: { gte: start, lte: end },
                        status: 'WAITING'
                    },
                    orderBy: { queueNumber: 'asc' }
                });
                if (nextWaiting?.patientUserId) {
                    const { createNotification } = require('../services/notificationService');
                    await createNotification({
                        userId: nextWaiting.patientUserId,
                        type: 'QUEUE_NEXT',
                        title: "You're next!",
                        message: "Get ready — you're the next patient to be seen.",
                        data: { clinicId: entry.clinicId, queueId: nextWaiting.id }
                    });
                }
            } catch {}
        }

        return res.json(updated);
    } catch (error) {
        logger.error({ err: error }, '[WaitingRoom] Update status error');
        return res.status(500).json({ error: 'Failed to update status' });
    }
});

// ============================================================================
// PATIENT: Get my queue position
// ============================================================================

/**
 * GET /api/waiting-room/my-position/check
 * Returns current queue position for the authenticated patient.
 * Privacy: Only returns the patient's own position and patients ahead.
 * Does NOT expose total queue size or other patients' data.
 */
router.get('/my-position/check', async (req, res) => {
    try {
        const userId = req.user.id;
        const { start, end } = todayRange();

        // Find active queue entry for this patient today
        const myEntry = await prisma.waitingQueue.findFirst({
            where: {
                patientUserId: userId,
                queueDate: { gte: start, lte: end },
                status: { in: ['WAITING', 'BEING_SEEN'] }
            }
        });

        if (!myEntry) return res.json(null);

        // Count patients ahead (WAITING or BEING_SEEN with lower queue number)
        const patientsAhead = await prisma.waitingQueue.count({
            where: {
                clinicId: myEntry.clinicId,
                queueDate: { gte: start, lte: end },
                status: { in: ['WAITING', 'BEING_SEEN'] },
                queueNumber: { lt: myEntry.queueNumber }
            }
        });

        // Smart wait estimate: use actual avg duration from completed visits today
        const completedToday = await prisma.waitingQueue.findMany({
            where: {
                clinicId: myEntry.clinicId,
                queueDate: { gte: start, lte: end },
                status: 'COMPLETED',
                calledAt: { not: null },
                completedAt: { not: null }
            },
            select: { calledAt: true, completedAt: true }
        });

        let avgMinutes = 15; // default fallback
        if (completedToday.length >= 2) {
            const durations = completedToday.map(v => 
                (new Date(v.completedAt) - new Date(v.calledAt)) / 60000
            ).filter(d => d > 0 && d < 120); // exclude outliers
            if (durations.length > 0) {
                avgMinutes = Math.round(durations.reduce((a, b) => a + b, 0) / durations.length);
            }
        }

        // Clinic and physician info
        const [clinic, physician] = await Promise.all([
            prisma.clinic.findUnique({ where: { id: myEntry.clinicId }, select: { name: true } }),
            prisma.user.findUnique({ where: { id: myEntry.physicianUserId }, select: { displayName: true } })
        ]);

        return res.json({
            queueId: myEntry.id,
            queueNumber: myEntry.queueNumber,
            status: myEntry.status,
            patientsAhead,
            estimatedWaitMinutes: patientsAhead * avgMinutes,
            clinicName: clinic?.name || 'Clinic',
            physicianName: physician?.displayName || 'Doctor',
            reason: myEntry.reason,
            checkedInAt: myEntry.checkedInAt,
            calledAt: myEntry.calledAt,
        });
    } catch (error) {
        logger.error({ err: error }, '[WaitingRoom] My position error');
        return res.status(500).json({ error: 'Failed to get position' });
    }
});


// ============================================================================
// PHYSICIAN: Call next patient (convenience endpoint)
// ============================================================================

/**
 * POST /api/waiting-room/:clinicId/call-next
 * Finds the first WAITING patient and moves them to BEING_SEEN.
 * Also completes any currently BEING_SEEN patient.
 */
router.post('/:clinicId/call-next', async (req, res) => {
    try {
        const { clinicId } = req.params;
        const { start, end } = todayRange();

        // Complete any currently being-seen patient
        const currentlySeen = await prisma.waitingQueue.findFirst({
            where: { clinicId, queueDate: { gte: start, lte: end }, status: 'BEING_SEEN' }
        });
        if (currentlySeen) {
            await prisma.waitingQueue.update({
                where: { id: currentlySeen.id },
                data: { status: 'COMPLETED', completedAt: new Date() }
            });
        }

        // Find next waiting patient
        const next = await prisma.waitingQueue.findFirst({
            where: { clinicId, queueDate: { gte: start, lte: end }, status: 'WAITING' },
            orderBy: { queueNumber: 'asc' }
        });

        if (!next) return res.json({ message: 'No more patients waiting', called: null });

        const updated = await prisma.waitingQueue.update({
            where: { id: next.id },
            data: { status: 'BEING_SEEN', calledAt: new Date() }
        });

        // Notify called patient
        if (next.patientUserId) {
            try {
                const { createNotification } = require('../services/notificationService');
                const physician = await prisma.user.findUnique({ where: { id: next.physicianUserId }, select: { displayName: true } });
                const clinic = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { name: true } });
                await createNotification({
                    userId: next.patientUserId,
                    type: 'QUEUE_CALLED',
                    title: "It's your turn!",
                    message: `Dr. ${physician?.displayName || 'Your Doctor'} is ready for you at ${clinic?.name || 'the clinic'}.`,
                    data: { clinicId, queueId: next.id }
                });
            } catch {}
        }

        // Notify next-in-line
        const afterNext = await prisma.waitingQueue.findFirst({
            where: { clinicId, queueDate: { gte: start, lte: end }, status: 'WAITING' },
            orderBy: { queueNumber: 'asc' }
        });
        if (afterNext?.patientUserId) {
            try {
                const { createNotification } = require('../services/notificationService');
                await createNotification({
                    userId: afterNext.patientUserId,
                    type: 'QUEUE_NEXT',
                    title: "You're next!",
                    message: "Get ready — you're the next patient to be seen.",
                    data: { clinicId, queueId: afterNext.id }
                });
            } catch {}
        }

        return res.json({ message: `Called ${updated.patientName}`, called: updated });
    } catch (error) {
        logger.error({ err: error }, '[WaitingRoom] Call next error');
        return res.status(500).json({ error: 'Failed to call next patient' });
    }
});

module.exports = router;
