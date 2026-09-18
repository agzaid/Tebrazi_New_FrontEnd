/**
 * Prescriptions & Drug Interaction Routes
 *
 * Physician creates prescriptions from visits, signs & sends to patient.
 * Drug interaction checking is a placeholder for LLM integration.
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const { auditLog } = require('../middleware/audit');
const prisma = require('../lib/prisma');
const { generateRxPDFHtml } = require('../services/pdfService');
const logger = require('../lib/logger');
const { cacheMiddleware } = require('../lib/cacheMiddleware');
const { parseFrequency, getDefaultDoseTimes } = require('../utils/medicationScheduleUtils');



router.use(authCheck);

// ============================================================================
// LIST PRESCRIPTIONS
// ============================================================================

/**
 * GET /api/prescriptions
 * Physician: their prescriptions. Patient: prescriptions sent to them.
 * Query: ?visitId=xxx to filter by visit
 */
router.get('/', cacheMiddleware(15), async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;
        const { visitId } = req.query;

        let where = {};

        if (userType === 'PHYSICIAN') {
            const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
            if (!physician) return res.json([]);
            where.physicianId = physician.id;
        } else {
            // Patients see sent prescriptions via their visits
            where.visit = { patientUserId: userId };
            where.status = { in: ['CONFIRMED', 'SENT', 'DISPENSED'] };
        }

        if (visitId) where.visitId = visitId;

        const prescriptions = await prisma.prescription.findMany({
            where,
            include: {
                visit: {
                    select: {
                        id: true, chiefComplaint: true, visitDate: true,
                        patientUserId: true,
                        clinic: { select: { name: true } }
                    }
                },
                physician: {
                    select: { specialty: true, user: { select: { displayName: true } } }
                },
                subprofile: { select: { name: true, relation: true } }
            },
            orderBy: { createdAt: 'desc' }
        });

        // Batch-fetch patient names for physicians (avoid N+1)
        if (userType === 'PHYSICIAN') {
            const patientIds = [...new Set(prescriptions.map(rx => rx.visit.patientUserId).filter(Boolean))];
            const patients = patientIds.length > 0
                ? await prisma.user.findMany({ where: { id: { in: patientIds } }, select: { id: true, displayName: true } })
                : [];
            const patientMap = Object.fromEntries(patients.map(p => [p.id, p.displayName]));

            const enriched = prescriptions.map(rx => ({
                ...rx,
                patientName: patientMap[rx.visit.patientUserId] || undefined,
            }));
            return res.json(enriched);
        }

        return res.json(prescriptions);
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] List error');
        return res.status(500).json({ error: 'Failed to list prescriptions' });
    }
});

// ============================================================================
// CREATE PRESCRIPTION
// ============================================================================

/**
 * POST /api/prescriptions
 * Body: { visitId, medications: [{drugName, dosage, frequency, duration, instructions}], notes? }
 */
router.post('/', auditLog('CREATE', 'prescription'), async (req, res) => {
    try {
        const userId = req.user.id;
        const { visitId, medications, notes } = req.body;

        if (!visitId || !medications || !Array.isArray(medications) || medications.length === 0) {
            return res.status(400).json({ error: 'visitId and at least one medication are required' });
        }

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.status(400).json({ error: 'Physician profile required' });

        // Verify the visit belongs to this physician
        const visit = await prisma.visit.findFirst({
            where: { id: visitId, physicianId: physician.id }
        });
        if (!visit) return res.status(403).json({ error: 'Visit not found or not yours' });

        const prescription = await prisma.prescription.create({
            data: {
                visitId,
                physicianId: physician.id,
                subprofileId: visit.subprofileId,
                medications,
                notes: notes || null,
                // Auto-sign: physician's authenticated account implicitly signs at creation
                status: 'SIGNED',
                signedAt: new Date()
            },
            include: {
                visit: { select: { chiefComplaint: true, visitDate: true } }
            }
        });

        return res.status(201).json(prescription);
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Create error');
        return res.status(500).json({ error: 'Failed to create prescription' });
    }
});

/**
 * GET /api/prescriptions/summary
 * Lightweight status counts for the physician dashboard badge.
 */
router.get('/summary', cacheMiddleware(30), async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json({ signed: 0, sent: 0, total: 0 });
        const [signed, sent, total] = await Promise.all([
            prisma.prescription.count({ where: { physicianId: physician.id, status: { in: ['CONFIRMED', 'SIGNED'] } } }),
            prisma.prescription.count({ where: { physicianId: physician.id, status: 'SENT' } }),
            prisma.prescription.count({ where: { physicianId: physician.id } }),
        ]);
        return res.json({ signed, sent, total });
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Summary error');
        return res.status(500).json({ error: 'Failed to get prescription summary' });
    }
});

