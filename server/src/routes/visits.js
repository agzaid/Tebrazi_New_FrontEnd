/**
 * Clinical Visits & SOAP Notes
 *
 * Physician creates a visit for a connected patient, documents it via
 * raw notes or (future) voice, then structures the documentation into
 * SOAP notes. Completed visits become visible to the patient.
 */

const express = require('express');
const router = express.Router();
const { aiUsageCheck } = require('../services/aiUsageLimiter');
const { authCheck } = require('../middleware/auth');
const { auditLog } = require('../middleware/audit');
const prisma = require('../lib/prisma');
const { softDeleteFilter, parsePagination } = require('../lib/queryHelpers');
const logger = require('../lib/logger');
const { cacheMiddleware } = require('../lib/cacheMiddleware');



router.use(authCheck);

// ============================================================================
// SPECIALTY TEMPLATE — Returns structured exam fields for physician's specialty
// ============================================================================

/**
 * GET /api/visits/specialty-template
 * Returns the specialty exam template for the current physician's specialty.
 * Cached on the frontend — call once per session.
 */
router.get('/specialty-template', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json({ template: null, allTemplates: [] });

        const { getTemplateForSpecialty, SPECIALTY_TEMPLATES } = require('../config/specialtyTemplates');
        const matched = getTemplateForSpecialty(physician.specialty);

        // Return all template summaries for the picker dropdown
        const allTemplates = Object.values(SPECIALTY_TEMPLATES).map(t => ({
            key: t.key, label: t.label, icon: t.icon
        }));

        return res.json({
            template: matched || null,
            specialty: physician.specialty,
            allTemplates
        });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Specialty template error');
        return res.status(500).json({ error: 'Failed to load specialty template' });
    }
});

/**
 * GET /api/visits/specialty-template/:key
 * Returns the full template definition for a specific specialty key.
 */
router.get('/specialty-template/:key', async (req, res) => {
    try {
        const { SPECIALTY_TEMPLATES } = require('../config/specialtyTemplates');
        const template = SPECIALTY_TEMPLATES[req.params.key];
        if (!template) return res.status(404).json({ error: 'Template not found' });
        return res.json({ template });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Specialty template by key error');
        return res.status(500).json({ error: 'Failed to load template' });
    }
});

// ============================================================================
// PHYSICIAN — LIST VISITS
// ============================================================================

/**
 * GET /api/visits
 * For physicians: lists their visits (filterable by clinicId, status).
 * For patients: lists visits where they are the patient (completed only).
 */
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;
        const { clinicId, status } = req.query;
        const { page, limit, skip } = parsePagination(req.query);

        let where = { ...softDeleteFilter };

        if (userType === 'PHYSICIAN') {
            // Get physician profile
            const physician = await prisma.physicianProfile.findUnique({
                where: { userId }
            });
            if (!physician) return res.json({ data: [], pagination: { total: 0, page, limit, pages: 0 } });
            where.physicianId = physician.id;
            if (clinicId) where.clinicId = clinicId;
            // Filter by specific patient if requested (for timeline view)
            if (req.query.patientUserId) where.patientUserId = req.query.patientUserId;
            // Filter by subprofile (family member)
            if (req.query.subprofileId) where.subprofileId = req.query.subprofileId;
            // Physicians never see ARCHIVED visits (soft-deleted)
            if (status) {
                where.status = status;
            } else {
                where.status = { not: 'ARCHIVED' };
            }
        } else {
            // Patients see COMPLETED + ARCHIVED (soft-deleted by physician)
            // Exclude visits the patient has dismissed
            where.patientUserId = userId;
            where.status = { in: ['COMPLETED', 'ARCHIVED'] };
            where.patientDismissedAt = null;
        }

        const [visits, total] = await Promise.all([
            prisma.visit.findMany({
                where,
                include: {
                    clinic: { select: { id: true, name: true, specialty: true } },
                    physician: {
                        select: { id: true, specialty: true, user: { select: { displayName: true } } }
                    },
                    subprofile: { select: { id: true, name: true, relation: true } },
                    clinicPatient: { select: { id: true, name: true, phone: true } },
                    _count: { select: { prescriptions: true, investigations: true } }
                },
                orderBy: { visitDate: 'desc' },
                take: limit,
                skip
            }),
            prisma.visit.count({ where })
        ]);

        const pagination = { total, page, limit, pages: Math.ceil(total / limit) };

        // For patients, strip SOAP notes and return
        if (userType !== 'PHYSICIAN') {
            const safeVisits = visits.map(v => {
                const { subjective, objective, assessment, plan, rawNotes, rawTranscript, audioUrl, ...safe } = v;
                return safe;
            });
            return res.json({ data: safeVisits, pagination });
        }

        // For physicians, enrich with patient info (batch query to avoid N+1)
        const patientUserIds = [...new Set(
            visits.filter(v => !v.clinicPatient && v.patientUserId).map(v => v.patientUserId)
        )];
        const patients = patientUserIds.length > 0
            ? await prisma.user.findMany({
                where: { id: { in: patientUserIds } },
                select: { id: true, displayName: true, email: true }
            })
            : [];
        const patientMap = Object.fromEntries(patients.map(p => [p.id, p]));

        const enriched = visits.map(v => {
            if (v.clinicPatient) {
                return { ...v, patientUser: { displayName: v.clinicPatient.name, phone: v.clinicPatient.phone } };
            }
            return { ...v, patientUser: patientMap[v.patientUserId] || null };
        });

        return res.json({ data: enriched, pagination });
    } catch (error) {
        logger.error({ err: error }, '[Visits] List error');
        return res.status(500).json({ error: 'Failed to list visits', detail: error.message });
    }
});

// ============================================================================
// PHYSICIAN — CREATE VISIT
// ============================================================================

/**
 * POST /api/visits
 * Creates a new visit. Physician must have a clinic and be connected to the patient.
 * Body: { clinicId, patientUserId, subprofileId?, chiefComplaint?, rawNotes? }
 */
