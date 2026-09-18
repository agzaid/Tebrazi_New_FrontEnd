/**
 * Appointment Booking Routes
 *
 * Physicians manage time slots (recurring weekly availability).
 * Patients book appointments for available slots.
 * Both can view and manage appointments.
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const prisma = require('../lib/prisma');
const logger = require('../lib/logger');
const { cacheMiddleware } = require('../lib/cacheMiddleware');



router.use(authCheck);

// ============================================================================
// TIME SLOTS — Physician manages weekly availability
// ============================================================================

/**
 * GET /api/appointments/slots?clinicId=xxx
 * List physician's time slots for a clinic.
 */
router.get('/slots', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId } = req.query;

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        const where = { physicianId: physician.id, isActive: true };
        if (clinicId) where.clinicId = clinicId;

        const slots = await prisma.timeSlot.findMany({
            where,
            include: { clinic: { select: { name: true } } },
            orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }]
        });

        return res.json(slots);
    } catch (error) {
        logger.error({ err: error }, '[Appointments] List slots error');
        return res.status(500).json({ error: 'Failed to list slots' });
    }
});

/**
 * POST /api/appointments/slots
 * Physician creates time slots for a clinic.
 * Body: { clinicId, slots: [{ dayOfWeek, startTime, endTime }] }
 */
router.post('/slots', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, slots } = req.body;

        if (!clinicId || !slots || !Array.isArray(slots) || slots.length === 0) {
            return res.status(400).json({ error: 'clinicId and slots array required' });
        }

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.status(400).json({ error: 'Physician profile required' });

        // Verify clinic ownership
        const clinic = await prisma.clinic.findFirst({
            where: { id: clinicId, physicianId: physician.id }
        });
        if (!clinic) return res.status(403).json({ error: 'Not your clinic' });

        const created = await prisma.timeSlot.createMany({
            data: slots.map(s => ({
                clinicId,
                physicianId: physician.id,
                dayOfWeek: s.dayOfWeek,
                startTime: s.startTime,
                endTime: s.endTime,
                slotDuration: s.slotDuration || 30
            }))
        });

        return res.status(201).json({ count: created.count, message: `${created.count} slots created` });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Create slots error');
        return res.status(500).json({ error: 'Failed to create slots' });
    }
});

/**
 * DELETE /api/appointments/slots/:id
 */
router.delete('/slots/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const slot = await prisma.timeSlot.findUnique({ where: { id } });
        if (!slot) return res.status(404).json({ error: 'Slot not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || slot.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your slot' });
        }

        await prisma.timeSlot.update({ where: { id }, data: { isActive: false } });
        return res.json({ message: 'Slot removed' });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Delete slot error');
        return res.status(500).json({ error: 'Failed to remove slot' });
    }
});

// ============================================================================
// BULK SLOT GENERATION (G1)
// ============================================================================

/**
 * POST /api/appointments/slots/bulk
 * Generates multiple slots from a time range.
 * Body: { clinicId, dayOfWeek, startTime, endTime, slotDuration? }
 */
router.post('/slots/bulk', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, dayOfWeek, startTime, endTime, slotDuration } = req.body;

        if (!clinicId || dayOfWeek === undefined || !startTime || !endTime) {
            return res.status(400).json({ error: 'All fields required' });
        }

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.status(400).json({ error: 'Physician profile required' });

        const clinic = await prisma.clinic.findFirst({
            where: { id: clinicId, physicianId: physician.id }
        });
        if (!clinic) return res.status(403).json({ error: 'Not your clinic' });

        // Remove existing slots for this day/clinic to prevent duplicates
        await prisma.timeSlot.deleteMany({
            where: { physicianId: physician.id, clinicId, dayOfWeek: parseInt(dayOfWeek) }
        });

        const duration = slotDuration || 30;
        const slots = [];
        const [startH, startM] = startTime.split(':').map(Number);
        const [endH, endM] = endTime.split(':').map(Number);
        let currentMinutes = startH * 60 + startM;
        const endMinutes = endH * 60 + endM;

        while (currentMinutes + duration <= endMinutes) {
            const sH = String(Math.floor(currentMinutes / 60)).padStart(2, '0');
            const sM = String(currentMinutes % 60).padStart(2, '0');
            const eMin = currentMinutes + duration;
            const eH = String(Math.floor(eMin / 60)).padStart(2, '0');
            const eM = String(eMin % 60).padStart(2, '0');
            slots.push({
                clinicId, physicianId: physician.id,
                dayOfWeek: parseInt(dayOfWeek),
                startTime: `${sH}:${sM}`, endTime: `${eH}:${eM}`,
                slotDuration: duration
            });
            currentMinutes += duration;
        }

        if (slots.length === 0) return res.status(400).json({ error: 'Time range too short for slot duration' });

        const created = await prisma.timeSlot.createMany({ data: slots });
        return res.status(201).json({ count: created.count, message: `${created.count} slots created` });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Bulk slots error');
        return res.status(500).json({ error: 'Failed to create bulk slots' });
    }
});

// ============================================================================
// SYNC SLOTS FROM STRUCTURED HOURS
// ============================================================================
router.post('/slots/sync-from-hours', async (req, res) => {
    try {
        const { clinicId, schedule } = req.body;
        if (!clinicId || !schedule || !Array.isArray(schedule)) {
            return res.status(400).json({ error: 'clinicId and a schedule array are required' });
        }

        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({
            where: { userId }
        });
        if (!physician) return res.status(400).json({ error: 'Physician profile required' });

        const clinic = await prisma.clinic.findFirst({
            where: { id: clinicId, physicianId: physician.id }
        });
        if (!clinic) return res.status(403).json({ error: 'Not your clinic' });

        await prisma.timeSlot.deleteMany({
            where: { physicianId: physician.id, clinicId }
        });

        const allSlots = [];
        for (const entry of schedule) {
            const { dayOfWeek, startTime, endTime, slotDuration } = entry;
            if (dayOfWeek === undefined || !startTime || !endTime) continue;
            
            const duration = slotDuration || 15;
            const [startH, startM] = startTime.split(':').map(Number);
            const [endH, endM] = endTime.split(':').map(Number);
            let currentMinutes = startH * 60 + startM;
            const endMinutes = endH * 60 + endM;

            while (currentMinutes + duration <= endMinutes) {
                const sH = String(Math.floor(currentMinutes / 60)).padStart(2, '0');
                const sM = String(currentMinutes % 60).padStart(2, '0');
                const eMin = currentMinutes + duration;
                const eH = String(Math.floor(eMin / 60)).padStart(2, '0');
                const eM = String(eMin % 60).padStart(2, '0');
                allSlots.push({
                    clinicId, physicianId: physician.id,
                    dayOfWeek: parseInt(dayOfWeek),
                    startTime: `${sH}:${sM}`, endTime: `${eH}:${eM}`,
                    slotDuration: duration
                });
                currentMinutes += duration;
            }
        }

        let createdCount = 0;
        if (allSlots.length > 0) {
            const created = await prisma.timeSlot.createMany({ data: allSlots });
            createdCount = created.count;
        }

        await prisma.clinic.update({
            where: { id: clinicId },
            data: { workingHours: JSON.stringify(schedule) }
        });

        return res.status(200).json({ count: createdCount, message: `${createdCount} slots created` });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Sync from hours error');
        return res.status(500).json({ error: 'Failed to sync slots' });
    }
});