// ============================================================================
// M3.3: DRUG INTERACTION ALERT HISTORY (must be before /:id)
// ============================================================================

router.get('/interaction-history', async (req, res) => {
    try {
        const userId = req.user.id;
        const limit = parseInt(req.query.limit) || 20;

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        const history = await prisma.interactionAlert.findMany({
            where: { physicianId: physician.id },
            orderBy: { checkedAt: 'desc' },
            take: limit
        });

        return res.json(history);
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Interaction history error');
        return res.status(500).json({ error: 'Failed to load interaction history' });
    }
});

// ============================================================================
// GET SINGLE PRESCRIPTION
// ============================================================================

router.get('/:id', async (req, res) => {

    try {
        const { id } = req.params;

        const prescription = await prisma.prescription.findUnique({
            where: { id },
            include: {
                visit: {
                    select: {
                        id: true, chiefComplaint: true, visitDate: true,
                        patientUserId: true,
                        clinic: { select: { name: true, phone: true, address: true } }
                    }
                },
                physician: {
                    select: {
                        specialty: true, licenseNumber: true,
                        user: { select: { displayName: true, email: true } }
                    }
                },
                subprofile: { select: { name: true, relation: true, dateOfBirth: true } }
            }
        });

        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });

        // Access: physician who wrote it or the patient
        const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        const isPhysician = physician && prescription.physicianId === physician.id;
        const isPatient = prescription.visit.patientUserId === req.user.id;

        if (!isPhysician && !isPatient) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const patientUser = await prisma.user.findUnique({
            where: { id: prescription.visit.patientUserId },
            select: { displayName: true, email: true, phone: true }
        });

        return res.json({ ...prescription, patientUser, isPhysician });
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Get error');
        return res.status(500).json({ error: 'Failed to get prescription' });
    }
});

// ============================================================================
// UPDATE PRESCRIPTION (medications, notes)
// ============================================================================

router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { medications, notes } = req.body;

        const prescription = await prisma.prescription.findUnique({ where: { id } });
        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        if (!physician || prescription.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your prescription' });
        }

        // Allow editing SIGNED prescriptions (before they've been sent)
        if (prescription.status === 'SENT') {
            return res.status(400).json({ error: 'Cannot edit a prescription that has already been sent' });
        }

        const updateData = {};
        if (medications !== undefined) updateData.medications = medications;
        if (notes !== undefined) updateData.notes = notes;

        const updated = await prisma.prescription.update({
            where: { id },
            data: updateData
        });

        return res.json(updated);
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Update error');
        return res.status(500).json({ error: 'Failed to update prescription' });
    }
});

// ============================================================================
// SIGN PRESCRIPTION
// ============================================================================

router.put('/:id/sign', async (req, res) => {
    try {
        const { id } = req.params;

        const prescription = await prisma.prescription.findUnique({ where: { id } });
        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        if (!physician || prescription.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your prescription' });
        }

        const updated = await prisma.prescription.update({
            where: { id },
            data: { status: 'CONFIRMED', signedAt: new Date() }
        });

        return res.json({ ...updated, message: 'Prescription signed' });
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Sign error');
        return res.status(500).json({ error: 'Failed to sign prescription' });
    }
});

// ============================================================================
// SEND TO PATIENT
// ============================================================================