router.post('/', auditLog('CREATE', 'visit'), async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, patientUserId, subprofileId, clinicPatientId, chiefComplaint, rawNotes, appointmentId } = req.body;

        if (!clinicId) {
            return res.status(400).json({ error: 'clinicId is required' });
        }
        // Either patientUserId (app user) or clinicPatientId (local chart) is required
        if (!patientUserId && !clinicPatientId) {
            return res.status(400).json({ error: 'patientUserId or clinicPatientId is required' });
        }

        // Verify physician profile
        const physician = await prisma.physicianProfile.findUnique({
            where: { userId }
        });
        if (!physician) {
            return res.status(400).json({ error: 'Physician profile required' });
        }

        // Verify clinic ownership
        const clinic = await prisma.clinic.findFirst({
            where: { id: clinicId, physicianId: physician.id }
        });
        if (!clinic) {
            return res.status(403).json({ error: 'Not your clinic' });
        }

        // If clinicPatientId provided, resolve linkedUserId for backward compat
        let resolvedPatientUserId = patientUserId;
        if (clinicPatientId && !patientUserId) {
            const cp = await prisma.clinicPatient.findUnique({ where: { id: clinicPatientId } });
            resolvedPatientUserId = cp?.linkedUserId || userId; // fallback to physician as placeholder
        }

        // Auto-propagate subprofileId from appointment if not explicitly set
        let resolvedSubprofileId = subprofileId || null;
        if (!resolvedSubprofileId && appointmentId) {
            try {
                const appt = await prisma.appointment.findUnique({
                    where: { id: appointmentId },
                    select: { subprofileId: true }
                });
                if (appt?.subprofileId) resolvedSubprofileId = appt.subprofileId;
            } catch { /* continue without */ }
        }

        const visit = await prisma.visit.create({
            data: {
                organizationId: clinic.organizationId,
                clinicId,
                physicianId: physician.id,
                patientUserId: resolvedPatientUserId,
                subprofileId: resolvedSubprofileId,
                clinicPatientId: clinicPatientId || null,
                chiefComplaint: chiefComplaint || null,
                rawNotes: rawNotes || null,
                visitDate: new Date()
            },
            include: {
                clinic: { select: { name: true } },
                subprofile: { select: { name: true, relation: true } },
                clinicPatient: { select: { id: true, name: true, phone: true } }
            }
        });

        // Update clinicPatient lastVisitDate
        if (clinicPatientId) {
            await prisma.clinicPatient.update({
                where: { id: clinicPatientId },
                data: { lastVisitDate: new Date() }
            }).catch(() => {});
        }

        return res.status(201).json(visit);
    } catch (error) {
        logger.error({ err: error }, '[Visits] Create error');
        return res.status(500).json({ error: 'Failed to create visit' });
    }
});

// ============================================================================
// GET SINGLE VISIT
// ============================================================================

/**
 * GET /api/visits/:id
 * Returns visit details. Physician or patient can view.
 */
router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        // Try full query first, fall back to simpler query if a relation fails
        let visit;
        try {
            visit = await prisma.visit.findUnique({
                where: { id },
                include: {
                    clinic: { select: { id: true, name: true, specialty: true, phone: true } },
                    physician: {
                        select: {
                            id: true, specialty: true, licenseNumber: true,
                            user: { select: { displayName: true, email: true } }
                        }
                    },
                    subprofile: { select: { id: true, name: true, relation: true } },
                    prescriptions: true,
                    investigations: true
                }
            });
        } catch (includeErr) {
            // Fallback: some relations may not exist in deployed DB (e.g., investigations)
            logger.warn({ err: includeErr, visitId: id }, '[Visits] Full include failed, trying minimal query');
            visit = await prisma.visit.findUnique({
                where: { id },
                include: {
                    clinic: { select: { id: true, name: true, specialty: true, phone: true } },
                    physician: {
                        select: {
                            id: true, specialty: true, licenseNumber: true,
                            user: { select: { displayName: true, email: true } }
                        }
                    },
                    prescriptions: true,
                }
            });
            if (visit) {
                visit.investigations = [];
                visit.subprofile = null;
            }
        }

        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        // Check access: physician who created it OR the patient
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } }).catch(() => null);
        const isPhysician = physician && visit.physicianId === physician.id;
        const isPatient = visit.patientUserId === userId;

        if (!isPhysician && !isPatient) {
            return res.status(403).json({ error: 'Access denied' });
        }

        // Enrich with patient name (from User or ClinicPatient)
        let patientUser = null;
        if (visit.clinicPatientId) {
            const cp = await prisma.clinicPatient.findUnique({
                where: { id: visit.clinicPatientId },
                select: { name: true, phone: true, email: true }
            });
            patientUser = cp ? { displayName: cp.name, email: cp.email, phone: cp.phone } : null;
        } else {
            patientUser = await prisma.user.findUnique({
                where: { id: visit.patientUserId },
                select: { displayName: true, email: true, phone: true }
            });
        }

        // M1.7: Selective note sharing for patient view
        // sharedSections = null → share all (backward compatible)
        // sharedSections = ['subjective','assessment','plan'] → share only those
        if (isPatient && !isPhysician) {
            const shared = Array.isArray(visit.sharedSections) ? visit.sharedSections : null;

            // Always hide raw clinical data
            const { rawNotes, rawTranscript, audioUrl, ...safeVisit } = visit;

            // Selectively share SOAP sections
            if (shared !== null) {
                if (!shared.includes('subjective')) safeVisit.subjective = null;
                if (!shared.includes('objective')) safeVisit.objective = null;
                if (!shared.includes('assessment')) safeVisit.assessment = null;
                if (!shared.includes('plan')) safeVisit.plan = null;
            }
            // If shared is null, all SOAP sections pass through (backward compatible)

            return res.json({
                ...safeVisit,
                patientUser,
                isPhysician: false,
                sharedSections: shared // let frontend know what's shared
            });
        }

        return res.json({ ...visit, patientUser, isPhysician });
    } catch (error) {
        logger.error({ err: error, visitId: req.params.id, prismaCode: error.code, prismaMeta: error.meta }, '[Visits] Get error');
        // Return specific message for common Prisma errors
        if (error.code === 'P2025') {
            return res.status(404).json({ error: 'Visit record not found or has been deleted' });
        }
        if (error.code === 'P2021' || error.code === 'P2022') {
            return res.status(500).json({ error: 'Database schema mismatch. Please contact support.' });
        }
        return res.status(500).json({ error: 'Failed to get visit', details: process.env.NODE_ENV === 'development' ? error.message : undefined });
    }
});

