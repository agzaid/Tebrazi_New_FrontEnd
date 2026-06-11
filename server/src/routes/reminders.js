/**
 * Follow-up Reminders Routes
 *
 * Post-visit follow-ups, medication reminders, appointment reminders.
 * Both physicians (create for patients) and patients (self-create) can use.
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
// LIST REMINDERS
// ============================================================================

/**
 * GET /api/reminders
 * Returns reminders for the current user.
 * Physician also sees reminders they created for patients.
 * Query: ?status=ACTIVE&type=MEDICATION
 */
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { status, type } = req.query;

        // Resolve the effective user: for clinic staff, use the physician's reminders
        let effectiveUserId = userId;
        let isStaffView = false;
        const clinicId = req.headers['x-clinic-id'];
        if (clinicId && req.user.userType !== 'PHYSICIAN') {
            const staffRecord = await prisma.clinicStaff.findFirst({
                where: { userId, clinicId, isActive: true }
            });
            if (staffRecord) {
                const clinic = await prisma.clinic.findUnique({
                    where: { id: clinicId },
                    select: { physician: { select: { userId: true } } }
                });
                if (clinic?.physician?.userId) {
                    effectiveUserId = clinic.physician.userId;
                    isStaffView = true;
                }
            }
        }

        const where = {
            OR: [
                { userId: effectiveUserId },      // reminders for the physician (or their patients)
                { createdById: effectiveUserId }   // reminders created by the physician
            ]
        };
        if (status) where.status = status;
        if (type) where.type = type;

        const reminders = await prisma.reminder.findMany({
            where,
            orderBy: { remindAt: 'asc' }
        });

        // Enrich with names
        const enriched = await Promise.all(reminders.map(async (r) => {
            const forUser = await prisma.user.findUnique({
                where: { id: r.userId },
                select: { displayName: true }
            });
            const byUser = r.createdById !== r.userId
                ? await prisma.user.findUnique({ where: { id: r.createdById }, select: { displayName: true } })
                : null;
            return {
                ...r,
                forName: forUser?.displayName || 'Unknown',
                createdByName: byUser?.displayName || null,
                isOverdue: r.status === 'ACTIVE' && new Date(r.remindAt) < new Date(),
                isMine: r.userId === effectiveUserId
            };
        }));

        // Auto-populate FOLLOW_UP from visits with followUpDate
        const isPhysician = req.user.userType === 'PHYSICIAN' || isStaffView;
        if (!type || type === 'FOLLOW_UP') {
            try {
                const followUpVisits = await prisma.visit.findMany({
                    where: {
                        patientUserId: isPhysician ? undefined : effectiveUserId,
                        physicianId: isPhysician ? (await prisma.physicianProfile.findUnique({ where: { userId: effectiveUserId } }))?.id : undefined,
                        followUpDate: { not: null },
                        status: 'COMPLETED'
                    },
                    include: {
                        physician: { include: { user: { select: { displayName: true } } } },
                        clinic: { select: { name: true } }
                    }
                });

                // Track which visit IDs already have a real reminder to avoid duplicates
                const existingVisitIds = new Set(enriched.filter(r => r.visitId).map(r => r.visitId));

                for (const visit of followUpVisits) {
                    if (existingVisitIds.has(visit.id)) continue; // skip if already a real reminder
                    const followUpDate = new Date(visit.followUpDate);
                    const isPast = followUpDate < new Date();
                    const drName = visit.physician?.user?.displayName || 'Doctor';

                    enriched.push({
                        id: `followup-${visit.id}`,
                        userId: effectiveUserId,
                        createdById: visit.physician?.userId || effectiveUserId,
                        title: `Follow-up with Dr. ${drName}`,
                        description: visit.followUpNotes || (visit.clinic?.name ? `At ${visit.clinic.name}` : null),
                        type: 'FOLLOW_UP',
                        status: isPast ? 'ACTIVE' : 'ACTIVE',
                        remindAt: followUpDate,
                        recurrence: null,
                        completedAt: null,
                        snoozedUntil: null,
                        visitId: visit.id,
                        appointmentId: null,
                        prescriptionId: null,
                        notes: null,
                        forName: isPhysician ? (await prisma.user.findUnique({ where: { id: visit.patientUserId }, select: { displayName: true } }))?.displayName : null,
                        createdByName: drName,
                        isOverdue: isPast,
                        isMine: !isPhysician,
                        isAutoGenerated: true // flag so frontend knows this is from a visit
                    });
                }
            } catch (e) { console.error('[Reminders] Follow-up auto-populate error:', e.message); }
        }

        // Re-sort after merging
        enriched.sort((a, b) => new Date(a.remindAt) - new Date(b.remindAt));

        return res.json(enriched);
    } catch (error) {
        console.error('[Reminders] List error:', error);
        return res.status(500).json({ error: 'Failed to list reminders' });
    }
});

// ============================================================================
// GET UPCOMING (next 7 days)
// ============================================================================