router.put('/:id/send', async (req, res) => {
    try {
        const { id } = req.params;

        const prescription = await prisma.prescription.findUnique({ where: { id } });
        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        if (!physician || prescription.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your prescription' });
        }

        // Auto-sign is now done at creation — no DRAFT block needed

        const updated = await prisma.prescription.update({
            where: { id },
            data: { status: 'SENT', sentToPatientAt: new Date() }
        });

        // PI2: Notify patient that prescription is ready
        try {
            const { createNotification } = require('../services/notificationService');
            const visit = await prisma.visit.findUnique({
                where: { id: prescription.visitId },
                select: { patientUserId: true }
            });
            const docUser = await prisma.user.findUnique({
                where: { id: req.user.id },
                select: { displayName: true }
            });
            if (visit?.patientUserId) {
                await createNotification({
                    userId: visit.patientUserId,
                    type: 'PRESCRIPTION_SENT',
                    title: 'New Prescription Available',
                    message: `Dr. ${docUser?.displayName || 'Your doctor'} has sent you a new prescription. View it in your Prescriptions page.`,
                    data: { prescriptionId: id },
                    sendEmail: true
                });
            }
        } catch (e) { logger.error({ err: e }, '[Prescriptions] Notification error'); }

        // Auto-create medication reminders for each drug with a frequency
        try {
            const medications = Array.isArray(prescription.medications) ? prescription.medications : [];
            const visit = await prisma.visit.findUnique({
                where: { id: prescription.visitId },
                select: { patientUserId: true }
            });
            const patientUserId = visit?.patientUserId;

            if (patientUserId && medications.length > 0) {
                let remindersCreated = 0;

                for (const med of medications) {
                    if (!med.frequency || !med.drugName) continue;

                    const { dosesPerDay, intervalHours } = parseFrequency(med.frequency);
                    const doseTimes = getDefaultDoseTimes(dosesPerDay);
                    const drugName = med.drugName;
                    const dosage = med.dosage || '';
                    const frequency = med.frequency;

                    // Remove any existing ACTIVE medication reminders for this drug + patient
                    await prisma.reminder.deleteMany({
                        where: {
                            userId: patientUserId,
                            type: 'MEDICATION',
                            title: { contains: drugName },
                            status: 'ACTIVE'
                        }
                    });

                    // Create DAILY-recurring reminders for each dose time
                    for (let i = 0; i < doseTimes.length; i++) {
                        const [h, m] = doseTimes[i].split(':').map(Number);
                        const doseTime = new Date();
                        doseTime.setHours(h, m, 0, 0);
                        // If the time has already passed today, start tomorrow
                        if (doseTime < new Date()) {
                            doseTime.setDate(doseTime.getDate() + 1);
                        }

                        const doseLabel = dosesPerDay === 1 ? '' : ` (Dose ${i + 1}/${dosesPerDay})`;
                        const timeStr = doseTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

                        await prisma.reminder.create({
                            data: {
                                userId: patientUserId,
                                createdById: req.user.id,
                                title: `💊 ${drugName}${doseLabel}`,
                                description: `${dosage ? dosage + ' — ' : ''}Take at ${timeStr}`,
                                type: 'MEDICATION',
                                remindAt: doseTime,
                                recurrence: 'DAILY',
                                prescriptionId: id,
                                notes: JSON.stringify({ drugName, dosage, frequency, doseNumber: i + 1, totalDoses: dosesPerDay, intervalHours })
                            }
                        });
                        remindersCreated++;
                    }
                }

                // Notify patient about auto-created reminders
                if (remindersCreated > 0) {
                    try {
                        const { createNotification } = require('../services/notificationService');
                        await createNotification({
                            userId: patientUserId,
                            type: 'MEDICATION_REMINDER_SET',
                            title: 'Medication Reminders Set',
                            message: `${remindersCreated} medication reminder${remindersCreated > 1 ? 's have' : ' has'} been automatically created from your new prescription.`,
                            data: { prescriptionId: id },
                            sendEmail: false
                        });
                    } catch (e) { logger.error({ err: e }, '[Prescriptions] Reminder notification error'); }
                }

                logger.info({ prescriptionId: id, remindersCreated }, '[Prescriptions] Auto-created medication reminders');
            }
        } catch (e) { logger.error({ err: e }, '[Prescriptions] Auto-reminder creation error'); }

        return res.json({ ...updated, message: 'Prescription sent to patient' });
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Send error');
        return res.status(500).json({ error: 'Failed to send prescription' });
    }
});

// ============================================================================
// DISPENSE PRESCRIPTION (with optional inventory deduction)
// ============================================================================

/**
 * PUT /api/prescriptions/:id/dispense
 * Marks prescription as DISPENSED and optionally deducts inventory.
 * Body: { inventoryItems?: [{ itemId, quantity }] }
 */