// ============================================================================
// UPDATE VISIT (SOAP notes, raw notes, metadata)
// ============================================================================

/**
 * PUT /api/visits/:id
 * Physician updates the visit documentation.
 */
router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const {
            rawNotes, rawTranscript, chiefComplaint, diagnosis,
            diagnosisCodes, specialtyData,
            subjective, objective, assessment, plan,
            followUpDate, followUpNotes
        } = req.body;

        // Verify physician ownership
        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        if (visit.status === 'COMPLETED') {
            // Allow only follow-up date/notes edits on completed visits
            const isFollowUpOnly = (followUpDate !== undefined || followUpNotes !== undefined)
                && rawNotes === undefined && rawTranscript === undefined
                && chiefComplaint === undefined && diagnosis === undefined
                && diagnosisCodes === undefined && subjective === undefined
                && objective === undefined && assessment === undefined && plan === undefined;
            if (!isFollowUpOnly) {
                return res.status(400).json({ error: 'Cannot edit a completed visit' });
            }
            // Apply only follow-up fields
            const followUpData = {};
            if (followUpDate !== undefined) followUpData.followUpDate = followUpDate ? new Date(followUpDate) : null;
            if (followUpNotes !== undefined) followUpData.followUpNotes = followUpNotes;
            const updated = await prisma.visit.update({
                where: { id },
                data: followUpData
            });

            // Notify patient about follow-up date change (only if date actually changed)
            const oldDate = visit.followUpDate ? visit.followUpDate.toISOString().split('T')[0] : null;
            const newDate = followUpDate || null;
            if (newDate && newDate !== oldDate) {
                try {
                    const { createNotification } = require('../services/notificationService');
                    const physician = await prisma.physicianProfile.findUnique({ where: { userId }, include: { user: { select: { displayName: true } } } });
                    const fDate = new Date(followUpDate).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
                    await createNotification({
                        userId: visit.patientUserId,
                        type: 'FOLLOW_UP_SET',
                        title: 'Follow-up Date Set',
                        message: `Dr. ${physician?.user?.displayName || 'Your doctor'} has scheduled a follow-up for ${fDate}.${followUpNotes ? ' Note: ' + followUpNotes : ''}`,
                        data: { visitId: id, followUpDate },
                        sendEmail: true
                    });
                } catch (e) { logger.error({ err: e }, '[Visits] Follow-up notification error'); }
            }

            return res.json(updated);
        }

        const updateData = {};
        if (rawNotes !== undefined) updateData.rawNotes = rawNotes;
        if (rawTranscript !== undefined) updateData.rawTranscript = rawTranscript;
        if (chiefComplaint !== undefined) updateData.chiefComplaint = chiefComplaint;
        if (diagnosis !== undefined) updateData.diagnosis = diagnosis;
        if (diagnosisCodes !== undefined) updateData.diagnosisCodes = diagnosisCodes;
        if (subjective !== undefined) updateData.subjective = subjective;
        if (objective !== undefined) updateData.objective = objective;
        if (assessment !== undefined) updateData.assessment = assessment;
        if (plan !== undefined) updateData.plan = plan;
        if (specialtyData !== undefined) updateData.specialtyData = specialtyData;
        if (followUpDate !== undefined) updateData.followUpDate = followUpDate ? new Date(followUpDate) : null;
        if (followUpNotes !== undefined) updateData.followUpNotes = followUpNotes;

        const updated = await prisma.visit.update({
            where: { id },
            data: updateData
        });

        return res.json(updated);
    } catch (error) {
        logger.error({ err: error }, '[Visits] Update error');
        return res.status(500).json({ error: 'Failed to update visit' });
    }
});

// ============================================================================
// COMPLETE VISIT
// ============================================================================

/**
 * PUT /api/visits/:id/complete
 * Marks visit as completed. This makes it visible to the patient.
 * M1.7: Accepts { sharedSections: ['subjective','assessment','plan'] } to control
 *        which SOAP note sections are visible to the patient. null = share all.
 */