router.get('/upcoming', async (req, res) => {
    try {
        const userId = req.user.id;
        const now = new Date();
        const weekLater = new Date(now);
        weekLater.setDate(weekLater.getDate() + 7);

        const reminders = await prisma.reminder.findMany({
            where: {
                userId,
                status: 'ACTIVE',
                remindAt: { gte: now, lte: weekLater }
            },
            orderBy: { remindAt: 'asc' }
        });

        return res.json(reminders);
    } catch (error) {
        return res.status(500).json({ error: 'Failed' });
    }
});

// ============================================================================
// CREATE REMINDER
// ============================================================================

/**
 * POST /api/reminders
 * Body: { title, description?, type?, remindAt, recurrence?, patientUserId?, appointmentId?, visitId?, prescriptionId?, notes? }
 */
router.post('/', async (req, res) => {
    try {
        const { title, description, type, remindAt, recurrence, patientUserId, appointmentId, visitId, prescriptionId, notes } = req.body;
        if (!title || !remindAt) return res.status(400).json({ error: 'title and remindAt required' });

        const reminder = await prisma.reminder.create({
            data: {
                userId: patientUserId || req.user.id, // for patient or self
                createdById: req.user.id,
                title,
                description: description || null,
                type: type || 'CUSTOM',
                remindAt: new Date(remindAt),
                recurrence: recurrence || null,
                patientUserId: patientUserId || null,
                appointmentId: appointmentId || null,
                visitId: visitId || null,
                prescriptionId: prescriptionId || null,
                notes: notes || null
            }
        });

        return res.status(201).json(reminder);
    } catch (error) {
        console.error('[Reminders] Create error:', error);
        return res.status(500).json({ error: 'Failed to create' });
    }
});

// ============================================================================
// MEDICATION SCHEDULE — Auto-create dose reminders from frequency
// ============================================================================

/**
 * POST /api/reminders/medication-schedule
 * Body: { drugName, dosage?, frequency, firstDoseTime, medicationId? }
 * 
 * Parses frequency to determine dose count and interval:
 *   "3 times a day" / "every 8 hours" → 3 doses, 8h apart
 *   "twice daily" / "every 12 hours" / "2 times" → 2 doses, 12h apart
 *   "once daily" / "every 24 hours" / "1 time" → 1 dose
 *   "4 times a day" / "every 6 hours" → 4 doses, 6h apart
 * 
 * Creates individual DAILY-recurring reminders for each dose time.
 */
router.post('/medication-schedule', async (req, res) => {
    try {
        const { drugName, dosage, frequency, firstDoseTime, medicationId } = req.body;
        if (!drugName || !frequency || !firstDoseTime) {
            return res.status(400).json({ error: 'drugName, frequency, and firstDoseTime are required' });
        }

        const userId = req.user.id;

        // Parse frequency to get number of doses per day
        const freq = frequency.toLowerCase().trim();
        let dosesPerDay = 1;

        if (/every\s*(\d+)\s*h/i.test(freq)) {
            const hours = parseInt(freq.match(/every\s*(\d+)\s*h/i)[1]);
            dosesPerDay = Math.round(24 / hours);
        } else if (/(\d+)\s*times?\s*(a\s*day|daily|\/\s*day)/i.test(freq)) {
            dosesPerDay = parseInt(freq.match(/(\d+)\s*times?/i)[1]);
        } else if (/three\s*times|thrice|t\.?i\.?d/i.test(freq)) {
            dosesPerDay = 3;
        } else if (/twice|two\s*times|b\.?i\.?d|2\s*x/i.test(freq)) {
            dosesPerDay = 2;
        } else if (/four\s*times|q\.?i\.?d|4\s*x/i.test(freq)) {
            dosesPerDay = 4;
        } else if (/once|one\s*time|o\.?d|1\s*x/i.test(freq)) {
            dosesPerDay = 1;
        }

        // Clamp to reasonable range
        dosesPerDay = Math.max(1, Math.min(dosesPerDay, 12));
        const intervalHours = Math.round(24 / dosesPerDay);

        // Parse first dose time (expects "HH:mm" or ISO datetime)
        let firstDose;
        if (firstDoseTime.includes('T') || firstDoseTime.includes('-')) {
            firstDose = new Date(firstDoseTime);
        } else {
            // "09:00" format — set to today
            const [h, m] = firstDoseTime.split(':').map(Number);
            firstDose = new Date();
            firstDose.setHours(h, m, 0, 0);
            // If the time has passed today, start tomorrow
            if (firstDose < new Date()) {
                firstDose.setDate(firstDose.getDate() + 1);
            }
        }

        // Remove any existing medication reminders for this drug
        await prisma.reminder.deleteMany({
            where: {
                userId,
                type: 'MEDICATION',
                title: { contains: drugName },
                status: 'ACTIVE'
            }
        });

        // Create one reminder per dose
        const createdReminders = [];
        for (let i = 0; i < dosesPerDay; i++) {
            const doseTime = new Date(firstDose.getTime() + i * intervalHours * 60 * 60 * 1000);
            const doseLabel = dosesPerDay === 1 ? '' : ` (Dose ${i + 1}/${dosesPerDay})`;
            const timeStr = doseTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

            const reminder = await prisma.reminder.create({
                data: {
                    userId,
                    createdById: userId,
                    title: `💊 ${drugName}${doseLabel}`,
                    description: `${dosage ? dosage + ' — ' : ''}Take at ${timeStr}`,
                    type: 'MEDICATION',
                    remindAt: doseTime,
                    recurrence: 'DAILY',
                    notes: JSON.stringify({ drugName, dosage, frequency, doseNumber: i + 1, totalDoses: dosesPerDay, intervalHours, medicationId })
                }
            });
            createdReminders.push(reminder);
        }

        // Send notification confirming the schedule
        try {
            const notificationService = require('../services/notificationService');
            const doseTimesText = createdReminders.map((r, i) => {
                const t = new Date(r.remindAt);
                return t.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
            }).join(', ');

            await notificationService.send({
                userId,
                type: 'MEDICATION_REMINDER_SET',
                title: `Pill reminder set: ${drugName}`,
                message: `${dosesPerDay} dose${dosesPerDay > 1 ? 's' : ''} daily at ${doseTimesText}`,
                data: { drugName, dosesPerDay, intervalHours }
            });
        } catch (e) { console.error('[Reminders] Notification error:', e.message); }

        return res.status(201).json({
            reminders: createdReminders,
            schedule: {
                drugName,
                dosage,
                dosesPerDay,
                intervalHours,
                doseTimes: createdReminders.map(r => r.remindAt),
                recurrence: 'DAILY'
            }
        });
    } catch (error) {
        console.error('[Reminders] Medication schedule error:', error);
        return res.status(500).json({ error: 'Failed to create medication schedule' });
    }
});