router.put('/:id/dispense', async (req, res) => {
    try {
        const { id } = req.params;
        const { inventoryItems } = req.body;

        const prescription = await prisma.prescription.findUnique({ where: { id } });
        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        if (!physician || prescription.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your prescription' });
        }

        const updated = await prisma.prescription.update({
            where: { id },
            data: { status: 'DISPENSED' }
        });

        // Auto-deduct inventory if items are provided
        let deducted = [];
        if (Array.isArray(inventoryItems) && inventoryItems.length > 0) {
            for (const { itemId, quantity } of inventoryItems) {
                if (!itemId || !quantity) continue;
                const item = await prisma.inventoryItem.findUnique({ where: { id: itemId } });
                if (!item || !item.isActive) continue;

                const qty = parseInt(quantity);

                // Atomic decrement to prevent race conditions
                const [updatedItem, tx] = await prisma.$transaction([
                    prisma.inventoryItem.update({
                        where: { id: itemId },
                        data: { currentStock: { decrement: qty } }
                    }),
                    prisma.inventoryTransaction.create({
                        data: {
                            itemId,
                            type: 'DISPENSED',
                            quantity: -qty,
                            previousStock: item.currentStock,
                            newStock: Math.max(0, item.currentStock - qty),
                            prescriptionId: id,
                            notes: `Dispensed via prescription`,
                            performedById: req.user.id
                        }
                    })
                ]);

                // If stock went negative, rollback
                if (updatedItem.currentStock < 0) {
                    await prisma.inventoryItem.update({
                        where: { id: itemId },
                        data: { currentStock: { increment: qty } }
                    });
                    continue; // Skip this item — insufficient stock
                }

                deducted.push({ itemId, name: item.name, quantity: qty, newStock: updatedItem.currentStock });
            }
        }

        return res.json({ ...updated, message: 'Prescription dispensed', inventoryDeducted: deducted });
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Dispense error');
        return res.status(500).json({ error: 'Failed to dispense prescription' });
    }
});

// ============================================================================
// DRUG INTERACTION CHECK (AI placeholder)
// ============================================================================

// ============================================================================
// M3.4: PRESCRIPTION REFILL REQUESTS
// ============================================================================

/**
 * POST /api/prescriptions/:id/refill-request
 * Patient requests a refill on an existing prescription.
 */
router.post('/:id/refill-request', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { notes } = req.body;

        const prescription = await prisma.prescription.findUnique({
            where: { id },
            include: { visit: { select: { patientUserId: true } } }
        });
        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });
        if (prescription.visit.patientUserId !== userId) {
            return res.status(403).json({ error: 'Not your prescription' });
        }
        if (!['SENT', 'DISPENSED', 'CONFIRMED'].includes(prescription.status)) {
            return res.status(400).json({ error: 'Can only request refill on sent/dispensed prescriptions' });
        }
        if (prescription.refillStatus === 'PENDING') {
            return res.status(400).json({ error: 'Refill request already pending' });
        }

        const updated = await prisma.prescription.update({
            where: { id },
            data: {
                refillRequestedAt: new Date(),
                refillStatus: 'PENDING',
                refillNotes: notes || null
            }
        });

        // Notify physician
        try {
            const { createNotification } = require('../services/notificationService');
            const patient = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
            const physician = await prisma.physicianProfile.findUnique({ where: { id: prescription.physicianId }, select: { userId: true } });
            if (physician) {
                await createNotification({
                    userId: physician.userId,
                    type: 'REFILL_REQUEST',
                    title: 'Prescription Refill Request',
                    message: `${patient?.displayName || 'A patient'} requested a prescription refill.`,
                    data: { prescriptionId: id },
                    sendEmail: false
                });
            }
        } catch (e) { logger.error({ err: e }, '[Rx] Refill notification error'); }

        return res.json({ refillStatus: updated.refillStatus, refillRequestedAt: updated.refillRequestedAt });
    } catch (error) {
        logger.error({ err: error }, '[Rx] Refill request error');
        return res.status(500).json({ error: 'Failed to request refill' });
    }
});

/**
 * PUT /api/prescriptions/:id/refill-respond
 * Physician approves or denies a refill request.
 * Body: { action: 'APPROVED' | 'DENIED', notes?: string }
 */
router.put('/:id/refill-respond', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { action, notes } = req.body;

        if (!['APPROVED', 'DENIED'].includes(action)) {
            return res.status(400).json({ error: 'Action must be APPROVED or DENIED' });
        }

        const prescription = await prisma.prescription.findUnique({
            where: { id },
            include: { visit: { select: { patientUserId: true } } }
        });
        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || prescription.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your prescription' });
        }
        if (prescription.refillStatus !== 'PENDING') {
            return res.status(400).json({ error: 'No pending refill request' });
        }

        const updated = await prisma.prescription.update({
            where: { id },
            data: {
                refillStatus: action,
                refillNotes: notes || prescription.refillNotes
            }
        });

        // Notify patient
        try {
            const { createNotification } = require('../services/notificationService');
            await createNotification({
                userId: prescription.visit.patientUserId,
                type: 'REFILL_RESPONSE',
                title: `Refill ${action === 'APPROVED' ? 'Approved' : 'Denied'}`,
                message: `Your prescription refill request has been ${action.toLowerCase()}.${notes ? ' Note: ' + notes : ''}`,
                data: { prescriptionId: id },
                sendEmail: true
            });
        } catch (e) { logger.error({ err: e }, '[Rx] Refill response notification error'); }

        return res.json({ refillStatus: updated.refillStatus, refillNotes: updated.refillNotes });
    } catch (error) {
        logger.error({ err: error }, '[Rx] Refill respond error');
        return res.status(500).json({ error: 'Failed to respond to refill' });
    }
});