router.put('/:id/complete', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { sharedSections } = req.body; // M1.7: array of section keys or null

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        // M1.7: Validate sharedSections if provided
        const validSections = ['subjective', 'objective', 'assessment', 'plan'];
        let sectionsToStore = null; // null = share all
        if (Array.isArray(sharedSections)) {
            sectionsToStore = sharedSections.filter(s => validSections.includes(s));
            if (sectionsToStore.length === 0) sectionsToStore = null; // empty = share all
        }

        const updated = await prisma.visit.update({
            where: { id },
            data: {
                status: 'COMPLETED',
                completedAt: new Date(),
                sharedSections: sectionsToStore
            }
        });

        // Auto-complete the linked appointment if it exists
        if (visit.appointmentId) {
            try {
                await prisma.appointment.update({
                    where: { id: visit.appointmentId },
                    data: { status: 'COMPLETED' }
                });
            } catch (e) { logger.error({ err: e }, '[Visits] Failed to auto-complete linked appointment'); }
        }

        // Notify patient (K5: email wired)
        try {
            const { createNotification } = require('../services/notificationService');
            await createNotification({
                userId: visit.patientUserId,
                type: 'VISIT_COMPLETED',
                title: 'Visit Summary Available',
                message: `Your visit summary is now available. Check your health records for details.`,
                data: { visitId: id },
                sendEmail: true
            });
        } catch (e) { logger.error({ err: e }, '[Visits] Notification error'); }

        // Notify clinic staff (receptionist) that visit is complete
        try {
            const { createNotification } = require('../services/notificationService');
            const clinicStaff = await prisma.clinicStaff.findMany({
                where: { clinicId: visit.clinicId, isActive: true },
                select: { userId: true }
            });
            const patientUser = await prisma.user.findUnique({
                where: { id: visit.patientUserId },
                select: { displayName: true }
            });
            const followUpText = updated.followUpDate
                ? ` — Follow-up: ${new Date(updated.followUpDate).toLocaleDateString()}`
                : '';
            for (const staff of clinicStaff) {
                await createNotification({
                    userId: staff.userId,
                    type: 'VISIT_COMPLETED_STAFF',
                    title: 'Visit Completed',
                    message: `${patientUser?.displayName || 'Patient'}'s visit is done${followUpText}`,
                    data: { visitId: id, patientUserId: visit.patientUserId,
                            followUpDate: updated.followUpDate, clinicId: visit.clinicId }
                });
            }
        } catch (e) { logger.warn({ err: e }, '[Visits] Staff notification error'); }

        // Auto-complete waiting room entry
        try {
            const now = new Date();
            const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
            await prisma.waitingQueue.updateMany({
                where: {
                    clinicId: visit.clinicId,
                    patientUserId: visit.patientUserId,
                    queueDate: { gte: dayStart, lte: dayEnd },
                    status: { in: ['WAITING', 'BEING_SEEN'] }
                },
                data: { status: 'COMPLETED', completedAt: new Date() }
            });
        } catch (e) { logger.warn({ err: e }, '[Visits] Auto-complete waiting room failed'); }

        // ── Link existing payment to this visit (Phase 1: Cash) ──
        // Payment was created at check-in (before the visit). Now link it via visitId.
        try {
            if (visit.appointmentId) {
                await prisma.payment.updateMany({
                    where: { appointmentId: visit.appointmentId, visitId: null },
                    data: { visitId: id }
                });
            }
        } catch (e) { logger.warn({ err: e }, '[Visits] Link payment to visit failed'); }

        return res.json({ ...updated, message: 'Visit completed and shared with patient' });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Complete error');
        return res.status(500).json({ error: 'Failed to complete visit' });
    }
});

// ============================================================================
// M2.2: PATIENT POST-VISIT FEEDBACK / QUESTIONS
// ============================================================================

/**
 * PUT /api/visits/:id/patient-feedback
 * Patient can add notes/questions to a completed visit.
 * This is visible to the physician on the visit detail page.
 */
router.put('/:id/patient-feedback', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { feedback } = req.body;

        if (!feedback || !feedback.trim()) {
            return res.status(400).json({ error: 'Feedback text is required' });
        }

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        // Only the patient can add feedback
        if (visit.patientUserId !== userId) {
            return res.status(403).json({ error: 'Only the patient can leave feedback' });
        }

        // Only on completed visits
        if (visit.status !== 'COMPLETED') {
            return res.status(400).json({ error: 'Can only add feedback to completed visits' });
        }

        const updated = await prisma.visit.update({
            where: { id },
            data: {
                patientFeedback: feedback.trim(),
                patientFeedbackAt: new Date()
            }
        });

        // Notify the physician
        try {
            const { createNotification } = require('../services/notificationService');
            const patient = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
            const physicianProfile = await prisma.physicianProfile.findUnique({ where: { id: visit.physicianId }, select: { userId: true } });
            if (physicianProfile) {
                await createNotification({
                    userId: physicianProfile.userId,
                    type: 'PATIENT_FEEDBACK',
                    title: 'Patient Left Visit Feedback',
                    message: `${patient?.displayName || 'A patient'} left a note on a completed visit.`,
                    data: { visitId: id },
                    sendEmail: false
                });
            }
        } catch (e) { logger.error({ err: e }, '[Visits] Feedback notification error'); }

        return res.json({ patientFeedback: updated.patientFeedback, patientFeedbackAt: updated.patientFeedbackAt });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Patient feedback error');
        return res.status(500).json({ error: 'Failed to save feedback' });
    }
});
// ============================================================================
// GENERATE SOAP (AI-Powered — Phase 1B)
// ============================================================================

/**
 * POST /api/visits/:id/generate-soap
 * Generates structured SOAP note from rawNotes using AI (GPT-4o → Gemini → fallback).
 * Injects patient context (allergies, chronic conditions, medications) for accuracy.
 */