// ============================================================================
// AVAILABLE SLOTS — Patient views doctor availability for a date
// ============================================================================

/**
 * GET /api/appointments/available?physicianUserId=xxx&clinicId=xxx&date=2026-03-10
 * Returns available time slots for a given physician on a given date.
 */
router.get('/available', async (req, res) => {
    try {
        const { physicianUserId, clinicId, date } = req.query;

        if (!physicianUserId || !date) {
            return res.status(400).json({ error: 'physicianUserId and date are required' });
        }

        const physician = await prisma.physicianProfile.findUnique({
            where: { userId: physicianUserId }
        });
        if (!physician) return res.json([]);

        // Check if clinic allows patient booking
        if (clinicId) {
            const clinic = await prisma.clinic.findUnique({
                where: { id: clinicId },
                select: { allowPatientBooking: true, physicianId: true }
            });
            if (clinic && !clinic.allowPatientBooking) {
                // Allow if requester is the physician or their staff
                const requesterId = req.user?.id;
                const isOwner = requesterId === physicianUserId;
                let isStaff = false;
                if (!isOwner && requesterId) {
                    const staff = await prisma.clinicStaff.findFirst({
                        where: { clinicId, userId: requesterId, isActive: true }
                    });
                    isStaff = !!staff;
                }
                if (!isOwner && !isStaff) {
                    return res.json([]); // Patient cannot see slots
                }
            }
        }

        const targetDate = new Date(date + 'T12:00:00');
        const dayOfWeek = targetDate.getDay(); // 0=Sun, 6=Sat

        const where = { physicianId: physician.id, dayOfWeek, isActive: true };
        if (clinicId) where.clinicId = clinicId;

        // Get recurring slots for this day
        const slots = await prisma.timeSlot.findMany({
            where,
            include: { clinic: { select: { name: true } } },
            orderBy: { startTime: 'asc' }
        });

        // Get already booked appointments for this date
        const startOfDay = new Date(date + 'T00:00:00');
        const endOfDay = new Date(date + 'T23:59:59.999');

        const booked = await prisma.appointment.findMany({
            where: {
                physicianId: physician.id,
                appointmentDate: { gte: startOfDay, lte: endOfDay },
                status: { in: ['PENDING', 'CONFIRMED'] }
            },
            select: { startTime: true, endTime: true }
        });

        const bookedTimes = new Set(booked.map(b => b.startTime));

        // Deduplicate slots by startTime (in case of DB duplicates)
        const seen = new Set();
        const uniqueSlots = slots.filter(s => {
            if (seen.has(s.startTime)) return false;
            seen.add(s.startTime);
            return true;
        });

        // Mark each slot as available or booked
        const available = uniqueSlots.map(s => ({
            ...s,
            isBooked: bookedTimes.has(s.startTime)
        }));

        return res.json(available);
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Available error');
        return res.status(500).json({ error: 'Failed to check availability' });
    }
});

// ============================================================================
// APPOINTMENTS — CRUD
// ============================================================================

/**
 * GET /api/appointments
 * Lists appointments. Physician: their appointments. Patient: their bookings.
 * Query: ?status=PENDING&date=2026-03-10
 */
router.get('/', cacheMiddleware(15), async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;
        const { status, date, clinicId } = req.query;

        let where = {};

        if (userType === 'PHYSICIAN') {
            const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
            if (!physician) return res.json([]);
            where.physicianId = physician.id;
        } else {
            // Check if user is clinic staff (via X-Clinic-Id header or clinicId query)
            const staffClinicId = req.headers['x-clinic-id'] || clinicId;
            if (staffClinicId) {
                const staffRecord = await prisma.clinicStaff.findFirst({
                    where: { userId, clinicId: staffClinicId, isActive: true }
                });
                if (staffRecord) {
                    where.clinicId = staffClinicId;
                } else {
                    where.patientUserId = userId;
                }
            } else {
                where.patientUserId = userId;
            }
        }

        if (status) where.status = status;
        if (clinicId) where.clinicId = clinicId;
        if (date) {
            const startOfDay = new Date(date);
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date(date);
            endOfDay.setHours(23, 59, 59, 999);
            where.appointmentDate = { gte: startOfDay, lte: endOfDay };
        }

        const appointments = await prisma.appointment.findMany({
            where,
            include: {
                clinic: { select: { id: true, name: true, address: true, phone: true } },
                physician: {
                    select: { specialty: true, user: { select: { displayName: true } } }
                },
                subprofile: { select: { name: true, relation: true } }
            },
            orderBy: { appointmentDate: 'asc' },
            take: 200
        });

        // Batch-enrich with patient names (single query instead of N+1)
        if (userType === 'PHYSICIAN' || where.clinicId) {
            const patientIds = [...new Set(appointments.map(a => a.patientUserId).filter(Boolean))];
            const patients = patientIds.length > 0
                ? await prisma.user.findMany({
                    where: { id: { in: patientIds } },
                    select: { id: true, displayName: true, phone: true }
                })
                : [];
            const patientMap = Object.fromEntries(patients.map(p => [p.id, p]));
            const enriched = appointments.map(a => ({ ...a, patientUser: patientMap[a.patientUserId] || null }));
            return res.json(enriched);
        }

        return res.json(appointments);
    } catch (error) {
        logger.error({ err: error }, '[Appointments] List error');
        return res.status(500).json({ error: 'Failed to list appointments' });
    }
});