// ============================================================================
// PATIENT MEDICATION CONTROL — Stop/Resume individual medications
// ============================================================================

/**
 * PUT /api/prescriptions/:id/stop-medication
 * Patient marks a specific medication as stopped (no longer taking).
 * Body: { medicationIndex: number }
 */
router.put('/:id/stop-medication', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { medicationIndex } = req.body;

        if (medicationIndex === undefined || medicationIndex === null) {
            return res.status(400).json({ error: 'medicationIndex is required' });
        }

        const prescription = await prisma.prescription.findUnique({
            where: { id },
            include: { visit: { select: { patientUserId: true } } }
        });
        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });
        if (prescription.visit.patientUserId !== userId) {
            return res.status(403).json({ error: 'Not your prescription' });
        }

        const meds = Array.isArray(prescription.medications) ? [...prescription.medications] : [];
        if (medicationIndex < 0 || medicationIndex >= meds.length) {
            return res.status(400).json({ error: 'Invalid medication index' });
        }

        // Mark as stopped
        meds[medicationIndex] = {
            ...meds[medicationIndex],
            stoppedAt: new Date().toISOString(),
            stoppedByPatient: true,
        };

        await prisma.prescription.update({
            where: { id },
            data: { medications: meds }
        });

        return res.json({ message: `Stopped ${meds[medicationIndex].drugName}`, medications: meds });
    } catch (error) {
        logger.error({ err: error }, '[Rx] Stop medication error');
        return res.status(500).json({ error: 'Failed to stop medication' });
    }
});

/**
 * PUT /api/prescriptions/:id/resume-medication
 * Patient resumes a previously stopped medication.
 * Body: { medicationIndex: number }
 */
router.put('/:id/resume-medication', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { medicationIndex } = req.body;

        const prescription = await prisma.prescription.findUnique({
            where: { id },
            include: { visit: { select: { patientUserId: true } } }
        });
        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });
        if (prescription.visit.patientUserId !== userId) {
            return res.status(403).json({ error: 'Not your prescription' });
        }

        const meds = Array.isArray(prescription.medications) ? [...prescription.medications] : [];
        if (medicationIndex < 0 || medicationIndex >= meds.length) {
            return res.status(400).json({ error: 'Invalid medication index' });
        }

        // Remove stopped flags
        const { stoppedAt, stoppedByPatient, ...cleanMed } = meds[medicationIndex];
        meds[medicationIndex] = cleanMed;

        await prisma.prescription.update({
            where: { id },
            data: { medications: meds }
        });

        return res.json({ message: `Resumed ${meds[medicationIndex].drugName}`, medications: meds });
    } catch (error) {
        logger.error({ err: error }, '[Rx] Resume medication error');
        return res.status(500).json({ error: 'Failed to resume medication' });
    }
});

/**
 * POST /api/prescriptions/check-interactions
 * Body: { medications: [drugName, ...], subprofileId? }
 * Checks for interactions between listed drugs + patient's existing medications.
 */