router.post('/:id/generate-soap', aiUsageCheck('soap'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { enhance, specialtyKey: clientSpecialtyKey } = req.body;

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        if (!visit.rawNotes && !visit.rawTranscript) {
            return res.status(400).json({ error: 'No notes or transcript to process' });
        }

        const source = visit.rawNotes || visit.rawTranscript || '';

        // ── Build patient context ──
        let patientContext = '';
        if (visit.subprofileId) {
            try {
                const sub = await prisma.familySubprofile.findUnique({
                    where: { id: visit.subprofileId },
                    include: {
                        allergies: true,
                        conditions: { where: { isActive: true } },
                        medications: { where: { isActive: true } },
                    }
                });
                if (sub) {
                    patientContext = [
                        `Patient: ${sub.name} (${sub.relation})`,
                        `Allergies: ${sub.allergies.map(a => `${a.allergen} (${a.severity || 'unknown'})`).join(', ') || 'None documented'}`,
                        `Chronic Conditions: ${sub.conditions.map(c => c.condition).join(', ') || 'None documented'}`,
                        `Current Medications: ${sub.medications.map(m => `${m.drugName} ${m.dosage || ''}`).join(', ') || 'None documented'}`,
                    ].join('\n');
                }
            } catch { /* continue without context */ }
        }

        // ── AI SOAP Generation ──
        try {
            const ai = require('../services/aiGateway');
            const { getTemplateForSpecialty, formatSpecialtyDataForPrompt, getFieldMapForPrompt, SPECIALTY_TEMPLATES } = require('../config/specialtyTemplates');

            // ── Detect active specialty template ──
            // Priority: 1) client sends specialtyKey (most reliable)
            //           2) template key stored in specialtyData.__templateKey
            //           3) detect from existing specialtyData field keys
            //           4) physician's profile specialty
            let activeTemplateKey = null;
            if (clientSpecialtyKey && SPECIALTY_TEMPLATES[clientSpecialtyKey]) {
                activeTemplateKey = clientSpecialtyKey;
            } else if (visit.specialtyData?.__templateKey && SPECIALTY_TEMPLATES[visit.specialtyData.__templateKey]) {
                activeTemplateKey = visit.specialtyData.__templateKey;
            } else if (visit.specialtyData && typeof visit.specialtyData === 'object') {
                // Detect template from existing field keys
                const dataKeys = Object.keys(visit.specialtyData).filter(k => k !== '__templateKey');
                if (dataKeys.length > 0) {
                    for (const [tplKey, tpl] of Object.entries(SPECIALTY_TEMPLATES)) {
                        const tplFields = new Set(tpl.sections.flatMap(s => s.fields.map(f => f.key)));
                        const matchCount = dataKeys.filter(k => tplFields.has(k)).length;
                        if (matchCount >= 2) { activeTemplateKey = tplKey; break; }
                    }
                }
            }
            if (!activeTemplateKey) {
                const matched = getTemplateForSpecialty(physician.specialty);
                if (matched) activeTemplateKey = matched.key;
            }
            logger.info({ activeTemplateKey: activeTemplateKey || 'none', specialty: physician.specialty }, '[Visits] SOAP generation');

            // ── Build specialty exam data context (existing data → SOAP Objective) ──
            let specialtyContext = '';
            if (visit.specialtyData && typeof visit.specialtyData === 'object' && activeTemplateKey) {
                try {
                    specialtyContext = formatSpecialtyDataForPrompt(visit.specialtyData, activeTemplateKey);
                } catch { /* continue without */ }
            }

            const result = await ai.chat({
                system: `You are a clinical documentation assistant. Your ONLY job is to organize the physician's raw notes into SOAP format. You are a SCRIBE, not a clinician.

CRITICAL RULES:
1. NEVER add information that is not explicitly stated in the raw notes or structured exam fields
2. NEVER suggest differential diagnoses unless the physician mentioned them
3. NEVER add treatment recommendations (like "smoking cessation advised", "lifestyle modifications", "follow-up appointments") unless the physician explicitly dictated them
4. NEVER infer or assume clinical findings, assessments, or plans
5. If the physician only stated a diagnosis, put ONLY that diagnosis in Assessment — do NOT add differentials
6. If the physician only listed medications given, put ONLY those medications in Plan — do NOT add recommendations
7. If information for a section is not in the notes, write "(Not documented)"
8. If specialty-specific structured exam data is provided, incorporate it into the OBJECTIVE section in a well-organized format

Output format — use these EXACT section headers:
SUBJECTIVE:
(ONLY symptoms, history, and complaints the physician mentioned)

OBJECTIVE:
(ONLY physical exam findings and test results the physician mentioned. Include any structured specialty exam data provided below. Organize specialty data clearly with headings.)

ASSESSMENT:
(ONLY the diagnosis or clinical impression the physician stated. Include ICD-10 code if you can identify it from the stated diagnosis. Do NOT add differentials unless the physician mentioned them.)

PLAN:
(ONLY the medications, interventions, and instructions the physician dictated. Do NOT add your own recommendations.)

${patientContext ? `\nPatient context (for reference only — do NOT add anything from here that the physician did not mention in their notes):\n${patientContext}` : ''}

You are transcribing, not practicing medicine. Output ONLY what the physician said.`,

                user: `Chief complaint: ${visit.chiefComplaint || 'Not specified'}\n\nRaw clinical notes:\n${source}${specialtyContext ? `\n\nStructured Specialty Exam Data:\n${specialtyContext}` : ''}`,
                temperature: 0.2,
                maxTokens: enhance ? 3000 : 2000,
                metadata: { agent: enhance ? 'soap_enhanced' : 'soap', visitId: id, userId },
            });

            // ── Parse SOAP sections from AI response ──
            const text = result.text || '';
            const sections = { subjective: '', objective: '', assessment: '', plan: '' };

            // Split by section headers
            const soapRegex = /(?:^|\n)\s*(SUBJECTIVE|OBJECTIVE|ASSESSMENT|PLAN)\s*:\s*/gi;
            const markers = [...text.matchAll(soapRegex)];

            if (markers.length >= 3) {
                for (let i = 0; i < markers.length; i++) {
                    const key = markers[i][1].toLowerCase();
                    const startIdx = markers[i].index + markers[i][0].length;
                    const endIdx = i + 1 < markers.length ? markers[i + 1].index : text.length;
                    sections[key] = text.substring(startIdx, endIdx).trim();
                }
            } else {
                // Fallback: use entire response as assessment
                sections.subjective = `Patient presents with: ${visit.chiefComplaint || 'unspecified complaint'}`;
                sections.assessment = text.trim();
                sections.plan = 'Review AI-generated assessment above and edit as needed.';
            }

            // ── SECOND AI CALL: Extract specialty data (separate, focused) ──
            let mergedSpecialtyData = null;
            if (activeTemplateKey) {
                const fieldMap = getFieldMapForPrompt(activeTemplateKey);
                if (fieldMap) {
                    try {
                        logger.info({ activeTemplateKey }, '[Visits] Extracting specialty data for template');
                        const extractResult = await ai.chat({
                            system: `You are a medical data extraction tool. Extract structured exam data from clinical notes into JSON format.

RULES:
- Output ONLY a valid JSON object, nothing else. No markdown, no explanation, no code fences.
- Only include fields where the physician explicitly stated a value.
- For OD/OS (right/left eye) fields: "right" or "OD" → field ending in _od, "left" or "OS" → field ending in _os
- For number fields (like IOP), output just the number as a string.
- If a value is not mentioned, do NOT include that field.
- Do NOT invent or guess values.`,
                            user: `Extract values for these fields from the clinical notes below.

Fields:
${fieldMap}

Clinical notes:
${source}`,
                            temperature: 0.1,
                            maxTokens: 500,
                            metadata: { agent: 'specialty_extract', visitId: id, userId },
                        });

                        // Parse the JSON response
                        let extractedData = null;
                        const rawExtract = (extractResult.text || '').trim();
                        // Try to parse — might be wrapped in code fences
                        const jsonMatch = rawExtract.match(/\{[\s\S]*\}/);
                        if (jsonMatch) {
                            try {
                                extractedData = JSON.parse(jsonMatch[0]);
                                logger.info({ fieldCount: Object.keys(extractedData).length }, '[Visits] Extracted specialty fields');
                            } catch (parseErr) {
                                logger.warn({ err: parseErr, rawSnippet: rawExtract.slice(0, 200) }, '[Visits] Failed to parse extraction JSON');
                            }
                        }

                        if (extractedData && Object.keys(extractedData).length > 0) {
                            const existing = (visit.specialtyData && typeof visit.specialtyData === 'object') ? { ...visit.specialtyData } : {};
                            let fieldsAdded = 0;
                            for (const [key, value] of Object.entries(extractedData)) {
                                if (value !== '' && value !== null && value !== undefined) {
                                    existing[key] = String(value);
                                    fieldsAdded++;
                                }
                            }
                            if (fieldsAdded > 0) {
                                existing.__templateKey = activeTemplateKey;
                                mergedSpecialtyData = existing;
                                logger.info({ fieldsAdded, visitId: id }, '[Visits] Populated specialty fields into visit');
                            }
                        }
                    } catch (extractErr) {
                        logger.error({ err: extractErr }, '[Visits] Specialty extraction AI call failed');
                    }
                }
            }

            const updateData = {
                subjective: sections.subjective,
                objective: sections.objective,
                assessment: sections.assessment,
                plan: sections.plan,
            };
            if (mergedSpecialtyData) {
                updateData.specialtyData = mergedSpecialtyData;
            }

            const updated = await prisma.visit.update({
                where: { id },
                data: updateData
            });

            return res.json({
                message: enhance
                    ? 'SOAP note generated with GPT-4o (enhanced). Review and edit as needed.'
                    : 'SOAP note generated by AI. Review and edit as needed.',
                subjective: updated.subjective,
                objective: updated.objective,
                assessment: updated.assessment,
                plan: updated.plan,
                aiProvider: result.provider,
                aiModel: result.model,
                enhanced: !!enhance,
                aiUsage: req.aiUsage || null,
                // New: specialty data extracted from dictation
                specialtyData: mergedSpecialtyData || null,
                specialtyKey: activeTemplateKey || null,
            });
        } catch (aiError) {
            logger.error({ err: aiError }, '[Visits] AI SOAP error, using template fallback');

            // ── Template fallback (same as old placeholder) ──
            const lines = source.split('\n').filter(l => l.trim());
            const subjective = `Patient presents with: ${visit.chiefComplaint || 'unspecified complaint'}.\n\nPatient reports:\n${lines.slice(0, Math.ceil(lines.length / 3)).join('\n') || '(See raw notes)'}`;
            const objective = `Physical examination findings:\n${lines.slice(Math.ceil(lines.length / 3), Math.ceil(2 * lines.length / 3)).join('\n') || '(Pending examination documentation)'}`;
            const assessment = `Clinical assessment:\n${lines.slice(Math.ceil(2 * lines.length / 3)).join('\n') || '(Pending clinical assessment)'}`;
            const plan = `Treatment plan:\n- Follow-up as needed\n- ${visit.followUpNotes || 'Continue monitoring'}`;

            const updated = await prisma.visit.update({
                where: { id },
                data: { subjective, objective, assessment, plan }
            });

            return res.json({
                message: 'SOAP note generated (template — AI unavailable). Edit as needed.',
                subjective: updated.subjective,
                objective: updated.objective,
                assessment: updated.assessment,
                plan: updated.plan,
                aiProvider: 'template',
            });
        }
    } catch (error) {
        logger.error({ err: error }, '[Visits] Generate SOAP error');
        return res.status(500).json({ error: 'Failed to generate SOAP note' });
    }
});