/**
 * POST /api/appointments
 * Patient books an appointment.
 * Body: { clinicId, physicianUserId, appointmentDate, startTime, endTime, reason?, subprofileId? }
 */
router.post('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, physicianUserId, appointmentDate, startTime, endTime, reason, appointmentType, subprofileId } = req.body;

        if (!clinicId || !physicianUserId || !appointmentDate || !startTime || !endTime) {
            return res.status(400).json({ error: 'All booking fields are required' });
        }

        const physician = await prisma.physicianProfile.findUnique({
            where: { userId: physicianUserId }
        });
        if (!physician) return res.status(400).json({ error: 'Physician not found' });

        // Check for existing booking at this time
        const startOfDay = new Date(appointmentDate);
        startOfDay.setHours(0, 0, 0, 0);
        const endOfDay = new Date(appointmentDate);
        endOfDay.setHours(23, 59, 59, 999);

        const existing = await prisma.appointment.findFirst({
            where: {
                physicianId: physician.id,
                appointmentDate: { gte: startOfDay, lte: endOfDay },
                startTime,
                status: { in: ['PENDING', 'CONFIRMED'] }
            }
        });

        if (existing) {
            return res.status(409).json({ error: 'This slot is already booked' });
        }

        const appointment = await prisma.appointment.create({
            data: {
                clinicId,
                physicianId: physician.id,
                patientUserId: userId,
                subprofileId: subprofileId || null,
                appointmentDate: new Date(appointmentDate),
                startTime,
                endTime,
                reason: reason || null,
                appointmentType: appointmentType || 'IN_PERSON'
            },
            include: {
                clinic: { select: { name: true } },
                physician: { select: { user: { select: { displayName: true } } } },
                subprofile: { select: { name: true, relation: true } }
            }
        });
        // Notify physician about new booking
        try {
            const { createNotification } = require('../services/notificationService');
            const patient = await prisma.user.findUnique({
                where: { id: userId },
                select: { displayName: true }
            });
            const dateStr = new Date(appointmentDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
            const forMember = appointment.subprofile ? ` (for ${appointment.subprofile.name})` : '';
            await createNotification({
                userId: physicianUserId,
                type: 'NEW_APPOINTMENT_REQUEST',
                title: 'New Appointment Request',
                message: `${patient?.displayName || 'A patient'}${forMember} booked an appointment on ${dateStr} at ${startTime}${reason ? ` — ${reason}` : ''}.`,
                data: { appointmentId: appointment.id, patientUserId: userId },
                sendEmail: true
            });
        } catch (e) { logger.error({ err: e }, '[Appointments] Booking notification error'); }

        return res.status(201).json(appointment);
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Book error');
        return res.status(500).json({ error: 'Failed to book appointment' });
    }
});

// ============================================================================
// TODAY'S SCHEDULE (G8)
// ============================================================================

router.get('/today', cacheMiddleware(15), async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

        const appointments = await prisma.appointment.findMany({
            where: {
                physicianId: physician.id,
                appointmentDate: { gte: startOfDay, lte: endOfDay },
                status: { in: ['PENDING', 'CONFIRMED'] }
            },
            include: {
                clinic: { select: { name: true } },
                subprofile: { select: { name: true, relation: true } }
            },
            orderBy: { startTime: 'asc' }
        });

        // Batch-enrich with patient names (single query instead of N+1)
        const patientIds = [...new Set(appointments.map(a => a.patientUserId).filter(Boolean))];
        const patients = patientIds.length > 0
            ? await prisma.user.findMany({
                where: { id: { in: patientIds } },
                select: { id: true, displayName: true }
            })
            : [];
        const patientMap = Object.fromEntries(patients.map(p => [p.id, p]));
        const enriched = appointments.map(a => ({ ...a, patientUser: patientMap[a.patientUserId] || null }));

        return res.json(enriched);
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Today error');
        return res.status(500).json({ error: 'Failed to get today schedule' });
    }
});

// ============================================================================
// WALK-IN QUEUE (G4)
// ============================================================================