router.post('/check-interactions', async (req, res) => {
    try {
        const { medications = [], subprofileId, visitId } = req.body;

        // Source 1: Get existing medications from the subprofile's current medication list
        let existingDrugs = [];
        if (subprofileId) {
            const existing = await prisma.currentMedication.findMany({
                where: { subprofileId, isActive: true },
                select: { drugName: true }
            });
            existingDrugs = existing.map(m => m.drugName);
        }

        // Source 2: Cross-prescription awareness — pull active drugs from ALL
        // prescriptions for this patient (from other doctors' visits)
        let patientUserId = null;
        if (visitId) {
            const visit = await prisma.visit.findUnique({
                where: { id: visitId },
                select: { patientUserId: true }
            });
            patientUserId = visit?.patientUserId;
        } else {
            // If called from patient's standalone page, use their own ID
            const userType = req.user.userType;
            if (userType !== 'PHYSICIAN') {
                patientUserId = req.user.id;
            }
        }

        if (patientUserId) {
            // Pull from all active prescriptions
            const otherRx = await prisma.prescription.findMany({
                where: {
                    visit: { patientUserId },
                    status: { in: ['SIGNED', 'CONFIRMED', 'SENT', 'DISPENSED'] }
                },
                select: { medications: true }
            });
            for (const rx of otherRx) {
                if (Array.isArray(rx.medications)) {
                    // Skip medications the patient has stopped taking
                    existingDrugs.push(...rx.medications
                        .filter(m => !m.stoppedAt)
                        .map(m => m.drugName || m)
                        .filter(Boolean));
                }
            }

            // Also pull current medications from ALL subprofiles for this patient
            if (!subprofileId) {
                const subprofiles = await prisma.familySubprofile.findMany({
                    where: { patientProfile: { userId: patientUserId } },
                    select: { id: true }
                });
                for (const sp of subprofiles) {
                    const meds = await prisma.currentMedication.findMany({
                        where: { subprofileId: sp.id, isActive: true },
                        select: { drugName: true }
                    });
                    existingDrugs.push(...meds.map(m => m.drugName));
                }
            }
        }

        const inputMeds = Array.isArray(medications) ? medications.filter(Boolean) : [];
        const allDrugs = [...new Set([...inputMeds, ...existingDrugs].filter(Boolean))];

        if (allDrugs.length < 2) {
            return res.json({ interactions: [], drugsChecked: allDrugs, message: allDrugs.length === 0 ? 'No active medications found' : 'Only 1 active medication found — no interactions to check' });
        }

        // ── AI-Powered Drug Interaction Check (Phase 1C) ──
        // Two-stage: OpenFDA + LLM reasoning via aiGateway
        const ai = require('../services/aiGateway');

        // Get patient allergies + conditions for context
        let patientAllergies = [];
        let patientConditions = [];
        if (subprofileId || patientUserId) {
            try {
                const subId = subprofileId || (await prisma.familySubprofile.findFirst({
                    where: { patientProfile: { userId: patientUserId } },
                    select: { id: true }
                }))?.id;

                if (subId) {
                    const [allergies, conditions] = await Promise.all([
                        prisma.allergy.findMany({ where: { subprofileId: subId, isActive: true }, select: { allergen: true } }),
                        prisma.chronicCondition.findMany({ where: { subprofileId: subId, isActive: true }, select: { name: true } }),
                    ]);
                    patientAllergies = allergies.map(a => a.allergen);
                    patientConditions = conditions.map(c => c.name);
                }
            } catch { /* continue without context */ }
        }

        const result = await ai.checkDrugs({
            drugs: allDrugs,
            patientAllergies,
            patientConditions,
            metadata: { agent: 'drug_check', userId: req.user.id },
        });

        // M3.3: Log the interaction check (for both physicians and patients)
        try {
            const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
            await prisma.interactionAlert.create({
                data: {
                    physicianId: physician?.id || null,
                    patientUserId: !physician ? req.user.id : null,
                    drugs: allDrugs,
                    interactions: result.interactions,
                    alertCount: result.interactions.length
                }
            });
        } catch (e) { logger.error({ err: e }, '[Rx] Interaction log error'); }

        return res.json({
            interactions: result.interactions,
            drugsChecked: allDrugs,
            message: result.message,
        });
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] Interaction check error');
        return res.status(500).json({ error: 'Failed to check interactions' });
    }
});


// ============================================================================
// GENERATE BRANDED PDF (E6)
// ============================================================================

/**
 * GET /api/prescriptions/:id/pdf
 * Generates branded prescription HTML for print/PDF.
 */