// ============================================================================
// COMPLETE
// ============================================================================

router.put('/:id/complete', async (req, res) => {
    try {
        const reminder = await prisma.reminder.findUnique({ where: { id: req.params.id } });
        if (!reminder) return res.status(404).json({ error: 'Not found' });

        // Handle recurrence: create next instance if recurring
        if (reminder.recurrence) {
            const nextDate = new Date(reminder.remindAt);
            switch (reminder.recurrence) {
                case 'DAILY': nextDate.setDate(nextDate.getDate() + 1); break;
                case 'WEEKLY': nextDate.setDate(nextDate.getDate() + 7); break;
                case 'MONTHLY': nextDate.setMonth(nextDate.getMonth() + 1); break;
            }
            await prisma.reminder.create({
                data: {
                    userId: reminder.userId,
                    createdById: reminder.createdById,
                    title: reminder.title,
                    description: reminder.description,
                    type: reminder.type,
                    remindAt: nextDate,
                    recurrence: reminder.recurrence,
                    patientUserId: reminder.patientUserId,
                    appointmentId: reminder.appointmentId,
                    visitId: reminder.visitId,
                    prescriptionId: reminder.prescriptionId,
                    notes: reminder.notes
                }
            });
        }

        const updated = await prisma.reminder.update({
            where: { id: req.params.id },
            data: { status: 'COMPLETED', completedAt: new Date() }
        });

        return res.json(updated);
    } catch (error) {
        return res.status(500).json({ error: 'Failed' });
    }
});

// ============================================================================
// SNOOZE
// ============================================================================

/**
 * PUT /api/reminders/:id/snooze
 * Body: { hours?: number } — default 24h
 */
router.put('/:id/snooze', async (req, res) => {
    try {
        const { hours } = req.body;
        const snoozeHours = hours || 24;
        const snoozedUntil = new Date();
        snoozedUntil.setHours(snoozedUntil.getHours() + snoozeHours);

        const updated = await prisma.reminder.update({
            where: { id: req.params.id },
            data: { status: 'SNOOZED', snoozedUntil }
        });

        return res.json(updated);
    } catch (error) {
        return res.status(500).json({ error: 'Failed' });
    }
});

// ============================================================================
// DISMISS
// ============================================================================

router.put('/:id/dismiss', async (req, res) => {
    try {
        const updated = await prisma.reminder.update({
            where: { id: req.params.id },
            data: { status: 'DISMISSED' }
        });
        return res.json(updated);
    } catch (error) {
        return res.status(500).json({ error: 'Failed' });
    }
});

// ============================================================================
// DELETE
// ============================================================================

router.delete('/:id', async (req, res) => {
    try {
        const reminder = await prisma.reminder.findUnique({ where: { id: req.params.id } });
        if (!reminder) return res.status(404).json({ error: 'Not found' });

        const userId = req.user.id;
        if (reminder.userId !== userId && reminder.createdById !== userId) {
            return res.status(403).json({ error: 'Not authorized' });
        }

        await prisma.reminder.delete({ where: { id: req.params.id } });
        return res.json({ message: 'Deleted' });
    } catch (error) {
        return res.status(500).json({ error: 'Failed' });
    }
});

module.exports = router;