router.post('/walk-in', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, patientUserId, reason, appointmentDate, startTime, endTime, subprofileId } = req.body;

        if (!clinicId || !patientUserId) {
            return res.status(400).json({ error: 'clinicId and patientUserId are required' });
        }

        // Resolve physician: either direct or via clinic staff
        let physicianId;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (physician) {
            physicianId = physician.id;
        } else {
            // Staff fallback: resolve physician from the clinic
            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId, isActive: true }
            });
            if (!staffRecord) return res.status(403).json({ error: 'Not authorized' });

            const clinic = await prisma.clinic.findUnique({
                where: { id: clinicId }, select: { physicianId: true }
            });
            if (!clinic) return res.status(404).json({ error: 'Clinic not found' });
            physicianId = clinic.physicianId;
        }

        // Use provided date/time or fall back to now
        const now = new Date();
        const resolvedDate = appointmentDate ? new Date(appointmentDate + 'T12:00:00') : now;
        const hours = String(now.getHours()).padStart(2, '0');
        const mins = String(now.getMinutes()).padStart(2, '0');
        const resolvedStart = startTime || `${hours}:${mins}`;
        const resolvedEnd = endTime || resolvedStart;

        const appointment = await prisma.appointment.create({
            data: {
                clinicId, physicianId, patientUserId,
                subprofileId: subprofileId || null,
                appointmentDate: resolvedDate, startTime: resolvedStart, endTime: resolvedEnd,
                reason: reason || 'Walk-in', status: 'CONFIRMED',
                confirmedAt: now, notes: 'WALK_IN', appointmentType: 'WALK_IN'
            },
            include: { clinic: { select: { name: true } } }
        });

        // Notify physician: walk-in patient added to queue
        try {
            const { createNotification } = require('../services/notificationService');
            const physicianProfile = await prisma.physicianProfile.findUnique({
                where: { id: physicianId }, select: { userId: true }
            });
            const patient = await prisma.user.findUnique({
                where: { id: patientUserId }, select: { displayName: true }
            });
            if (physicianProfile && physicianProfile.userId !== userId) {
                // Only notify if someone other than the physician added the walk-in
                await createNotification({
                    userId: physicianProfile.userId,
                    type: 'PATIENT_ARRIVED',
                    title: 'Walk-in Patient',
                    message: `${patient?.displayName || 'A patient'} has been added as a walk-in at ${appointment.clinic?.name || 'your clinic'}`,
                    data: { appointmentId: appointment.id, patientUserId, clinicId }
                });
            }
        } catch (e) { logger.warn({ err: e }, '[WalkIn] Notification error'); }

        // ── Auto-check-in: add patient to waiting room queue ──
        try {
            const today = new Date();
            const queueDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
            const queueEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate(), 23, 59, 59, 999);

            // Check if patient already in today's queue
            const existingQueue = await prisma.waitingQueue.findFirst({
                where: {
                    clinicId, patientUserId,
                    queueDate: { gte: queueDate, lte: queueEnd },
                    status: { in: ['WAITING', 'BEING_SEEN'] }
                }
            });

            if (!existingQueue) {
                // Get next queue number
                const lastInQueue = await prisma.waitingQueue.findFirst({
                    where: { clinicId, queueDate: { gte: queueDate, lte: queueEnd } },
                    orderBy: { queueNumber: 'desc' },
                    select: { queueNumber: true }
                });
                const queueNumber = (lastInQueue?.queueNumber || 0) + 1;

                const patient = await prisma.user.findUnique({
                    where: { id: patientUserId }, select: { displayName: true }
                });

                // Resolve physicianUserId for the queue entry
                const physicianProfile = await prisma.physicianProfile.findUnique({
                    where: { id: physicianId }, select: { userId: true }
                });

                // Resolve subprofile name if booking for a family member
                let queuePatientName = patient?.displayName || 'Patient';
                let subprofileName = null;
                if (subprofileId) {
                    const sub = await prisma.familySubprofile.findUnique({
                        where: { id: subprofileId }, select: { name: true }
                    });
                    if (sub) {
                        queuePatientName = sub.name;
                        subprofileName = sub.name;
                    }
                }

                await prisma.waitingQueue.create({
                    data: {
                        clinicId,
                        physicianUserId: physicianProfile?.userId || userId,
                        patientUserId,
                        subprofileId: subprofileId || null,
                        subprofileName,
                        patientName: queuePatientName,
                        queueNumber,
                        source: 'APPOINTMENT',
                        appointmentId: appointment.id,
                        reason: reason || 'Walk-in',
                        queueDate
                    }
                });
                logger.info(`[WalkIn] Auto-checked-in patient ${patientUserId} as #${queueNumber}`);
            }
        } catch (e) { logger.warn({ err: e }, '[WalkIn] Auto-check-in error'); }

        return res.status(201).json(appointment);
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Walk-in error');
        return res.status(500).json({ error: 'Failed to create walk-in' });
    }
});

// ============================================================================
// RECURRING APPOINTMENTS (G7)
// ============================================================================

router.post('/recurring', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, physicianUserId, startDate, startTime, endTime, reason, rule, count } = req.body;

        if (!clinicId || !physicianUserId || !startDate || !startTime || !endTime || !rule) {
            return res.status(400).json({ error: 'All fields required' });
        }

        const physician = await prisma.physicianProfile.findUnique({ where: { userId: physicianUserId } });
        if (!physician) return res.status(400).json({ error: 'Physician not found' });

        const occurrences = Math.min(count || 4, 12);
        const groupId = require('crypto').randomUUID();
        const intervalDays = rule === 'WEEKLY' ? 7 : rule === 'BIWEEKLY' ? 14 : 30;

        const created = [];
        for (let i = 0; i < occurrences; i++) {
            const date = new Date(startDate);
            date.setDate(date.getDate() + (i * intervalDays));
            const appt = await prisma.appointment.create({
                data: {
                    clinicId, physicianId: physician.id, patientUserId: userId,
                    appointmentDate: date, startTime, endTime,
                    reason: reason || null, recurringRule: rule, recurringGroupId: groupId
                }
            });
            created.push(appt);
        }

        return res.status(201).json({ count: created.length, groupId, appointments: created });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Recurring error');
        return res.status(500).json({ error: 'Failed to create recurring appointments' });
    }
});

/**
 * PUT /api/appointments/:id/confirm
 * Physician or clinic staff confirms appointment.
 */
router.put('/:id/confirm', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const appt = await prisma.appointment.findUnique({ where: { id } });
        if (!appt) return res.status(404).json({ error: 'Appointment not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && appt.physicianId === physician.id;

        const staffRecord = !isPhysician ? await prisma.clinicStaff.findFirst({
            where: { userId, clinicId: appt.clinicId, isActive: true }
        }) : null;

        if (!isPhysician && !staffRecord) {
            return res.status(403).json({ error: 'Not authorized' });
        }

        const updated = await prisma.appointment.update({
            where: { id },
            data: { status: 'CONFIRMED', confirmedAt: new Date() }
        });

        // Notify patient (K5: email wired)
        try {
            const { createNotification } = require('../services/notificationService');
            await createNotification({
                userId: appt.patientUserId,
                type: 'APPOINTMENT_CONFIRMED',
                title: 'Appointment Confirmed',
                message: `Your appointment on ${new Date(appt.appointmentDate).toLocaleDateString()} at ${appt.startTime} has been confirmed.`,
                data: { appointmentId: id },
                sendEmail: true
            });
        } catch (e) { logger.error({ err: e }, '[Appointments] Notification error'); }

        return res.json({ ...updated, message: 'Appointment confirmed' });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Confirm error');
        return res.status(500).json({ error: 'Failed to confirm' });
    }
});

/**
 * PUT /api/appointments/:id/cancel
 * Physician, patient, or clinic staff cancels.
 */
