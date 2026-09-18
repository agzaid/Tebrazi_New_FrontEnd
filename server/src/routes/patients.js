/**
 * Patient Profile & Family Routes
 *
 * Endpoints for managing patient profiles, family subprofiles,
 * and health data (allergies, conditions, medications).
 * Access: Patient users manage their own data.
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const prisma = require('../lib/prisma');
const logger = require('../lib/logger');
const { parseFrequency, getDefaultDoseTimes } = require('../utils/medicationScheduleUtils');



router.use(authCheck);

// ============================================================================
// PATIENT PROFILE
// ============================================================================

/**
 * GET /api/patients/profile
 * Returns the patient profile for the current user (auto-creates if missing).
 */
router.get('/profile', async (req, res) => {
    try {
        let profile = await prisma.patientProfile.findUnique({
            where: { userId: req.user.id },
            include: {
                user: { select: { displayName: true, email: true, phone: true } },
                allergies: true,
                conditions: { where: { isActive: true } },
                medications: { where: { isActive: true } },
                subprofiles: { where: { isActive: true }, orderBy: { createdAt: 'asc' } }
            }
        });

        if (!profile) {
            // Auto-create empty profile
            profile = await prisma.patientProfile.create({
                data: { userId: req.user.id },
                include: {
                    user: { select: { displayName: true, email: true, phone: true } },
                    allergies: true,
                    conditions: true,
                    medications: true,
                    subprofiles: true
                }
            });
        }

        return res.json(profile);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Get profile error');
        return res.status(500).json({ error: 'Failed to get patient profile' });
    }
});

/**
 * PUT /api/patients/profile
 * Updates patient profile fields.
 */
router.put('/profile', async (req, res) => {
    try {
        const { dateOfBirth, gender, nationality, bloodType, emergencyContact, emergencyPhone } = req.body;

        const updateData = {};
        if (dateOfBirth !== undefined) updateData.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
        if (gender !== undefined) updateData.gender = gender;
        if (nationality !== undefined) updateData.nationality = nationality;
        if (bloodType !== undefined) updateData.bloodType = bloodType;
        if (emergencyContact !== undefined) updateData.emergencyContact = emergencyContact;
        if (emergencyPhone !== undefined) updateData.emergencyPhone = emergencyPhone;

        const profile = await prisma.patientProfile.upsert({
            where: { userId: req.user.id },
            update: updateData,
            create: { userId: req.user.id, ...updateData },
            include: {
                user: { select: { displayName: true, email: true, phone: true } },
                allergies: true,
                conditions: { where: { isActive: true } },
                medications: { where: { isActive: true } },
                subprofiles: { where: { isActive: true } }
            }
        });

        return res.json(profile);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Update profile error');
        return res.status(500).json({ error: 'Failed to update patient profile' });
    }
});

// ============================================================================
// FAMILY SUBPROFILES
// ============================================================================

/**
 * GET /api/patients/family
 * Lists all family subprofiles for the current patient.
 */
router.get('/family', async (req, res) => {
    try {
        const profile = await prisma.patientProfile.findUnique({
            where: { userId: req.user.id }
        });

        if (!profile) {
            return res.json([]);
        }

        const subprofiles = await prisma.familySubprofile.findMany({
            where: { patientProfileId: profile.id, isActive: true },
            include: {
                allergies: true,
                conditions: { where: { isActive: true } },
                medications: { where: { isActive: true } },
                _count: { select: { visits: true, connections: true } }
            },
            orderBy: { createdAt: 'asc' }
        });

        return res.json(subprofiles);
    } catch (error) {
        logger.error({ err: error }, '[Patients] List family error');
        return res.status(500).json({ error: 'Failed to list family members' });
    }
});

/**
 * GET /api/patients/:userId/family-members
 * Physician-accessible: fetch a patient's family subprofiles by their userId.
 */
router.get('/:userId/family-members', async (req, res) => {
    try {
        const requestingUserId = req.user.id;
        const targetPatientUserId = req.params.userId;

        const profile = await prisma.patientProfile.findUnique({
            where: { userId: targetPatientUserId }
        });

        if (!profile) return res.json([]);

        // Get all non-SELF subprofiles
        const allSubprofiles = await prisma.familySubprofile.findMany({
            where: { patientProfileId: profile.id, isActive: true, relation: { not: 'SELF' } },
            select: { id: true, name: true, relation: true, dateOfBirth: true, gender: true },
            orderBy: { createdAt: 'asc' }
        });

        // If the requesting user is the patient themselves, show all
        if (requestingUserId === targetPatientUserId) {
            return res.json(allSubprofiles);
        }

        // For physicians: if connected to the parent account, show all family members
        const hasConnection = await prisma.doctorPatientConnection.findFirst({
            where: {
                physicianUserId: requestingUserId,
                patientUserId: targetPatientUserId,
                status: 'ACCEPTED'
            }
        });

        if (hasConnection) {
            return res.json(allSubprofiles);
        }

        // No connection: return empty (physician has no access)
        return res.json([]);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Fetch family members error');
        return res.status(500).json({ error: 'Failed to load family members' });
    }
});

/**
 * POST /api/patients/family
 * Creates a new family subprofile.
 */
router.post('/family', async (req, res) => {
    try {
        const { name, dateOfBirth, gender, relation, bloodType } = req.body;

        if (!name || !relation) {
            return res.status(400).json({ error: 'Name and relation are required' });
        }

        // Ensure patient profile exists
        let profile = await prisma.patientProfile.findUnique({
            where: { userId: req.user.id }
        });
        if (!profile) {
            profile = await prisma.patientProfile.create({
                data: { userId: req.user.id }
            });
        }

        const validRelations = ['SELF', 'SPOUSE', 'CHILD', 'PARENT', 'SIBLING', 'OTHER'];
        if (!validRelations.includes(relation)) {
            return res.status(400).json({ error: `Invalid relation. Must be one of: ${validRelations.join(', ')}` });
        }

        const subprofile = await prisma.familySubprofile.create({
            data: {
                patientProfileId: profile.id,
                name,
                dateOfBirth: dateOfBirth ? new Date(dateOfBirth) : null,
                gender: gender ? gender.toUpperCase() : null,
                relation,
                bloodType: bloodType || null
            },
            include: {
                allergies: true,
                conditions: true,
                medications: true
            }
        });

        return res.status(201).json(subprofile);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Create family member error');
        return res.status(500).json({ error: 'Failed to create family member', detail: error.message });
    }
});