// ============================================================================
// MEDICAL SCRIBE — Voice Transcription (Phase 1D)
// ============================================================================

/**
 * POST /api/visits/:id/transcribe
 * Accepts audio file (webm/mp3/wav), transcribes via Whisper API,
 * saves transcript to visit.rawTranscript.
 * Body: multipart/form-data with 'audio' field
 */
const multer = require('multer');
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 25 * 1024 * 1024 }, // 25MB max (Whisper limit)
    fileFilter: (req, file, cb) => {
        const allowed = ['audio/webm', 'audio/mpeg', 'audio/wav', 'audio/mp4', 'audio/ogg', 'audio/x-m4a'];
        if (allowed.includes(file.mimetype) || file.mimetype.startsWith('audio/')) {
            cb(null, true);
        } else {
            cb(new Error('Only audio files are allowed'), false);
        }
    }
});

router.post('/:id/transcribe', upload.single('audio'), aiUsageCheck('scribe'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        if (!req.file) {
            return res.status(400).json({ error: 'No audio file provided' });
        }

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        const ai = require('../services/aiGateway');

        const result = await ai.transcribe({
            audio: req.file.buffer,
            language: req.body.language || 'en',
            metadata: { agent: 'scribe', visitId: id, userId },
        });

        // Save transcript to visit
        const existing = visit.rawTranscript || '';
        const separator = existing ? '\n\n--- New recording ---\n\n' : '';
        const updatedTranscript = existing + separator + result.text;

        await prisma.visit.update({
            where: { id },
            data: { rawTranscript: updatedTranscript }
        });

        return res.json({
            transcript: result.text,
            duration: result.duration,
            language: result.language,
            provider: result.provider,
            fullTranscript: updatedTranscript,
        });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Transcribe error');
        return res.status(500).json({ error: error.message || 'Failed to transcribe audio' });
    }
});