router.put('/:id/cancel', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { reason } = req.body;

        const appt = await prisma.appointment.findUnique({ where: { id } });
        if (!appt) return res.status(404).json({ error: 'Appointment not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && appt.physicianId === physician.id;
        const isPatient = appt.patientUserId === userId;

        const staffRecord = (!isPhysician && !isPatient) ? await prisma.clinicStaff.findFirst({
            where: { userId, clinicId: appt.clinicId, isActive: true }
        }) : null;

        if (!isPhysician && !isPatient && !staffRecord) {
            return res.status(403).json({ error: 'Not authorized' });
        }

        const updated = await prisma.appointment.update({
            where: { id },
            data: {
                status: 'CANCELLED',
                cancelledAt: new Date(),
                cancelReason: reason || null
            }
        });
        // Notify the other party about the cancellation
        try {
            const { createNotification } = require('../services/notificationService');
            const canceller = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
            const dateStr = new Date(appt.appointmentDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
            if (isPatient) {
                // Patient cancelled → notify physician
                const physProfile = await prisma.physicianProfile.findUnique({ where: { id: appt.physicianId }, select: { userId: true } });
                if (physProfile) {
                    await createNotification({
                        userId: physProfile.userId,
                        type: 'APPOINTMENT_CANCELLED',
                        title: 'Appointment Cancelled',
                        message: `${canceller?.displayName || 'A patient'} cancelled their appointment on ${dateStr} at ${appt.startTime}${reason ? ` — Reason: ${reason}` : ''}.`,
                        data: { appointmentId: id }
                    });
                }
            } else {
                // Physician/staff cancelled → notify patient
                await createNotification({
                    userId: appt.patientUserId,
                    type: 'APPOINTMENT_CANCELLED',
                    title: 'Appointment Cancelled',
                    message: `Your appointment on ${dateStr} at ${appt.startTime} has been cancelled${reason ? ` — Reason: ${reason}` : ''}.`,
                    data: { appointmentId: id },
                    sendEmail: true
                });
            }
        } catch (e) { logger.error({ err: e }, '[Appointments] Cancel notification error'); }

        return res.json({ ...updated, message: 'Appointment cancelled' });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Cancel error');
        return res.status(500).json({ error: 'Failed to cancel' });
    }
});

/**
 * PUT /api/appointments/:id/complete
 * Physician or clinic staff marks as completed.
 */
router.put('/:id/complete', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const appt = await prisma.appointment.findUnique({ where: { id } });
        if (!appt) return res.status(404).json({ error: 'Appointment not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && appt.physicianId === physician.id;

        const staffRecord = !isPhysician ? await prisma.clinicStaff.findFirst({
            where: { userId, clinicId: appt.clinicId, isActive: true }
        }) : null;

        if (!isPhysician && !staffRecord) {
            return res.status(403).json({ error: 'Not authorized' });
        }

        const updated = await prisma.appointment.update({
            where: { id },
            data: { status: 'COMPLETED', completedAt: new Date() }
        });

        return res.json({ ...updated, message: 'Appointment completed' });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Complete error');
        return res.status(500).json({ error: 'Failed to complete' });
    }
});

/**
 * PUT /api/appointments/:id/no-show
 * Physician or clinic staff marks appointment as no-show.
 */
router.put('/:id/no-show', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const appt = await prisma.appointment.findUnique({ where: { id } });
        if (!appt) return res.status(404).json({ error: 'Appointment not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && appt.physicianId === physician.id;

        const staffRecord = !isPhysician ? await prisma.clinicStaff.findFirst({
            where: { userId, clinicId: appt.clinicId, isActive: true }
        }) : null;

        if (!isPhysician && !staffRecord) {
            return res.status(403).json({ error: 'Not authorized' });
        }

        const updated = await prisma.appointment.update({
            where: { id }, data: { status: 'NO_SHOW' }
        });

        return res.json({ ...updated, message: 'Marked as no-show' });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] No-show error');
        return res.status(500).json({ error: 'Failed to mark no-show' });
    }
});

/**
 * DELETE /api/appointments/:id
 * Permanently deletes an appointment. Physician, patient, or clinic staff.
 */
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const appt = await prisma.appointment.findUnique({ where: { id } });
        if (!appt) return res.status(404).json({ error: 'Appointment not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && appt.physicianId === physician.id;
        const isPatient = appt.patientUserId === userId;

        const staffRecord = (!isPhysician && !isPatient) ? await prisma.clinicStaff.findFirst({
            where: { userId, clinicId: appt.clinicId, isActive: true }
        }) : null;

        if (!isPhysician && !isPatient && !staffRecord) {
            return res.status(403).json({ error: 'Not authorized' });
        }

        await prisma.appointment.delete({ where: { id } });

        return res.json({ message: 'Appointment deleted' });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Delete error');
        return res.status(500).json({ error: 'Failed to delete appointment' });
    }
});

// ============================================================================
// ASSISTANT FEATURES — Check-In & Intake Notes
// ============================================================================

/**
 * PUT /api/appointments/:id/check-in
 * Marks patient as arrived. Allowed for clinic staff (assistant) OR physician.
 * Notifies physician immediately.
 */