/**
 * PUT /api/patients/family/:id
 * Updates a family subprofile.
 */
router.put('/family/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, dateOfBirth, gender, relation, bloodType, isActive } = req.body;

        // Verify ownership
        const sub = await prisma.familySubprofile.findUnique({
            where: { id },
            include: { patientProfile: true }
        });

        if (!sub || sub.patientProfile.userId !== req.user.id) {
            return res.status(404).json({ error: 'Family member not found' });
        }

        const updateData = {};
        if (name !== undefined) updateData.name = name;
        if (dateOfBirth !== undefined) updateData.dateOfBirth = dateOfBirth ? new Date(dateOfBirth) : null;
        if (gender !== undefined) updateData.gender = gender;
        if (relation !== undefined) updateData.relation = relation;
        if (bloodType !== undefined) updateData.bloodType = bloodType;
        if (isActive !== undefined) updateData.isActive = isActive;

        const updated = await prisma.familySubprofile.update({
            where: { id },
            data: updateData,
            include: {
                allergies: true,
                conditions: { where: { isActive: true } },
                medications: { where: { isActive: true } }
            }
        });

        return res.json(updated);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Update family member error');
        return res.status(500).json({ error: 'Failed to update family member' });
    }
});

/**
 * DELETE /api/patients/family/:id
 * Soft-deletes a family subprofile (sets isActive = false).
 */
router.delete('/family/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const sub = await prisma.familySubprofile.findUnique({
            where: { id },
            include: { patientProfile: true }
        });

        if (!sub || sub.patientProfile.userId !== req.user.id) {
            return res.status(404).json({ error: 'Family member not found' });
        }

        await prisma.familySubprofile.update({
            where: { id },
            data: { isActive: false }
        });

        return res.json({ message: `${sub.name} removed from family` });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Delete family member error');
        return res.status(500).json({ error: 'Failed to remove family member' });
    }
});

// ============================================================================
// HEALTH DATA — Allergies, Conditions, Medications
// Endpoints support both patient profile and family subprofile ownership.
// Query: ?subprofileId=xxx to target a family member instead.
// ============================================================================

/**
 * POST /api/patients/allergies
 */
router.post('/allergies', async (req, res) => {
    try {
        const { allergen, severity, reaction, subprofileId } = req.body;
        if (!allergen) return res.status(400).json({ error: 'Allergen name is required' });

        const profile = await prisma.patientProfile.findUnique({ where: { userId: req.user.id } });
        if (!profile) return res.status(400).json({ error: 'Patient profile not found' });

        const allergy = await prisma.allergy.create({
            data: {
                patientProfileId: subprofileId ? null : profile.id,
                subprofileId: subprofileId || null,
                allergen,
                severity: severity || null,
                reaction: reaction || null
            }
        });

        return res.status(201).json(allergy);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Create allergy error');
        return res.status(500).json({ error: 'Failed to add allergy' });
    }
});

/**
 * DELETE /api/patients/allergies/:id
 */
router.delete('/allergies/:id', async (req, res) => {
    try {
        // Verify ownership before deleting
        const allergy = await prisma.allergy.findFirst({
            where: { id: req.params.id },
            include: {
                patientProfile: true,
                subprofile: { include: { patientProfile: true } }
            }
        });
        const ownerUserId = allergy?.patientProfile?.userId
            || allergy?.subprofile?.patientProfile?.userId;
        if (!allergy || ownerUserId !== req.user.id) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.allergy.delete({ where: { id: req.params.id } });
        return res.json({ message: 'Allergy removed' });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Delete allergy error');
        return res.status(500).json({ error: 'Failed to remove allergy' });
    }
});

/**
 * POST /api/patients/conditions
 */
router.post('/conditions', async (req, res) => {
    try {
        const { condition, diagnosedDate, notes, subprofileId } = req.body;
        if (!condition) return res.status(400).json({ error: 'Condition name is required' });

        const profile = await prisma.patientProfile.findUnique({ where: { userId: req.user.id } });
        if (!profile) return res.status(400).json({ error: 'Patient profile not found' });

        const item = await prisma.chronicCondition.create({
            data: {
                patientProfileId: subprofileId ? null : profile.id,
                subprofileId: subprofileId || null,
                condition,
                diagnosedDate: diagnosedDate ? new Date(diagnosedDate) : null,
                notes: notes || null
            }
        });

        return res.status(201).json(item);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Create condition error');
        return res.status(500).json({ error: 'Failed to add condition' });
    }
});

/**
 * DELETE /api/patients/conditions/:id
 */
router.delete('/conditions/:id', async (req, res) => {
    try {
        // Verify ownership before soft-deleting
        const condition = await prisma.chronicCondition.findFirst({
            where: { id: req.params.id },
            include: {
                patientProfile: true,
                subprofile: { include: { patientProfile: true } }
            }
        });
        const ownerUserId = condition?.patientProfile?.userId
            || condition?.subprofile?.patientProfile?.userId;
        if (!condition || ownerUserId !== req.user.id) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.chronicCondition.update({
            where: { id: req.params.id },
            data: { isActive: false }
        });
        return res.json({ message: 'Condition removed' });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Delete condition error');
        return res.status(500).json({ error: 'Failed to remove condition' });
    }
});

/**
 * POST /api/patients/medications
 */