// ============================================================================
// ICD-10 AUTO-CODER — Phase 3
// ============================================================================

/**
 * POST /api/visits/:id/suggest-codes
 * Reads SOAP Assessment + Plan + Chief Complaint → suggests ICD-10 codes.
 * Physician only (must own the visit).
 *
 * Returns: { suggestedCodes: [{ code, description, confidence }], aiProvider }
 */
router.post('/:id/suggest-codes', aiUsageCheck('icd10'), async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        // Need at least some SOAP content
        const soapContent = [
            visit.assessment,
            visit.plan,
            visit.subjective,
            visit.objective,
        ].filter(Boolean).join('\n');

        if (!soapContent && !visit.chiefComplaint) {
            return res.status(400).json({ error: 'No SOAP notes or chief complaint to analyze. Generate SOAP first.' });
        }

        // Build existing codes context to avoid re-suggesting
        const existingCodes = Array.isArray(visit.diagnosisCodes)
            ? visit.diagnosisCodes.map(c => c.code)
            : [];

        const ai = require('../services/aiGateway');

        const result = await ai.chat({
            system: `You are a medical coding assistant specializing in ICD-10-CM codes. Analyze the clinical documentation and suggest the most appropriate diagnosis codes.

For each diagnosis, provide a JSON object with:
- code: ICD-10-CM code (e.g., "E11.9", "I10", "J06.9")
- description: Official ICD-10 code description
- confidence: Number between 0.0 and 1.0 indicating certainty

Rules:
- Suggest 2-6 codes, ordered by confidence (highest first)
- Use the most specific code available (e.g., E11.65 over E11.9 when documented)
- Base codes ONLY on documented findings — do not infer undocumented diagnoses
- Include the primary diagnosis first
- Consider chronic conditions mentioned in the assessment
- If symptoms are documented without a definitive diagnosis, use symptom codes (R-codes)
${existingCodes.length > 0 ? `- The following codes are already assigned — do NOT re-suggest them: ${existingCodes.join(', ')}` : ''}

Respond ONLY with a JSON array of code objects. No markdown, no explanation.`,

            user: `Chief Complaint: ${visit.chiefComplaint || 'Not specified'}\n\nSOAP Assessment:\n${visit.assessment || '(Not documented)'}\n\nSOAP Plan:\n${visit.plan || '(Not documented)'}\n\nSubjective:\n${visit.subjective || '(Not documented)'}`,

            temperature: 0.1,
            maxTokens: 1000,
            useCache: true,
            metadata: { agent: 'icd_coder', visitId: id, userId },
        });

        // Parse AI response
        let suggestedCodes = [];
        try {
            const cleaned = result.text
                .replace(/```json\n?/g, '')
                .replace(/```\n?/g, '')
                .trim();
            suggestedCodes = JSON.parse(cleaned);

            // Validate and sanitize
            if (!Array.isArray(suggestedCodes)) suggestedCodes = [];
            suggestedCodes = suggestedCodes
                .filter(c => c && c.code && c.description)
                .map(c => ({
                    code: String(c.code).toUpperCase().substring(0, 10),
                    description: String(c.description).substring(0, 200),
                    confidence: typeof c.confidence === 'number'
                        ? Math.max(0, Math.min(1, c.confidence))
                        : 0.5,
                }))
                // Filter out already-assigned codes
                .filter(c => !existingCodes.includes(c.code))
                .slice(0, 8);
        } catch {
            logger.error('[Visits] Failed to parse ICD-10 suggestion response');
            suggestedCodes = [];
        }

        return res.json({
            suggestedCodes,
            aiProvider: result.provider,
            aiModel: result.model,
        });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Suggest codes error');
        return res.status(500).json({ error: 'Failed to suggest diagnosis codes' });
    }
});

// ============================================================================
// INVESTIGATION CRUD — Scoped to Visit
// ============================================================================

/**
 * POST /api/visits/:id/investigations
 * Create an investigation request attached to this visit.
 */
router.post('/:id/investigations', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { type, name, instructions, subprofileId } = req.body;

        if (!type || !name) {
            return res.status(400).json({ error: 'type and name are required' });
        }

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        const investigation = await prisma.investigation.create({
            data: {
                visitId: id,
                subprofileId: subprofileId || visit.subprofileId || null,
                type,
                name,
                instructions: instructions || null
            }
        });

        return res.status(201).json(investigation);
    } catch (error) {
        logger.error({ err: error }, '[Visits] Create investigation error');
        return res.status(500).json({ error: 'Failed to create investigation' });
    }
});

/**
 * PUT /api/visits/:id/investigations/:invId
 * Update investigation status or result notes.
 */
router.put('/:id/investigations/:invId', async (req, res) => {
    try {
        const { id, invId } = req.params;
        const userId = req.user.id;
        const { status, resultNotes } = req.body;

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        const updateData = {};
        if (status) updateData.status = status;
        if (resultNotes !== undefined) updateData.resultNotes = resultNotes;
        if (status === 'COMPLETED') updateData.completedAt = new Date();

        // Verify investigation belongs to this visit (prevents cross-visit IDOR)
        const existingInvestigation = await prisma.investigation.findFirst({
            where: { id: invId, visitId: id }
        });
        if (!existingInvestigation) {
            return res.status(404).json({ error: 'Investigation not found for this visit' });
        }

        const updated = await prisma.investigation.update({
            where: { id: invId },
            data: updateData
        });

        return res.json(updated);
    } catch (error) {
        logger.error({ err: error }, '[Visits] Update investigation error');
        return res.status(500).json({ error: 'Failed to update investigation' });
    }
});