router.put('/:id/check-in', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { room } = req.body; // Optional room number

        const appt = await prisma.appointment.findUnique({
            where: { id },
            include: {
                clinic: { select: { id: true, name: true } },
                physician: { include: { user: { select: { id: true, displayName: true } } } }
            }
        });
        if (!appt) return res.status(404).json({ error: 'Appointment not found' });

        // Check access: physician OR clinic staff
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && appt.physicianId === physician.id;

        const staffRecord = !isPhysician ? await prisma.clinicStaff.findFirst({
            where: { userId, clinicId: appt.clinicId, isActive: true }
        }) : null;

        if (!isPhysician && !staffRecord) {
            return res.status(403).json({ error: 'Not authorized to check in this patient' });
        }

        // Get patient name
        const patient = await prisma.user.findUnique({
            where: { id: appt.patientUserId },
            select: { displayName: true }
        });

        // Mark as CONFIRMED (arrived) + stamp checkedInAt in notes
        const checkinNote = JSON.stringify({
            checkedInAt: new Date().toISOString(),
            checkedInBy: userId,
            room: room || null
        });

        const updated = await prisma.appointment.update({
            where: { id },
            data: {
                status: 'CONFIRMED',
                confirmedAt: appt.confirmedAt || new Date(),
                notes: appt.notes ? `${appt.notes}\nCHECKIN:${checkinNote}` : `CHECKIN:${checkinNote}`
            }
        });

        // Notify physician: patient has arrived
        try {
            const { createNotification } = require('../services/notificationService');
            const roomText = room ? ` — Room ${room}` : '';
            await createNotification({
                userId: appt.physician.user.id,
                type: 'PATIENT_ARRIVED',
                title: 'Patient Arrived',
                message: `${patient?.displayName || 'Patient'} has checked in${roomText} (${appt.startTime})`,
                data: { appointmentId: id, patientUserId: appt.patientUserId, room }
            });
        } catch (e) { logger.warn({ err: e }, '[CheckIn] Notification error'); }

        // Auto-add to waiting room so physician sees the patient in queue
        try {
            const now = new Date();
            const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
            // Check if already in today's waiting queue
            const existingEntry = await prisma.waitingQueue.findFirst({
                where: {
                    clinicId: appt.clinicId,
                    patientUserId: appt.patientUserId,
                    queueDate: { gte: dayStart, lte: dayEnd },
                    status: { in: ['WAITING', 'BEING_SEEN'] }
                }
            });
            if (!existingEntry) {
                const last = await prisma.waitingQueue.findFirst({
                    where: { clinicId: appt.clinicId, queueDate: { gte: dayStart, lte: dayEnd } },
                    orderBy: { queueNumber: 'desc' },
                    select: { queueNumber: true }
                });
                await prisma.waitingQueue.create({
                    data: {
                        clinicId: appt.clinicId,
                        physicianUserId: appt.physician.user.id,
                        patientUserId: appt.patientUserId,
                        patientName: patient?.displayName || 'Patient',
                        queueNumber: (last?.queueNumber || 0) + 1,
                        source: 'APPOINTMENT',
                        appointmentId: id,
                        reason: appt.reason || null,
                        queueDate: new Date(dayStart)
                    }
                });
            }
        } catch (e) { logger.warn({ err: e }, '[CheckIn] Auto-add to waiting room failed'); }

        // ── Auto-create PENDING payment at check-in (Phase 1: Cash) ──
        // In Egyptian clinics, the receptionist collects cash BEFORE the patient sees the doctor.
        let autoPayment = null;
        try {
            const clinic = await prisma.clinic.findUnique({
                where: { id: appt.clinicId },
                select: { id: true, consultationFee: true, followUpFee: true }
            });
            if (clinic) {
                // Detect if follow-up: patient has prior completed visits at this clinic
                const priorVisitCount = await prisma.visit.count({
                    where: {
                        clinicId: appt.clinicId,
                        patientUserId: appt.patientUserId,
                        status: 'COMPLETED'
                    }
                });
                const isFollowUp = priorVisitCount > 0;
                const fee = isFollowUp
                    ? (clinic.followUpFee || 200)
                    : (clinic.consultationFee || 300);

                // Avoid duplicate: only create if no payment exists for this appointment
                const existingPayment = await prisma.payment.findFirst({
                    where: { appointmentId: id }
                });
                if (!existingPayment && fee > 0) {
                    autoPayment = await prisma.payment.create({
                        data: {
                            clinicId: appt.clinicId,
                            physicianId: appt.physicianId,
                            patientUserId: appt.patientUserId,
                            appointmentId: id,
                            amount: fee,
                            currency: 'EGP',
                            method: 'CASH',
                            description: isFollowUp ? 'Follow-up visit fee' : 'Consultation fee',
                            status: 'PENDING'
                        }
                    });
                }
            }
        } catch (e) { logger.warn({ err: e }, '[CheckIn] Auto-create payment failed'); }

        return res.json({
            ...updated,
            message: 'Patient checked in',
            checkedInBy: userId,
            payment: autoPayment ? { id: autoPayment.id, amount: autoPayment.amount, description: autoPayment.description } : null
        });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Check-in error');
        return res.status(500).json({ error: 'Failed to check in patient' });
    }
});

/**
 * POST /api/appointments/:id/intake-note
 * Assistant writes a pre-visit intake note for the physician to review.
 * Allowed: clinic staff with canDraftNotes, or physician.
 * Body: { note: "Patient reports chest pain for 3 days..." }
 */
router.post('/:id/intake-note', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { note } = req.body;

        if (!note?.trim()) return res.status(400).json({ error: 'Note content required' });

        const appt = await prisma.appointment.findUnique({
            where: { id },
            include: { physician: { include: { user: { select: { id: true } } } } }
        });
        if (!appt) return res.status(404).json({ error: 'Appointment not found' });

        // Check access
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isPhysician = physician && appt.physicianId === physician.id;

        const staffRecord = !isPhysician ? await prisma.clinicStaff.findFirst({
            where: { userId, clinicId: appt.clinicId, isActive: true }
        }) : null;

        if (!isPhysician && !staffRecord) {
            return res.status(403).json({ error: 'Not authorized to write intake notes' });
        }

        // Resolve physician's userId for PatientNote.physicianUserId
        const physicianUserId = isPhysician ? userId : appt.physician.user.id;

        // Upsert PatientNote with [INTAKE] prefix so physician knows it's a draft
        const intakeContent = `[INTAKE by ${userId}]\n${note.trim()}`;
        const existing = await prisma.patientNote.findFirst({
            where: {
                physicianUserId,
                patientUserId: appt.patientUserId,
                content: { startsWith: `[INTAKE]` }
            }
        });

        let savedNote;
        if (existing) {
            savedNote = await prisma.patientNote.update({
                where: { id: existing.id },
                data: { content: intakeContent }
            });
        } else {
            savedNote = await prisma.patientNote.create({
                data: {
                    physicianUserId,
                    patientUserId: appt.patientUserId,
                    content: intakeContent
                }
            });
        }

        // Notify physician about the intake note
        if (!isPhysician) {
            try {
                const { createNotification } = require('../services/notificationService');
                const patient = await prisma.user.findUnique({
                    where: { id: appt.patientUserId }, select: { displayName: true }
                });
                await createNotification({
                    userId: appt.physician.user.id,
                    type: 'INTAKE_NOTE_READY',
                    title: 'Intake Note Ready',
                    message: `Pre-visit intake note written for ${patient?.displayName || 'patient'} (${appt.startTime})`,
                    data: { appointmentId: id, noteId: savedNote.id, patientUserId: appt.patientUserId }
                });
            } catch (e) { logger.warn({ err: e }, '[IntakeNote] Notification error'); }
        }

        return res.json({ ...savedNote, message: 'Intake note saved' });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Intake note error');
        return res.status(500).json({ error: 'Failed to save intake note' });
    }
});

/**
 * GET /api/appointments/queue?clinicId=xxx
 * Today's patient queue for clinic staff/assistants.
 * Returns full patient list for the clinic today, with check-in status.
 */