router.post('/medications', async (req, res) => {
    try {
        const { drugName, dosage, frequency, prescribedBy, startDate, endDate, subprofileId } = req.body;
        if (!drugName) return res.status(400).json({ error: 'Drug name is required' });

        const profile = await prisma.patientProfile.findUnique({ where: { userId: req.user.id } });
        if (!profile) return res.status(400).json({ error: 'Patient profile not found' });

        const item = await prisma.currentMedication.create({
            data: {
                patientProfileId: subprofileId ? null : profile.id,
                subprofileId: subprofileId || null,
                drugName,
                dosage: dosage || null,
                frequency: frequency || null,
                prescribedBy: prescribedBy || null,
                startDate: startDate ? new Date(startDate) : null,
                endDate: endDate ? new Date(endDate) : null
            }
        });

        // Auto-create medication reminders if frequency is provided
        if (frequency) {
            try {
                const { dosesPerDay, intervalHours } = parseFrequency(frequency);
                const doseTimes = getDefaultDoseTimes(dosesPerDay);

                // Remove existing active reminders for this drug
                await prisma.reminder.deleteMany({
                    where: { userId: req.user.id, type: 'MEDICATION', title: { contains: drugName }, status: 'ACTIVE' }
                });

                // Create one reminder per dose
                for (let i = 0; i < doseTimes.length; i++) {
                    const [h, m] = doseTimes[i].split(':').map(Number);
                    const doseTime = new Date();
                    doseTime.setHours(h, m, 0, 0);
                    if (doseTime < new Date()) doseTime.setDate(doseTime.getDate() + 1);

                    const doseLabel = dosesPerDay === 1 ? '' : ` (Dose ${i + 1}/${dosesPerDay})`;
                    const timeStr = doseTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });

                    await prisma.reminder.create({
                        data: {
                            userId: req.user.id,
                            createdById: req.user.id,
                            title: `💊 ${drugName}${doseLabel}`,
                            description: `${dosage ? dosage + ' — ' : ''}Take at ${timeStr}`,
                            type: 'MEDICATION',
                            remindAt: doseTime,
                            recurrence: 'DAILY',
                            notes: JSON.stringify({ drugName, dosage, frequency, doseNumber: i + 1, totalDoses: dosesPerDay, intervalHours, medicationId: item.id })
                        }
                    });
                }
                logger.info(`[Patients] Auto-created ${doseTimes.length} medication reminders for ${drugName}`);
            } catch (e) {
                logger.error({ err: e }, '[Patients] Auto-reminder creation failed (non-blocking)');
            }
        }

        return res.status(201).json(item);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Create medication error');
        return res.status(500).json({ error: 'Failed to add medication' });
    }
});

/**
 * DELETE /api/patients/medications/:id
 */
router.delete('/medications/:id', async (req, res) => {
    try {
        // Verify ownership before soft-deleting
        const medication = await prisma.currentMedication.findFirst({
            where: { id: req.params.id },
            include: {
                patientProfile: true,
                subprofile: { include: { patientProfile: true } }
            }
        });
        const ownerUserId = medication?.patientProfile?.userId
            || medication?.subprofile?.patientProfile?.userId;
        if (!medication || ownerUserId !== req.user.id) {
            return res.status(403).json({ error: 'Forbidden' });
        }

        await prisma.currentMedication.update({
            where: { id: req.params.id },
            data: { isActive: false }
        });
        return res.json({ message: 'Medication removed' });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Delete medication error');
        return res.status(500).json({ error: 'Failed to remove medication' });
    }
});

// ============================================================================
// M3.2: RECONCILED MEDICATIONS — Unified view of self-reported + prescribed
// ============================================================================

/**
 * GET /api/patients/medications/reconciled
 * Returns all active medications from both sources:
 *   1. Self-reported (CurrentMedication model — patient-managed)
 *   2. Prescribed (from Prescription.medications JSON — physician-managed)
 * Each item is tagged with source, physician info, and deduplication key.
 */
router.get('/medications/reconciled', async (req, res) => {
    try {
        const userId = req.user.id;

        const profile = await prisma.patientProfile.findUnique({
            where: { userId },
            select: { id: true, subprofiles: { select: { id: true } } }
        });
        if (!profile) return res.status(400).json({ error: 'Patient profile not found' });

        const subprofileIds = profile.subprofiles.map(s => s.id);

        // 1. Self-reported medications
        const selfReported = await prisma.currentMedication.findMany({
            where: {
                isActive: true,
                OR: [
                    { patientProfileId: profile.id },
                    { subprofileId: { in: subprofileIds } }
                ]
            },
            include: { subprofile: { select: { name: true } } },
            orderBy: { createdAt: 'desc' }
        });

        // 2. Prescribed medications (from completed visits with sent/confirmed prescriptions)
        const prescriptions = await prisma.prescription.findMany({
            where: {
                visit: { patientUserId: userId },
                status: { in: ['CONFIRMED', 'SENT', 'DISPENSED'] }
            },
            include: {
                physician: {
                    select: { user: { select: { displayName: true } } }
                },
                visit: {
                    select: { visitDate: true, chiefComplaint: true }
                },
                subprofile: { select: { name: true } }
            },
            orderBy: { createdAt: 'desc' }
        });

        // Build unified list
        const reconciled = [];

        // Add self-reported
        selfReported.forEach(m => {
            reconciled.push({
                id: m.id,
                drugName: m.drugName,
                dosage: m.dosage,
                frequency: m.frequency,
                source: 'SELF_REPORTED',
                prescribedBy: m.prescribedBy || null,
                startDate: m.startDate,
                endDate: m.endDate,
                isActive: m.isActive,
                forMember: m.subprofile?.name || 'Self',
                addedAt: m.createdAt,
                canDelete: true // patient can manage self-reported
            });
        });

        // Add prescribed (flatten medications JSON array)
        prescriptions.forEach(rx => {
            const meds = Array.isArray(rx.medications) ? rx.medications : [];
            const doctorName = rx.physician?.user?.displayName || 'Doctor';
            meds.forEach(m => {
                reconciled.push({
                    id: `rx-${rx.id}-${m.drugName}`,
                    drugName: m.drugName || m.name || 'Unknown',
                    dosage: m.dosage || null,
                    frequency: m.frequency || null,
                    duration: m.duration || null,
                    instructions: m.instructions || null,
                    source: 'PRESCRIBED',
                    prescribedBy: doctorName,
                    visitDate: rx.visit?.visitDate,
                    visitComplaint: rx.visit?.chiefComplaint,
                    prescriptionId: rx.id,
                    forMember: rx.subprofile?.name || 'Self',
                    addedAt: rx.createdAt,
                    canDelete: false // physician-prescribed, patient cannot delete
                });
            });
        });

        // Sort by addedAt descending
        reconciled.sort((a, b) => new Date(b.addedAt) - new Date(a.addedAt));

        // Deduplicate: if same drugName exists as both PRESCRIBED and SELF_REPORTED, flag it
        const drugNameMap = {};
        reconciled.forEach(m => {
            const key = m.drugName.toLowerCase().trim();
            if (!drugNameMap[key]) drugNameMap[key] = [];
            drugNameMap[key].push(m.source);
        });

        reconciled.forEach(m => {
            const key = m.drugName.toLowerCase().trim();
            const sources = drugNameMap[key];
            m.isDuplicate = sources.includes('SELF_REPORTED') && sources.includes('PRESCRIBED');
        });

        return res.json({
            medications: reconciled,
            summary: {
                total: reconciled.length,
                selfReported: reconciled.filter(m => m.source === 'SELF_REPORTED').length,
                prescribed: reconciled.filter(m => m.source === 'PRESCRIBED').length,
                duplicates: reconciled.filter(m => m.isDuplicate).length
            }
        });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Reconciled medications error');
        return res.status(500).json({ error: 'Failed to load reconciled medications' });
    }
});