router.get('/:id/pdf', async (req, res) => {
    try {
        const { id } = req.params;

        const prescription = await prisma.prescription.findUnique({
            where: { id },
            include: {
                visit: {
                    select: {
                        patientUserId: true,
                        clinicPatientId: true,
                        clinicPatient: { select: { name: true } },
                        clinic: {
                            select: { name: true, address: true, city: true, phone: true, logo: true }
                        }
                    }
                },
                physician: {
                    select: {
                        specialty: true, licenseNumber: true,
                        user: { select: { displayName: true } }
                    }
                },
                subprofile: { select: { name: true, relation: true } }
            }
        });

        if (!prescription) return res.status(404).json({ error: 'Prescription not found' });

        // Access check
        const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        const isPhysician = physician && prescription.physicianId === physician.id;
        const isPatient = prescription.visit.patientUserId === req.user.id;
        if (!isPhysician && !isPatient) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Resolve patient name — prefer clinicPatient.name, then platform user, then subprofile
        let patientDisplayName = 'Patient';
        if (prescription.subprofile) {
            patientDisplayName = `${prescription.subprofile.name} (${prescription.subprofile.relation})`;
        } else if (prescription.visit.clinicPatient?.name) {
            patientDisplayName = prescription.visit.clinicPatient.name;
        } else {
            const patientUser = await prisma.user.findUnique({
                where: { id: prescription.visit.patientUserId },
                select: { displayName: true }
            });
            patientDisplayName = patientUser?.displayName || 'Patient';
        }

        const html = generateRxPDFHtml({
            clinic: prescription.visit.clinic || { name: 'Clinic' },
            physician: {
                name: prescription.physician.user.displayName,
                specialty: prescription.physician.specialty || '',
                licenseNumber: prescription.physician.licenseNumber || ''
            },
            patient: {
                name: patientDisplayName
            },
            prescription,
            medications: Array.isArray(prescription.medications) ? prescription.medications : []
        });

        res.setHeader('Content-Type', 'text/html');
        return res.send(html);
    } catch (error) {
        logger.error({ err: error }, '[Prescriptions] PDF error');
        return res.status(500).json({ error: 'Failed to generate PDF' });
    }
});


// ============================================================================
// VOICE-TO-PRESCRIPTION (Rx Dictation)
// ============================================================================

/**
 * POST /api/prescriptions/transcribe-rx
 * Accepts audio file, transcribes it, then uses AI to parse the transcript
 * into structured medication objects.
 *
 * Body: multipart/form-data with 'audio' field + optional 'language'
 * Returns: { transcript, medications: [{drugName, dosage, frequency, duration, instructions}] }
 */
const multerRx = require('multer');
const rxUpload = multerRx({
    storage: multerRx.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('audio/')) cb(null, true);
        else cb(new Error('Only audio files are allowed'), false);
    }
});

const { aiUsageCheck } = require('../services/aiUsageLimiter');

router.post('/transcribe-rx', rxUpload.single('audio'), aiUsageCheck('scribe'), async (req, res) => {
    try {
        const userId = req.user.id;

        if (!req.file) {
            return res.status(400).json({ error: 'No audio file provided' });
        }

        // Verify physician
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) {
            return res.status(403).json({ error: 'Only physicians can dictate prescriptions' });
        }

        const ai = require('../services/aiGateway');

        // Step 1: Transcribe audio
        const transcribeResult = await ai.transcribe({
            audio: req.file.buffer,
            language: req.body.language || 'en',
            metadata: { agent: 'scribe', context: 'prescription_dictation', userId },
        });

        const transcript = transcribeResult.text;
        if (!transcript || transcript.trim().length < 3) {
            return res.status(400).json({ error: 'Could not transcribe audio. Please try again.' });
        }

        // Step 2: Parse transcript into structured medications using AI
        const parseResult = await ai.chat({
            system: `You are a prescription parser for physicians. Given a dictated prescription transcript, extract ONLY the medications mentioned. Return a JSON array of medication objects.

For each medication, extract:
- drugName: The drug name (required)
- dosage: Dose amount and form (e.g., "500mg", "10mg tablet")
- frequency: How often (e.g., "Once daily", "Twice daily", "Three times daily", "Every 8 hours")
- duration: Treatment duration (e.g., "7 days", "30 days", "2 weeks", "ongoing")
- instructions: Special instructions (e.g., "Take with food", "Before bedtime", "On empty stomach")

Rules:
- Extract ONLY what is explicitly mentioned. Do NOT infer or add information.
- If a field is not mentioned, set it to an empty string "".
- Normalize drug names to proper capitalization (e.g., "metformin" → "Metformin").
- Normalize frequency to standard phrases (e.g., "once a day" → "Once daily", "BID" → "Twice daily", "TID" → "Three times daily").
- If the doctor says "and" or lists multiple drugs, create separate entries for each.
- Return ONLY a JSON array. No markdown, no explanation.

Example input: "Amoxicillin 500mg three times a day for 7 days, and Ibuprofen 400mg as needed for pain"
Example output: [{"drugName":"Amoxicillin","dosage":"500mg","frequency":"Three times daily","duration":"7 days","instructions":""},{"drugName":"Ibuprofen","dosage":"400mg","frequency":"As needed","duration":"","instructions":"For pain"}]`,

            user: transcript,
            temperature: 0.1,
            maxTokens: 1000,
            metadata: { agent: 'scribe', context: 'rx_parse', userId },
        });

        // Parse AI response
        let medications = [];
        try {
            const cleaned = parseResult.text
                .replace(/```json\n?/g, '')
                .replace(/```\n?/g, '')
                .trim();
            medications = JSON.parse(cleaned);

            if (!Array.isArray(medications)) medications = [];
            medications = medications
                .filter(m => m && m.drugName)
                .map(m => ({
                    drugName: String(m.drugName || '').trim(),
                    dosage: String(m.dosage || '').trim(),
                    frequency: String(m.frequency || '').trim(),
                    duration: String(m.duration || '').trim(),
                    instructions: String(m.instructions || '').trim(),
                }));
        } catch {
            logger.error({ rawText: parseResult.text }, '[Rx Dictation] Failed to parse AI response');
            // Return transcript even if parsing fails
            return res.json({
                transcript,
                medications: [],
                parseError: 'Could not parse medications from transcript. Please add them manually.',
            });
        }

        return res.json({
            transcript,
            medications,
            transcribeDuration: transcribeResult.duration,
        });
    } catch (error) {
        logger.error({ err: error }, '[Rx Dictation] Error');
        return res.status(500).json({ error: error.message || 'Failed to transcribe prescription' });
    }
});