/**
 * DELETE /api/visits/:id/investigations/:invId
 * Remove an investigation from this visit.
 */
router.delete('/:id/investigations/:invId', async (req, res) => {
    try {
        const { id, invId } = req.params;
        const userId = req.user.id;

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        await prisma.investigation.deleteMany({
            where: { id: invId, visitId: id }
        });

        return res.json({ success: true });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Delete investigation error');
        return res.status(500).json({ error: 'Failed to delete investigation' });
    }
});

// ============================================================================
// FOLLOW-UPS DUE (Physician Dashboard)
// ============================================================================

/**
 * GET /api/visits/follow-ups-due
 * Returns visits with follow-up dates that are today, overdue, or in next 7 days.
 * Also auto-sends FOLLOW_UP_REMINDER notifications for overdue patients.
 */
router.get('/follow-ups-due', cacheMiddleware(30), async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        const now = new Date();
        const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const weekAhead = new Date(today);
        weekAhead.setDate(weekAhead.getDate() + 7);

        // Find completed visits with follow-up dates <= 7 days from now
        const visits = await prisma.visit.findMany({
            where: {
                physicianId: physician.id,
                status: 'COMPLETED',
                followUpDate: { lte: weekAhead },
            },
            include: {
                subprofile: { select: { name: true } },
                clinicPatient: { select: { name: true } },
            },
            orderBy: { followUpDate: 'asc' },
            take: 20,
        });

        // Enrich with patient names
        const enriched = await Promise.all(visits.map(async (v) => {
            let patientName = 'Patient';
            if (v.clinicPatient?.name) {
                patientName = v.clinicPatient.name;
            } else {
                const patient = await prisma.user.findUnique({
                    where: { id: v.patientUserId },
                    select: { displayName: true },
                });
                patientName = patient?.displayName || 'Patient';
            }
            const isOverdue = v.followUpDate && new Date(v.followUpDate) < today;
            const isToday = v.followUpDate && new Date(v.followUpDate).toDateString() === today.toDateString();

            return {
                id: v.id,
                patientName,
                patientUserId: v.patientUserId,
                subprofileName: v.subprofile?.name,
                chiefComplaint: v.chiefComplaint,
                followUpDate: v.followUpDate,
                followUpNotes: v.followUpNotes,
                visitDate: v.visitDate,
                isOverdue,
                isToday,
                urgency: isOverdue ? 'OVERDUE' : isToday ? 'TODAY' : 'UPCOMING',
            };
        }));

        // Auto-send FOLLOW_UP_REMINDER for overdue patients (once per day per visit)
        const { createNotification } = require('../services/notificationService');
        const overdueVisits = enriched.filter(v => v.isOverdue);
        for (const visit of overdueVisits) {
            // Check if reminder already sent today
            const existing = await prisma.notification.findFirst({
                where: {
                    userId: visit.patientUserId,
                    type: 'FOLLOW_UP_REMINDER',
                    data: { path: ['visitId'], equals: visit.id },
                    createdAt: { gte: today },
                },
            });
            if (!existing) {
                await createNotification({
                    userId: visit.patientUserId,
                    type: 'FOLLOW_UP_REMINDER',
                    title: 'Follow-Up Reminder',
                    message: `Your follow-up appointment for "${visit.chiefComplaint || 'your visit'}" is overdue. Please contact your doctor to schedule.`,
                    data: { visitId: visit.id },
                    sendEmail: false,
                    sendPush: false,
                });
            }
        }

        return res.json(enriched);
    } catch (error) {
        logger.error({ err: error }, '[Visits] Follow-ups due error');
        return res.status(500).json({ error: 'Failed to load follow-ups' });
    }
});

// ============================================================================
// DELETE VISIT
// ============================================================================

/**
 * DELETE /api/visits/:id
 * Physician permanently deletes a visit and all related records
 * (prescriptions, investigations cascade-delete via Prisma schema).
 */
router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.status(403).json({ error: 'Physician access required' });

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });
        if (visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        // Soft delete — archive instead of destroying
        // Patient retains access to their visit record
        await prisma.visit.update({
            where: { id },
            data: { status: 'ARCHIVED' }
        });

        return res.json({ message: 'Visit archived successfully' });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Archive error');
        return res.status(500).json({ error: 'Failed to archive visit' });
    }
});

// ============================================================================
// PATCH /:id/patient-note — Patient adds their own note to a visit
// ============================================================================

/**
 * Allows the patient to save their own notes on a visit.
 * These notes persist even if the physician archives the visit.
 * Uses the existing patientFeedback field on the Visit model.
 */
router.patch('/:id/patient-note', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { note } = req.body;

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });
        if (visit.patientUserId !== userId) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        const updated = await prisma.visit.update({
            where: { id },
            data: {
                patientFeedback: note || null,
                patientFeedbackAt: note ? new Date() : null,
            },
            select: {
                id: true,
                patientFeedback: true,
                patientFeedbackAt: true,
            }
        });

        return res.json(updated);
    } catch (error) {
        logger.error({ err: error }, '[Visits] Patient note error');
        return res.status(500).json({ error: 'Failed to save note' });
    }
});

// ============================================================================
// DELETE /:id/patient-dismiss — Patient hides a visit from their inbox
// ============================================================================

/**
 * Patient soft-delete. Sets patientDismissedAt timestamp.
 * The visit remains in the DB for physician records.
 */
router.delete('/:id/patient-dismiss', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const visit = await prisma.visit.findUnique({ where: { id } });
        if (!visit) return res.status(404).json({ error: 'Visit not found' });
        if (visit.patientUserId !== userId) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        await prisma.visit.update({
            where: { id },
            data: { patientDismissedAt: new Date() }
        });

        return res.json({ message: 'Visit removed from your inbox' });
    } catch (error) {
        logger.error({ err: error }, '[Visits] Patient dismiss error');
        return res.status(500).json({ error: 'Failed to remove visit' });
    }
});

module.exports = router;