// ============================================================================
// PATIENT DASHBOARD — Aggregated Data
// ============================================================================

/**
 * GET /api/patients/dashboard
 * Returns all data needed for the patient home dashboard in a single call.
 */
router.get('/dashboard', async (req, res) => {
    try {
        const userId = req.user.id;

        // 1. Patient profile with counts
        const profile = await prisma.patientProfile.findUnique({
            where: { userId },
            include: {
                user: { select: { displayName: true, email: true, phone: true } },
                allergies: true,
                conditions: { where: { isActive: true } },
                medications: { where: { isActive: true } },
                subprofiles: {
                    where: { isActive: true },
                    include: {
                        allergies: true,
                        conditions: { where: { isActive: true } },
                        medications: { where: { isActive: true } },
                        _count: { select: { visits: true } }
                    }
                }
            }
        });

        if (!profile) {
            return res.json({
                profile: null,
                doctors: [],
                medications: [],
                upcomingAppointments: [],
                recentVisits: [],
                familyMembers: [],
                reminders: [],
                stats: { totalDoctors: 0, totalVisits: 0, activeMedications: 0, familyMembers: 0 }
            });
        }

        // 2. Connected doctors
        const connections = await prisma.doctorPatientConnection.findMany({
            where: { patientUserId: userId, status: 'ACCEPTED' },
            include: {
                physicianUser: {
                    select: {
                        id: true,
                        displayName: true,
                        physicianProfile: {
                            select: { specialty: true, verified: true }
                        }
                    }
                },
                subprofile: { select: { name: true, relation: true } }
            },
            orderBy: { connectedAt: 'desc' }
        });

        const doctors = connections.map(c => ({
            id: c.physicianUser.id,
            name: c.physicianUser.displayName,
            specialty: c.physicianUser.physicianProfile?.specialty || 'General',
            verified: c.physicianUser.physicianProfile?.verified || false,
            connectedAt: c.connectedAt,
            forMember: c.subprofile ? c.subprofile.name : 'Self'
        }));

        // 3. All active medications (across all subprofiles)
        const allSubprofileIds = profile.subprofiles.map(s => s.id);
        const selfMedications = await prisma.currentMedication.findMany({
            where: {
                isActive: true,
                OR: [
                    { patientProfileId: profile.id },
                    { subprofileId: { in: allSubprofileIds } }
                ]
            },
            orderBy: { createdAt: 'desc' },
            take: 10
        });

        // M3.2: Also fetch prescribed medications for unified dashboard view
        const rxMeds = await prisma.prescription.findMany({
            where: {
                visit: { patientUserId: userId },
                status: { in: ['CONFIRMED', 'SENT', 'DISPENSED'] }
            },
            include: {
                physician: { select: { user: { select: { displayName: true } } } }
            },
            orderBy: { createdAt: 'desc' },
            take: 10
        });

        // Build unified medications list for dashboard
        const medications = [
            ...selfMedications.map(m => ({
                ...m, source: 'SELF_REPORTED'
            })),
            ...rxMeds.flatMap(rx => {
                const meds = Array.isArray(rx.medications) ? rx.medications : [];
                return meds.map(m => ({
                    id: `rx-${rx.id}-${m.drugName}`,
                    drugName: m.drugName || 'Unknown',
                    dosage: m.dosage || null,
                    frequency: m.frequency || null,
                    source: 'PRESCRIBED',
                    prescribedBy: rx.physician?.user?.displayName || 'Doctor'
                }));
            })
        ];


        // 4. Upcoming appointments.
        //
        // This query used to be dead code: it filtered on `date` and ordered by `date` (the
        // column is `appointmentDate`) and matched status 'SCHEDULED' (not a member of
        // AppointmentStatus — the pending state is 'PENDING'). Every one of those raises a
        // PrismaClientValidationError, and the trailing .catch(() => []) swallowed it, so
        // `upcomingAppointments` was ALWAYS [] and the dashboard widget never rendered.
        // The clinic name and start time are selected because PatientDashboardPage.jsx reads
        // them. The .catch stays: it is now genuine graceful degradation for a transient
        // failure rather than a permanent mask.
        const appointments = await prisma.appointment.findMany({
            where: {
                patientUserId: userId,
                appointmentDate: { gte: new Date() },
                status: { in: ['PENDING', 'CONFIRMED'] }
            },
            include: {
                physician: {
                    select: {
                        user: { select: { displayName: true } }
                    }
                },
                clinic: { select: { name: true } }
            },
            orderBy: { appointmentDate: 'asc' },
            take: 5
        }).catch(() => []);

        // 5. Recent visits (last 5) — patients only see COMPLETED/ARCHIVED, exclude dismissed
        const recentVisits = await prisma.visit.findMany({
            where: {
                patientUserId: userId,
                status: { in: ['COMPLETED', 'ARCHIVED'] },
                patientDismissedAt: null
            },
            include: {
                physician: {
                    select: {
                        user: { select: { displayName: true } }
                    }
                },
                subprofile: { select: { name: true } }
            },
            orderBy: { visitDate: 'desc' },
            take: 5
        });

        // 6. Active reminders (graceful if model not populated)
        const reminders = await prisma.reminder.findMany({
            where: {
                userId,
                isActive: true,
                OR: [
                    { dueDate: null },
                    { dueDate: { gte: new Date() } }
                ]
            },
            orderBy: { dueDate: 'asc' },
            take: 5
        }).catch(() => []);

        // 7. Family members summary
        const familyMembers = profile.subprofiles
            .filter(s => s.relation !== 'SELF')
            .map(s => ({
                id: s.id,
                name: s.name,
                relation: s.relation,
                gender: s.gender,
                allergiesCount: s.allergies.length,
                conditionsCount: s.conditions.length,
                medicationsCount: s.medications.length,
                visitsCount: s._count.visits
            }));

        // 8. Stats
        const totalVisits = await prisma.visit.count({
            where: { patientUserId: userId }
        });

        const stats = {
            totalDoctors: new Set(connections.map(c => c.physicianUser.id)).size,
            totalVisits,
            activeMedications: medications.length,
            familyMembers: familyMembers.length
        };

        return res.json({
            profile: {
                name: profile.user.displayName,
                email: profile.user.email,
                bloodType: profile.bloodType,
                gender: profile.gender,
                dateOfBirth: profile.dateOfBirth,
                allergiesCount: profile.allergies.length,
                conditionsCount: profile.conditions.length,
                medicationsCount: profile.medications.length
            },
            doctors,
            medications,
            // Keys match what PatientDashboardPage.jsx actually reads: appointmentDate,
            // startTime, clinicName, doctorName and type. The previous mapping emitted `date`
            // and `type` from `a.date` / `a.type`, neither of which is a column — but the
            // query above always failed, so no client ever received an element to notice.
            upcomingAppointments: appointments.map(a => ({
                id: a.id,
                appointmentDate: a.appointmentDate,
                startTime: a.startTime,
                endTime: a.endTime,
                clinicName: a.clinic?.name || null,
                doctorName: a.physician?.user?.displayName || 'Doctor',
                type: a.appointmentType || 'IN_PERSON',
                status: a.status
            })),
            recentVisits: recentVisits.map(v => ({
                id: v.id,
                visitDate: v.visitDate,
                doctorName: v.physician?.user?.displayName || 'Doctor',
                chiefComplaint: v.chiefComplaint,
                diagnosis: v.diagnosis,
                followUpDate: v.followUpDate,
                followUpNotes: v.followUpNotes,
                forMember: v.subprofile?.name || 'Self'
            })),
            familyMembers,
            reminders: reminders.map(r => ({
                id: r.id,
                title: r.title,
                dueDate: r.dueDate,
                type: r.type
            })),
            stats,
            // M2.5: Upcoming follow-ups — visits with a follow-up date
            upcomingFollowUps: recentVisits
                .filter(v => v.followUpDate)
                .map(v => ({
                    visitId: v.id,
                    followUpDate: v.followUpDate,
                    followUpNotes: v.followUpNotes,
                    doctorName: v.physician?.user?.displayName || 'Doctor',
                    chiefComplaint: v.chiefComplaint,
                    isOverdue: new Date(v.followUpDate) < new Date(),
                    forMember: v.subprofile?.name || 'Self'
                }))
                .sort((a, b) => new Date(a.followUpDate) - new Date(b.followUpDate))
        });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Dashboard error');
        return res.status(500).json({ error: 'Failed to load patient dashboard' });
    }
});