router.get('/queue', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId } = req.query;

        if (!clinicId) return res.status(400).json({ error: 'clinicId required' });

        // Verify access (physician OR staff)
        const physician = await prisma.physicianProfile.findUnique({
            where: { userId },
            include: { clinics: { where: { id: clinicId }, take: 1 } }
        });
        const isPhysician = physician && physician.clinics.length > 0;

        const staffRecord = !isPhysician ? await prisma.clinicStaff.findFirst({
            where: { userId, clinicId, isActive: true }
        }) : null;

        if (!isPhysician && !staffRecord) {
            return res.status(403).json({ error: 'Not staff at this clinic' });
        }

        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

        const appointments = await prisma.appointment.findMany({
            where: {
                clinicId,
                appointmentDate: { gte: startOfDay, lte: endOfDay },
                status: { in: ['PENDING', 'CONFIRMED', 'COMPLETED', 'NO_SHOW'] }
            },
            include: {
                subprofile: { select: { name: true, relation: true } },
                physician: { include: { user: { select: { displayName: true } } } }
            },
            orderBy: { startTime: 'asc' }
        });

        // Enrich with patient names + check-in status
        const enriched = await Promise.all(appointments.map(async (a) => {
            const patient = await prisma.user.findUnique({
                where: { id: a.patientUserId },
                select: { displayName: true, phone: true }
            });

            // Parse check-in status from notes
            let checkedIn = false;
            let checkedInAt = null;
            let room = null;
            if (a.notes?.includes('CHECKIN:')) {
                try {
                    const checkinStr = a.notes.split('CHECKIN:').pop();
                    const checkinData = JSON.parse(checkinStr);
                    checkedIn = true;
                    checkedInAt = checkinData.checkedInAt;
                    room = checkinData.room;
                } catch (_) { checkedIn = true; }
            }

            return { ...a, patientUser: patient, checkedIn, checkedInAt, room };
        }));

        // Fetch today's visits to overlay live visit status
        const todayVisits = await prisma.visit.findMany({
            where: {
                clinicId,
                visitDate: { gte: startOfDay, lte: endOfDay }
            },
            select: {
                id: true, patientUserId: true, status: true,
                followUpDate: true, followUpNotes: true, completedAt: true
            }
        });
        const visitByPatient = {};
        todayVisits.forEach(v => {
            visitByPatient[v.patientUserId] = v;
        });

        // Merge visit status into queue entries
        const withVisitStatus = enriched.map(a => {
            const visit = visitByPatient[a.patientUserId];
            return {
                ...a,
                visitStatus: visit?.status || null,         // 'IN_PROGRESS' | 'COMPLETED' | null
                visitFollowUp: visit?.followUpDate || null,
                visitFollowUpNotes: visit?.followUpNotes || null,
                visitCompletedAt: visit?.completedAt || null,
            };
        });

        // Queue summary
        const summary = {
            total: withVisitStatus.length,
            arrived: withVisitStatus.filter(a => a.checkedIn).length,
            pending: withVisitStatus.filter(a => !a.checkedIn && a.status !== 'COMPLETED').length,
            completed: withVisitStatus.filter(a => a.status === 'COMPLETED').length,
            noShow: withVisitStatus.filter(a => a.status === 'NO_SHOW').length,
        };

        return res.json({ queue: withVisitStatus, summary });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] Queue error');
        return res.status(500).json({ error: 'Failed to load queue' });
    }
});

// ============================================================================
// SMART SCHEDULING — AI Optimization Insights (Phase 4)
// ============================================================================

/**
 * GET /api/appointments/ai-optimize
 * Physician only. Analyzes 90 days of appointment history and generates
 * AI-powered scheduling optimization recommendations.
 *
 * Returns: { stats: {...}, insights: [...], aiProvider }
 */