// ============================================================================
// EXTRACT PRESCRIPTIONS FROM PLAN TEXT (AI-powered)
// ============================================================================

/**
 * POST /api/prescriptions/extract-from-plan
 * Extracts structured medication data from the SOAP Plan section text.
 * Body: { planText: string }
 * Returns: { medications: [{drugName, dosage, frequency, duration, instructions}] }
 */
router.post('/extract-from-plan', async (req, res) => {
    try {
        const { planText } = req.body;
        if (!planText || planText.trim().length < 5) {
            return res.status(400).json({ error: 'Plan text is required' });
        }

        const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        if (!physician) {
            return res.status(403).json({ error: 'Only physicians can extract prescriptions' });
        }

        const ai = require('../services/aiGateway');

        const result = await ai.chat({
            system: `You are a prescription parser. Given the PLAN section of a SOAP note, extract ONLY the medications mentioned. Return a JSON array of medication objects.

For each medication, extract:
- drugName: The drug name (required)
- dosage: Dose amount and form (e.g., "500mg", "10mg tablet")
- frequency: How often (e.g., "Once daily", "Twice daily", "Three times daily", "Every 8 hours")
- duration: Treatment duration (e.g., "7 days", "30 days", "2 weeks", "ongoing")
- instructions: Special instructions (e.g., "Take with food", "Before bedtime", "On empty stomach")

Rules:
- Extract ONLY medications (drugs, drops, injections, etc.). Skip non-medication items (referrals, follow-ups, lifestyle advice).
- If a field is not mentioned, set it to an empty string "".
- Normalize drug names to proper capitalization.
- Normalize frequency to standard phrases (e.g., "once a day" → "Once daily", "BID" → "Twice daily", "TID" → "Three times daily", "QID" → "Four times daily").
- Return ONLY a JSON array. No markdown, no explanation, no code fences.
- If no medications found, return an empty array [].`,

            user: planText,
            temperature: 0.1,
            maxTokens: 1000,
            useCache: false,
            metadata: { agent: 'specialty_extract', userId: req.user.id },
        });

        let medications = [];
        try {
            const jsonMatch = result.text.match(/\[[\s\S]*\]/);
            if (jsonMatch) {
                medications = JSON.parse(jsonMatch[0]);
                if (!Array.isArray(medications)) medications = [];
                medications = medications
                    .filter(m => m && m.drugName)
                    .map(m => ({
                        drugName: String(m.drugName || '').trim(),
                        dosage: String(m.dosage || '').trim(),
                        frequency: String(m.frequency || '').trim(),
                        duration: String(m.duration || '').trim(),
                        instructions: String(m.instructions || '').trim(),
                    }));
            }
        } catch (parseErr) {
            logger.error({ rawText: result.text?.slice(0, 200) }, '[Rx Extract] Failed to parse AI response');
        }

        logger.info({ count: medications.length }, '[Rx Extract] Extracted medications from plan text');
        return res.json({ medications });
    } catch (error) {
        logger.error({ err: error }, '[Rx Extract] Error');
        return res.status(500).json({ error: 'Failed to extract medications' });
    }
});

module.exports = router;