// ============================================================================
// PF4: HEALTH SUMMARY GENERATION
// ============================================================================

/**
 * GET /api/patients/health-summary
 * Generates a structured health summary text from the patient's records.
 * Useful for: sharing with new doctors, AI chat context, print-ready summary.
 */
router.get('/health-summary', async (req, res) => {
    try {
        const userId = req.user.id;

        const profile = await prisma.patientProfile.findUnique({
            where: { userId },
            include: {
                user: { select: { displayName: true, email: true } },
                allergies: true,
                conditions: true,
                medications: true,
                subprofiles: {
                    include: { allergies: true, conditions: true, medications: true }
                }
            }
        });

        if (!profile) return res.status(404).json({ error: 'Profile not found' });

        // Recent visits with SOAP
        const visits = await prisma.visit.findMany({
            where: { patientUserId: userId, status: { in: ['COMPLETED', 'IN_PROGRESS'] } },
            include: {
                physician: { select: { specialty: true, user: { select: { displayName: true } } } },
                clinic: { select: { name: true } },
                prescriptions: true
            },
            orderBy: { visitDate: 'desc' },
            take: 5
        });

        // The SELF subprofile holds the patient's own allergies/conditions/meds
        const selfSub = (profile.subprofiles || []).find(s => s.relation === 'SELF');
        const myAllergies = selfSub?.allergies || profile.allergies || [];
        const myConditions = selfSub?.conditions || profile.conditions || [];
        const myMedications = selfSub?.medications || profile.medications || [];
        const familyMembers = (profile.subprofiles || []).filter(s => s.relation !== 'SELF');

        // Build summary text
        const lines = [];
        lines.push(`# Health Summary for ${profile.user.displayName}`);
        lines.push(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`);
        lines.push('');

        // Personal info
        if (profile.dateOfBirth || profile.gender || profile.bloodType) {
            lines.push('## Personal Information');
            if (profile.dateOfBirth) {
                const age = Math.floor((Date.now() - new Date(profile.dateOfBirth)) / 31557600000);
                lines.push(`- Age: ${age} years`);
            }
            if (profile.gender) lines.push(`- Gender: ${profile.gender}`);
            if (profile.bloodType) lines.push(`- Blood Type: ${profile.bloodType}`);
            if (profile.emergencyContact) lines.push(`- Emergency Contact: ${profile.emergencyContact} (${profile.emergencyPhone || 'N/A'})`);
            lines.push('');
        }

        // Allergies
        lines.push('## Allergies');
        if (myAllergies.length > 0) {
            myAllergies.forEach(a => lines.push(`- ${a.allergen}${a.severity ? ` (${a.severity})` : ''}${a.reaction ? ` — Reaction: ${a.reaction}` : ''}`));
        } else {
            lines.push('- No known allergies');
        }
        lines.push('');

        // Conditions
        lines.push('## Chronic Conditions');
        if (myConditions.length > 0) {
            myConditions.forEach(c => lines.push(`- ${c.condition}${c.diagnosedDate ? ` (since ${new Date(c.diagnosedDate).getFullYear()})` : ''}`));
        } else {
            lines.push('- No chronic conditions');
        }
        lines.push('');

        // Medications — combine self-reported + doctor-prescribed + external visits
        const activePrescriptions = await prisma.prescription.findMany({
            where: { visit: { patientUserId: userId }, status: { in: ['SIGNED', 'CONFIRMED', 'SENT', 'DISPENSED'] } },
            include: { physician: { select: { user: { select: { displayName: true } } } } },
            orderBy: { createdAt: 'desc' },
            take: 20
        });
        const prescribedMeds = [];
        for (const rx of activePrescriptions) {
            const meds = Array.isArray(rx.medications) ? rx.medications : [];
            for (const m of meds) {
                if (m.drugName && !m.stoppedAt) {
                    prescribedMeds.push({
                        drugName: m.drugName,
                        dosage: m.dosage || '',
                        frequency: m.frequency || '',
                        prescribedBy: rx.physician?.user?.displayName || 'Unknown'
                    });
                }
            }
        }

        // Also pull medications from external visits (self-logged)
        const allExternalVisits = await prisma.externalVisit.findMany({
            where: { patientUserId: userId },
            orderBy: { visitDate: 'desc' },
            take: 10
        });
        // Helper: strip "Dr" prefix from doctor name to avoid "Dr. Dr X"
        const stripDr = (name) => name ? name.replace(/^Dr\.?\s*/i, '') : 'Unknown';
        const externalMeds = [];
        for (const ev of allExternalVisits) {
            if (Array.isArray(ev.medications)) {
                for (const m of ev.medications) {
                    if (m.drugName) {
                        externalMeds.push({
                            drugName: m.drugName,
                            dosage: m.dosage || '',
                            frequency: m.frequency || '',
                            doctor: ev.doctorName || 'Unknown'
                        });
                    }
                }
            }
        }

        lines.push('## Current Medications');
        const activeSelfMeds = myMedications.filter(m => m.isActive !== false);
        if (activeSelfMeds.length > 0) {
            activeSelfMeds.forEach(m => lines.push(`- ${m.drugName}${m.dosage ? ` ${m.dosage}` : ''}${m.frequency ? ` — ${m.frequency}` : ''}`));
        }
        if (prescribedMeds.length > 0) {
            if (activeSelfMeds.length > 0) lines.push('');
            lines.push('### Prescribed by Doctors');
            prescribedMeds.forEach(m => lines.push(`- ${m.drugName}${m.dosage ? ` ${m.dosage}` : ''}${m.frequency ? ` — ${m.frequency}` : ''} (by Dr. ${m.prescribedBy})`));
        }
        if (externalMeds.length > 0) {
            if (activeSelfMeds.length > 0 || prescribedMeds.length > 0) lines.push('');
            lines.push('### From External Visits (Self-Logged)');
            externalMeds.forEach(m => lines.push(`- ${m.drugName}${m.dosage ? ` ${m.dosage}` : ''}${m.frequency ? ` — ${m.frequency}` : ''} (Dr. ${stripDr(m.doctor)})`));
        }
        if (activeSelfMeds.length === 0 && prescribedMeds.length === 0 && externalMeds.length === 0) {
            lines.push('- No current medications');
        }
        const totalMedCount = activeSelfMeds.length + prescribedMeds.length + externalMeds.length;
        lines.push('');

        // Recent visits (platform)
        if (visits.length > 0) {
            lines.push('## Recent Visits');
            visits.forEach(v => {
                const doc = v.physician?.user?.displayName || 'Unknown';
                const spec = v.physician?.specialty || '';
                const date = new Date(v.visitDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
                lines.push(`### ${date} — Dr. ${doc}${spec ? ` (${spec})` : ''}${v.clinic ? ` at ${v.clinic.name}` : ''}`);
                if (v.chiefComplaint) lines.push(`- Chief Complaint: ${v.chiefComplaint}`);
                if (v.subjective) lines.push(`- Subjective: ${v.subjective}`);
                if (v.assessment) lines.push(`- Assessment: ${v.assessment}`);
                if (v.plan) lines.push(`- Plan: ${v.plan}`);
                if (v.prescriptions?.length > 0) {
                    const rxDrugs = v.prescriptions.flatMap(p => {
                        const meds = Array.isArray(p.medications) ? p.medications : [];
                        return meds.map(m => m.drugName || 'Unknown').filter(Boolean);
                    });
                    if (rxDrugs.length > 0) lines.push(`- Prescriptions: ${rxDrugs.join(', ')}`);
                }
                lines.push('');
            });
        }

        // External visits (self-logged by patient) — reuse allExternalVisits from above
        const externalVisits = allExternalVisits.slice(0, 5);
        if (externalVisits.length > 0) {
            if (visits.length === 0) lines.push('## Recent Visits');
            externalVisits.forEach(v => {
                const date = new Date(v.visitDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
                lines.push(`### ${date} — Dr. ${stripDr(v.doctorName)}${v.specialty ? ` (${v.specialty})` : ''}${v.clinicName ? ` at ${v.clinicName}` : ''}`);
                if (v.chiefComplaint) lines.push(`- Chief Complaint: ${v.chiefComplaint}`);
                if (v.diagnosis) lines.push(`- Diagnosis: ${v.diagnosis}`);
                if (v.notes) lines.push(`- Notes: ${v.notes}`);
                if (v.medications && Array.isArray(v.medications) && v.medications.length > 0) {
                    lines.push(`- Medications: ${v.medications.map(m => m.drugName || 'Unknown').join(', ')}`);
                }
                lines.push('');
            });
        }

        // Family members
        if (familyMembers.length > 0) {
            lines.push('## Family Members');
            familyMembers.forEach(sub => {
                lines.push(`### ${sub.name} (${sub.relation})`);
                if (sub.allergies?.length > 0) lines.push(`- Allergies: ${sub.allergies.map(a => a.allergen).join(', ')}`);
                if (sub.conditions?.length > 0) lines.push(`- Conditions: ${sub.conditions.map(c => c.condition).join(', ')}`);
                if (sub.medications?.length > 0) lines.push(`- Medications: ${sub.medications.map(m => m.drugName).join(', ')}`);
            });
        }

        return res.json({
            summary: lines.join('\n'),
            generatedAt: new Date().toISOString(),
            stats: {
                allergies: myAllergies.length,
                conditions: myConditions.length,
                medications: totalMedCount,
                recentVisits: visits.length + externalVisits.length,
                familyMembers: familyMembers.length
            }
        });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Health summary error');
        return res.status(500).json({ error: 'Failed to generate health summary' });
    }
});
// ============================================================================
// PJ5: HEALTH DATA EXPORT
// ============================================================================