router.get('/ai-optimize', async (req, res) => {
    try {
        const userId = req.user.id;

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) {
            return res.status(403).json({ error: 'Only physicians can access scheduling insights' });
        }

        // ── Stage 1: Data Aggregation (pure DB — no AI) ──

        const ninetyDaysAgo = new Date();
        ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);

        // Fetch all appointments in the last 90 days
        const allAppts = await prisma.appointment.findMany({
            where: {
                physicianId: physician.id,
                appointmentDate: { gte: ninetyDaysAgo },
            },
            select: {
                id: true,
                status: true,
                appointmentDate: true,
                startTime: true,
                endTime: true,
                appointmentType: true,
                clinicId: true,
                cancelledAt: true,
                cancelReason: true,
            },
            orderBy: { appointmentDate: 'asc' },
        });

        if (allAppts.length < 5) {
            return res.json({
                stats: null,
                insights: [],
                message: 'Not enough appointment data for analysis. Need at least 5 appointments in the last 90 days.',
            });
        }

        // Fetch visit durations (completed visits only)
        const completedVisits = await prisma.visit.findMany({
            where: {
                physicianId: physician.id,
                status: 'COMPLETED',
                completedAt: { not: null },
                visitDate: { gte: ninetyDaysAgo },
            },
            select: { visitDate: true, completedAt: true },
        });

        // Fetch time slots
        const activeSlots = await prisma.timeSlot.findMany({
            where: { physicianId: physician.id, isActive: true },
            select: { dayOfWeek: true, startTime: true, endTime: true, slotDuration: true },
        });

        // ── Compute metrics ──

        const totalAppts = allAppts.length;
        const noShows = allAppts.filter(a => a.status === 'NO_SHOW').length;
        const cancelled = allAppts.filter(a => a.status === 'CANCELLED').length;
        const completed = allAppts.filter(a => a.status === 'COMPLETED').length;

        const noShowRate = totalAppts > 0 ? parseFloat((noShows / totalAppts).toFixed(3)) : 0;
        const cancelRate = totalAppts > 0 ? parseFloat((cancelled / totalAppts).toFixed(3)) : 0;
        const completionRate = totalAppts > 0 ? parseFloat((completed / totalAppts).toFixed(3)) : 0;

        // No-show rate by day of week
        const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const byDay = {};
        for (const a of allAppts) {
            const day = new Date(a.appointmentDate).getDay();
            if (!byDay[day]) byDay[day] = { total: 0, noShow: 0, cancelled: 0 };
            byDay[day].total++;
            if (a.status === 'NO_SHOW') byDay[day].noShow++;
            if (a.status === 'CANCELLED') byDay[day].cancelled++;
        }
        const dayStats = Object.entries(byDay).map(([day, d]) => ({
            day: dayNames[parseInt(day)],
            dayIndex: parseInt(day),
            total: d.total,
            noShowRate: d.total > 0 ? parseFloat((d.noShow / d.total).toFixed(3)) : 0,
            cancelRate: d.total > 0 ? parseFloat((d.cancelled / d.total).toFixed(3)) : 0,
        })).sort((a, b) => b.total - a.total);

        // Peak hours
        const byHour = {};
        for (const a of allAppts) {
            const hour = a.startTime?.split(':')[0] || '00';
            byHour[hour] = (byHour[hour] || 0) + 1;
        }
        const peakHour = Object.entries(byHour).sort((a, b) => b[1] - a[1])[0]?.[0] || '09';
        const hourDistribution = Object.entries(byHour)
            .map(([hour, count]) => ({ hour: `${hour}:00`, count }))
            .sort((a, b) => a.hour.localeCompare(b.hour));

        // Average visit duration (from completed visits)
        let avgVisitDurationMin = null;
        if (completedVisits.length > 0) {
            const durations = completedVisits
                .map(v => (new Date(v.completedAt).getTime() - new Date(v.visitDate).getTime()) / 60000)
                .filter(d => d > 0 && d < 300); // Filter outliers (> 5 hours)
            if (durations.length > 0) {
                avgVisitDurationMin = Math.round(durations.reduce((s, d) => s + d, 0) / durations.length);
            }
        }

        // Busiest day
        const busiestDay = dayStats[0]?.day || 'N/A';

        // Unique days with appointments → avg daily count
        const uniqueDays = new Set(allAppts.map(a => new Date(a.appointmentDate).toDateString())).size;
        const avgDailyPatients = uniqueDays > 0 ? parseFloat((totalAppts / uniqueDays).toFixed(1)) : 0;

        // Slot utilization: total available slots per week × weeks vs total appointments
        const totalWeeklySlotsCapacity = activeSlots.length;
        const weeksInRange = Math.ceil(90 / 7);
        const totalCapacity = totalWeeklySlotsCapacity * weeksInRange;
        const slotUtilization = totalCapacity > 0 ? parseFloat((totalAppts / totalCapacity).toFixed(3)) : 0;

        // Average slot duration from config
        const avgSlotDuration = activeSlots.length > 0
            ? Math.round(activeSlots.reduce((s, sl) => s + (sl.slotDuration || 30), 0) / activeSlots.length)
            : 30;

        // Appointment type breakdown
        const typeBreakdown = {};
        for (const a of allAppts) {
            const t = a.appointmentType || 'IN_PERSON';
            typeBreakdown[t] = (typeBreakdown[t] || 0) + 1;
        }

        const stats = {
            totalAppointments: totalAppts,
            completed,
            noShows,
            cancelled,
            noShowRate,
            cancelRate,
            completionRate,
            avgVisitDurationMin,
            avgSlotDuration,
            peakHour: `${peakHour}:00`,
            busiestDay,
            avgDailyPatients,
            slotUtilization: Math.min(slotUtilization, 1), // cap at 100%
            dayStats,
            hourDistribution,
            typeBreakdown,
            totalActiveSlotsPerWeek: totalWeeklySlotsCapacity,
            analyzedDays: uniqueDays,
        };

        // ── Stage 2: AI Insights (LLM reasoning over aggregated stats) ──

        let insights = [];
        let aiProvider = null;

        try {
            const ai = require('../services/aiGateway');

            const result = await ai.chat({
                system: `You are a clinic scheduling optimization consultant. Analyze the appointment statistics below and provide actionable scheduling insights.

For each insight, provide a JSON object with:
- type: one of "NO_SHOW", "SLOT_DURATION", "PEAK_HOURS", "UTILIZATION", "CANCELLATION", "THROUGHPUT"
- title: Short title (max 80 chars)
- description: Actionable recommendation (2-3 sentences max). Include specific numbers from the data.
- impact: "HIGH", "MODERATE", or "LOW"

Rules:
- Generate 3-5 insights, ordered by impact (highest first)
- Focus on actionable changes the physician can make TODAY
- If no-show rate > 15%, this is HIGH impact
- If avg visit duration is significantly shorter than slot duration, suggest adjusting
- If utilization < 60%, suggest marketing/outreach or slot consolidation
- If one day has significantly higher no-show rate, call it out specifically
- Use the day-by-day and hour-by-hour data to find patterns
- Be specific with numbers: "22% no-show rate on Wednesdays" not "high no-show rate"
- Don't suggest things that require technology changes — focus on schedule adjustments

Respond ONLY with a JSON array of insight objects. No markdown, no explanation.`,

                user: `SCHEDULING STATISTICS (Last 90 days):\n${JSON.stringify(stats, null, 2)}`,

                temperature: 0.2,
                maxTokens: 1200,
                useCache: true,
                metadata: { agent: 'scheduler', userId },
            });

            aiProvider = result.provider;

            // Parse AI response
            try {
                const cleaned = result.text
                    .replace(/```json\n?/g, '')
                    .replace(/```\n?/g, '')
                    .trim();
                insights = JSON.parse(cleaned);

                // Validate and sanitize
                if (!Array.isArray(insights)) insights = [];
                insights = insights
                    .filter(i => i && i.type && i.title && i.description)
                    .map(i => ({
                        type: ['NO_SHOW', 'SLOT_DURATION', 'PEAK_HOURS', 'UTILIZATION', 'CANCELLATION', 'THROUGHPUT'].includes(i.type) ? i.type : 'THROUGHPUT',
                        title: String(i.title).substring(0, 120),
                        description: String(i.description).substring(0, 500),
                        impact: ['HIGH', 'MODERATE', 'LOW'].includes(i.impact) ? i.impact : 'MODERATE',
                    }))
                    .slice(0, 6);
            } catch {
                logger.error('[Appointments] Failed to parse AI optimization response');
                insights = [];
            }
        } catch (aiError) {
            logger.error({ err: aiError }, '[Appointments] AI optimize error');
            // Return stats without AI insights — the stats are still valuable
        }

        return res.json({ stats, insights, aiProvider });
    } catch (error) {
        logger.error({ err: error }, '[Appointments] AI optimize error');
        return res.status(500).json({ error: 'Failed to generate scheduling insights' });
    }
});

module.exports = router;