/**
 * GET /api/patients/health-export
 * Returns comprehensive JSON export of all patient health data.
 */
router.get('/health-export', async (req, res) => {
    try {
        const userId = req.user.id;

        // User profile
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, displayName: true, email: true, phone: true, createdAt: true }
        });

        // Patient profile + family subprofiles
        const profile = await prisma.patientProfile.findUnique({
            where: { userId },
            include: {
                subprofiles: {
                    include: {
                        allergies: true,
                        conditions: true,
                        medications: true,
                    }
                }
            }
        });

        // Visits with SOAP notes
        const visits = await prisma.visit.findMany({
            where: { patientUserId: userId },
            include: {
                clinic: { select: { name: true } },
                physician: { select: { specialty: true, user: { select: { displayName: true } } } },
            },
            orderBy: { visitDate: 'desc' },
            take: 100
        });

        // Prescriptions
        const prescriptions = await prisma.prescription.findMany({
            where: { visit: { patientUserId: userId }, status: { in: ['CONFIRMED', 'SENT'] } },
            include: {
                physician: { select: { specialty: true, user: { select: { displayName: true } } } },
                subprofile: { select: { name: true, relation: true } }
            },
            orderBy: { createdAt: 'desc' },
            take: 100
        });

        // Appointments
        const appointments = await prisma.appointment.findMany({
            where: { patientUserId: userId },
            include: {
                clinic: { select: { name: true } },
                physician: { select: { specialty: true, user: { select: { displayName: true } } } },
            },
            orderBy: { appointmentDate: 'desc' },
            take: 100
        });

        return res.json({
            exportedAt: new Date().toISOString(),
            format: 'Tebrazi Health Export v1.0',
            user: {
                name: user.displayName,
                email: user.email,
                phone: user.phone,
                memberSince: user.createdAt
            },
            familyProfiles: (profile?.subprofiles || []).map(sp => ({
                name: sp.name,
                relation: sp.relation,
                dateOfBirth: sp.dateOfBirth,
                gender: sp.gender,
                bloodType: sp.bloodType,
                allergies: sp.allergies.map(a => ({
                    name: a.allergyName,
                    severity: a.severity,
                    reaction: a.reaction
                })),
                conditions: sp.conditions.map(c => ({
                    name: c.conditionName,
                    status: c.status,
                    diagnosedDate: c.diagnosedDate
                })),
                medications: sp.medications.map(m => ({
                    drugName: m.drugName,
                    dosage: m.dosage,
                    frequency: m.frequency,
                    isActive: m.isActive
                }))
            })),
            visits: visits.map(v => ({
                date: v.visitDate,
                clinic: v.clinic?.name,
                physician: v.physician?.user?.displayName,
                specialty: v.physician?.specialty,
                chiefComplaint: v.chiefComplaint,
                status: v.status,
                subjective: v.subjective,
                objective: v.objective,
                assessment: v.assessment,
                plan: v.plan
            })),
            prescriptions: prescriptions.map(rx => ({
                date: rx.createdAt,
                physician: rx.physician?.user?.displayName,
                forMember: rx.subprofile?.name,
                status: rx.status,
                medications: rx.medications
            })),
            appointments: appointments.map(a => ({
                date: a.appointmentDate,
                time: `${a.startTime} - ${a.endTime}`,
                clinic: a.clinic?.name,
                physician: a.physician?.user?.displayName,
                status: a.status,
                reason: a.reason
            }))
        });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Health export error');
        return res.status(500).json({ error: 'Failed to export health data' });
    }
});

// ============================================================================
// EXTERNAL VISITS — Patient Self-Documented (Non-Tebrazi doctors)
// ============================================================================

/**
 * GET /api/patients/external-visits
 * Lists all external visits for the current patient.
 */
router.get('/external-visits', async (req, res) => {
    try {
        const userId = req.user.id;
        const visits = await prisma.externalVisit.findMany({
            where: { patientUserId: userId },
            include: {
                subprofile: { select: { name: true, relation: true } }
            },
            orderBy: { visitDate: 'desc' }
        });
        return res.json(visits);
    } catch (error) {
        logger.error({ err: error }, '[Patients] List external visits error');
        return res.status(500).json({ error: 'Failed to load external visits' });
    }
});

/**
 * POST /api/patients/external-visits
 * Patient creates a self-documented visit.
 * Body: { doctorName, clinicName?, specialty?, visitDate?, chiefComplaint?,
 *         diagnosis?, notes?, medications?, followUpDate?, followUpNotes?, subprofileId? }
 */
router.post('/external-visits', async (req, res) => {
    try {
        const userId = req.user.id;
        const {
            doctorName, clinicName, specialty, visitDate,
            chiefComplaint, diagnosis, notes, medications,
            followUpDate, followUpNotes, subprofileId
        } = req.body;

        if (!doctorName || !doctorName.trim()) {
            return res.status(400).json({ error: 'Doctor name is required' });
        }

        const visit = await prisma.externalVisit.create({
            data: {
                patientUserId: userId,
                subprofileId: subprofileId || null,
                doctorName: doctorName.trim(),
                clinicName: clinicName?.trim() || null,
                specialty: specialty?.trim() || null,
                visitDate: visitDate ? new Date(visitDate) : new Date(),
                chiefComplaint: chiefComplaint?.trim() || null,
                diagnosis: diagnosis?.trim() || null,
                notes: notes?.trim() || null,
                medications: Array.isArray(medications) ? medications : null,
                followUpDate: followUpDate ? new Date(followUpDate) : null,
                followUpNotes: followUpNotes?.trim() || null,
            },
            include: {
                subprofile: { select: { name: true, relation: true } }
            }
        });

        return res.status(201).json(visit);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Create external visit error');
        return res.status(500).json({ error: 'Failed to create external visit' });
    }
});

/**
 * PUT /api/patients/external-visits/:id
 * Patient updates an existing external visit.
 */
router.put('/external-visits/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const existing = await prisma.externalVisit.findUnique({ where: { id } });
        if (!existing || existing.patientUserId !== userId) {
            return res.status(404).json({ error: 'External visit not found' });
        }

        const {
            doctorName, clinicName, specialty, visitDate,
            chiefComplaint, diagnosis, notes, medications,
            followUpDate, followUpNotes
        } = req.body;

        const updateData = {};
        if (doctorName !== undefined) updateData.doctorName = doctorName.trim();
        if (clinicName !== undefined) updateData.clinicName = clinicName?.trim() || null;
        if (specialty !== undefined) updateData.specialty = specialty?.trim() || null;
        if (visitDate !== undefined) updateData.visitDate = visitDate ? new Date(visitDate) : new Date();
        if (chiefComplaint !== undefined) updateData.chiefComplaint = chiefComplaint?.trim() || null;
        if (diagnosis !== undefined) updateData.diagnosis = diagnosis?.trim() || null;
        if (notes !== undefined) updateData.notes = notes?.trim() || null;
        if (medications !== undefined) updateData.medications = Array.isArray(medications) ? medications : null;
        if (followUpDate !== undefined) updateData.followUpDate = followUpDate ? new Date(followUpDate) : null;
        if (followUpNotes !== undefined) updateData.followUpNotes = followUpNotes?.trim() || null;

        const updated = await prisma.externalVisit.update({
            where: { id },
            data: updateData,
            include: {
                subprofile: { select: { name: true, relation: true } }
            }
        });

        return res.json(updated);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Update external visit error');
        return res.status(500).json({ error: 'Failed to update external visit' });
    }
});

/**
 * DELETE /api/patients/external-visits/:id
 */
router.delete('/external-visits/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const existing = await prisma.externalVisit.findUnique({ where: { id } });
        if (!existing || existing.patientUserId !== userId) {
            return res.status(404).json({ error: 'External visit not found' });
        }

        await prisma.externalVisit.delete({ where: { id } });
        return res.json({ message: 'External visit deleted' });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Delete external visit error');
        return res.status(500).json({ error: 'Failed to delete external visit' });
    }
});

// ============================================================================
// EXTERNAL DOCTORS — Patient-Managed (Non-Tebrazi doctors)
// ============================================================================

/**
 * GET /api/patients/external-doctors
 * Lists all external doctors for the current patient.
 */
router.get('/external-doctors', async (req, res) => {
    try {
        const userId = req.user.id;
        const doctors = await prisma.externalDoctor.findMany({
            where: { patientUserId: userId },
            orderBy: { createdAt: 'desc' }
        });
        return res.json(doctors);
    } catch (error) {
        logger.error({ err: error }, '[Patients] List external doctors error');
        return res.status(500).json({ error: 'Failed to load external doctors' });
    }
});

/**
 * POST /api/patients/external-doctors
 * Patient creates a manual doctor record.
 * Body: { name, specialty?, clinicName?, phone?, email?, address?, notes?, subprofileId? }
 */
router.post('/external-doctors', async (req, res) => {
    try {
        const userId = req.user.id;
        const { name, specialty, clinicName, phone, email, address, notes, subprofileId } = req.body;

        if (!name || !name.trim()) {
            return res.status(400).json({ error: 'Doctor name is required' });
        }

        const doctor = await prisma.externalDoctor.create({
            data: {
                patientUserId: userId,
                subprofileId: subprofileId || null,
                name: name.trim(),
                specialty: specialty?.trim() || null,
                clinicName: clinicName?.trim() || null,
                phone: phone?.trim() || null,
                email: email?.trim() || null,
                address: address?.trim() || null,
                notes: notes?.trim() || null,
            }
        });

        return res.status(201).json(doctor);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Create external doctor error');
        return res.status(500).json({ error: 'Failed to create external doctor' });
    }
});

/**
 * PUT /api/patients/external-doctors/:id
 * Patient updates an existing external doctor.
 */
router.put('/external-doctors/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const existing = await prisma.externalDoctor.findUnique({ where: { id } });
        if (!existing || existing.patientUserId !== userId) {
            return res.status(404).json({ error: 'External doctor not found' });
        }

        const { name, specialty, clinicName, phone, email, address, notes } = req.body;
        const updateData = {};
        if (name !== undefined) updateData.name = name.trim();
        if (specialty !== undefined) updateData.specialty = specialty?.trim() || null;
        if (clinicName !== undefined) updateData.clinicName = clinicName?.trim() || null;
        if (phone !== undefined) updateData.phone = phone?.trim() || null;
        if (email !== undefined) updateData.email = email?.trim() || null;
        if (address !== undefined) updateData.address = address?.trim() || null;
        if (notes !== undefined) updateData.notes = notes?.trim() || null;

        const updated = await prisma.externalDoctor.update({
            where: { id },
            data: updateData
        });

        return res.json(updated);
    } catch (error) {
        logger.error({ err: error }, '[Patients] Update external doctor error');
        return res.status(500).json({ error: 'Failed to update external doctor' });
    }
});

/**
 * DELETE /api/patients/external-doctors/:id
 */
router.delete('/external-doctors/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;

        const existing = await prisma.externalDoctor.findUnique({ where: { id } });
        if (!existing || existing.patientUserId !== userId) {
            return res.status(404).json({ error: 'External doctor not found' });
        }

        await prisma.externalDoctor.delete({ where: { id } });
        return res.json({ message: 'External doctor deleted' });
    } catch (error) {
        logger.error({ err: error }, '[Patients] Delete external doctor error');
        return res.status(500).json({ error: 'Failed to delete external doctor' });
    }
});

module.exports = router;



