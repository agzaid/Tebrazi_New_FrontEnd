/**
 * Health Vault & Timeline Routes
 *
 * Health Vault: Patient uploads/manages health documents (lab results, imaging, etc.)
 * Timeline: Unified chronological view of visits, prescriptions, and documents.
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// ── Multer config for file uploads ──────────────────────
const UPLOAD_DIR = path.join(__dirname, '../../uploads/health-vault');

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const userDir = path.join(UPLOAD_DIR, req.user.id);
        if (!fs.existsSync(userDir)) fs.mkdirSync(userDir, { recursive: true });
        cb(null, userDir);
    },
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E6);
        const ext = path.extname(file.originalname);
        cb(null, `${uniqueSuffix}${ext}`);
    }
});

const upload = multer({
    storage,
    limits: { fileSize: 25 * 1024 * 1024 }, // 25 MB max
    fileFilter: (req, file, cb) => {
        const allowed = [
            'application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/gif',
            'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'text/plain', 'application/dicom', 'image/dicom'
        ];
        if (allowed.includes(file.mimetype) || file.mimetype.startsWith('image/')) {
            cb(null, true);
        } else {
            cb(new Error(`File type ${file.mimetype} not allowed. Accepted: PDF, images, Word docs`));
        }
    }
});

// ============================================================================
// AUTH MIDDLEWARE
// ============================================================================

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
// HEALTH DOCUMENTS — LIST
// ============================================================================

/**
 * GET /api/health-vault
 * Lists patient's health documents.
 * Query: ?category=LAB_RESULT|IMAGING|REPORT|OTHER&subprofileId=xxx
 */
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { category, subprofileId } = req.query;

        const where = { patientUserId: userId };
        if (category) where.category = category;
        if (subprofileId) where.subprofileId = subprofileId;

        const documents = await prisma.healthDocument.findMany({
            where,
            include: {
                subprofile: { select: { name: true, relation: true } }
            },
            orderBy: { createdAt: 'desc' }
        });

        return res.json(documents);
    } catch (error) {
        console.error('[HealthVault] List error:', error);
        return res.status(500).json({ error: 'Failed to list documents' });
    }
});

// ============================================================================
// UNIFIED HEALTH TIMELINE (must be before /:id)
// ============================================================================

/**
 * GET /api/health-vault/timeline
 * Returns a chronological merge of visits, prescriptions, documents,
 * self-reported medications, and investigations/labs.
 * Query: ?limit=50
 */
router.get('/timeline', async (req, res) => {
    try {
        const userId = req.user.id;
        const limit = parseInt(req.query.limit) || 50;

        // Resolve patient profile for medication queries
        const profile = await prisma.patientProfile.findUnique({
            where: { userId },
            select: { id: true, subprofiles: { select: { id: true } } }
        });
        const profileId = profile?.id;
        const subprofileIds = profile?.subprofiles?.map(s => s.id) || [];

        // Fetch all data sources in parallel
        const [visits, prescriptions, documents, selfMeds, investigations] = await Promise.all([
            prisma.visit.findMany({
                where: { patientUserId: userId, status: 'COMPLETED' },
                include: {
                    clinic: { select: { name: true } },
                    physician: {
                        select: { specialty: true, user: { select: { displayName: true } } }
                    },
                    subprofile: { select: { name: true, relation: true } },
                    _count: { select: { prescriptions: true } }
                },
                orderBy: { visitDate: 'desc' },
                take: limit
            }),
            prisma.prescription.findMany({
                where: {
                    visit: { patientUserId: userId },
                    status: { in: ['CONFIRMED', 'SENT'] }
                },
                include: {
                    physician: {
                        select: { specialty: true, user: { select: { displayName: true } } }
                    },
                    visit: { select: { chiefComplaint: true, clinic: { select: { name: true } } } }
                },
                orderBy: { createdAt: 'desc' },
                take: limit
            }),
            prisma.healthDocument.findMany({
                where: { patientUserId: userId },
                include: {
                    subprofile: { select: { name: true, relation: true } }
                },
                orderBy: { createdAt: 'desc' },
                take: limit
            }),
            // T1: Self-reported medications
            profileId ? prisma.currentMedication.findMany({
                where: {
                    OR: [
                        { patientProfileId: profileId },
                        { subprofileId: { in: subprofileIds } }
                    ]
                },
                include: {
                    subprofile: { select: { name: true, relation: true } }
                },
                orderBy: { createdAt: 'desc' },
                take: limit
            }) : Promise.resolve([]),
            // T2: Investigations / Labs
            prisma.investigation.findMany({
                where: { visit: { patientUserId: userId } },
                include: {
                    visit: {
                        select: {
                            chiefComplaint: true,
                            clinic: { select: { name: true } },
                            physician: { select: { user: { select: { displayName: true } } } }
                        }
                    },
                    subprofile: { select: { name: true, relation: true } }
                },
                orderBy: { requestedAt: 'desc' },
                take: limit
            })
        ]);

        // Merge into timeline
        const timeline = [];

        visits.forEach(v => timeline.push({
            type: 'VISIT',
            id: v.id,
            date: v.visitDate,
            title: v.chiefComplaint || 'Clinical Visit',
            subtitle: `Dr. ${v.physician?.user?.displayName} · ${v.clinic?.name || ''}`,
            metadata: {
                status: v.status,
                prescriptionCount: v._count?.prescriptions || 0,
                subprofile: v.subprofile
            }
        }));

        prescriptions.forEach(rx => {
            const meds = Array.isArray(rx.medications) ? rx.medications : [];
            timeline.push({
                type: 'PRESCRIPTION',
                id: rx.id,
                date: rx.signedAt || rx.createdAt,
                title: `${meds.length} medication${meds.length !== 1 ? 's' : ''} prescribed`,
                subtitle: `Dr. ${rx.physician?.user?.displayName} · ${rx.visit?.clinic?.name || ''}`,
                metadata: {
                    status: rx.status,
                    drugs: meds.map(m => m.drugName || m).slice(0, 4),
                    visitComplaint: rx.visit?.chiefComplaint
                }
            });
        });

        documents.forEach(d => timeline.push({
            type: 'DOCUMENT',
            id: d.id,
            date: d.createdAt,
            title: d.title,
            subtitle: `${d.category} · ${d.source || 'Manual upload'}`,
            metadata: {
                category: d.category,
                fileType: d.fileType,
                subprofile: d.subprofile
            }
        }));

        // T1: Self-reported medications → MEDICATION type
        selfMeds.forEach(m => timeline.push({
            type: 'MEDICATION',
            id: m.id,
            date: m.startDate || m.createdAt,
            title: m.drugName,
            subtitle: [m.dosage, m.frequency].filter(Boolean).join(' · ') || 'Self-reported',
            metadata: {
                isActive: m.isActive,
                prescribedBy: m.prescribedBy,
                subprofile: m.subprofile
            }
        }));

        // T2: Investigations → LAB type
        investigations.forEach(inv => timeline.push({
            type: 'LAB',
            id: inv.id,
            date: inv.completedAt || inv.requestedAt,
            title: inv.name,
            subtitle: `Dr. ${inv.visit?.physician?.user?.displayName || 'Doctor'} · ${inv.visit?.clinic?.name || ''}`,
            metadata: {
                labType: inv.type,
                status: inv.status,
                resultNotes: inv.resultNotes,
                subprofile: inv.subprofile
            }
        }));

        // Sort by date descending
        timeline.sort((a, b) => new Date(b.date) - new Date(a.date));

        return res.json(timeline.slice(0, limit));
    } catch (error) {
        console.error('[HealthVault] Timeline error:', error);
        return res.status(500).json({ error: 'Failed to load timeline' });
    }
});

// ============================================================================
// DOCUMENT SHARING (must be before /:id)
// ============================================================================

/**
 * GET /api/health-vault/shared-with-me
 * Returns documents other patients have shared with this physician.
 */
router.get('/shared-with-me', async (req, res) => {
    try {
        const userId = req.user.id;
        const { category, limit = 50 } = req.query;

        const where = {
            sharedWithUserId: userId,
            status: 'ACTIVE',
            OR: [
                { expiresAt: null },
                { expiresAt: { gt: new Date() } }
            ]
        };

        const shares = await prisma.documentShare.findMany({
            where,
            include: {
                document: {
                    include: {
                        subprofile: { select: { name: true, relation: true } }
                    }
                }
            },
            orderBy: { sharedAt: 'desc' },
            take: parseInt(limit)
        });

        // Filter by category if provided
        let results = shares.map(s => ({
            shareId: s.id,
            documentId: s.document.id,
            title: s.document.title,
            category: s.document.category,
            description: s.document.description,
            fileUrl: s.document.fileUrl,
            fileType: s.document.fileType,
            fileSize: s.document.fileSize,
            subprofile: s.document.subprofile,
            sharedByUserId: s.sharedByUserId,
            accessLevel: s.accessLevel,
            message: s.message,
            sharedAt: s.sharedAt,
            viewedAt: s.viewedAt
        }));

        if (category) results = results.filter(r => r.category === category);

        // Resolve patient names
        const patientIds = [...new Set(results.map(r => r.sharedByUserId))];
        const patients = await prisma.user.findMany({
            where: { id: { in: patientIds } },
            select: { id: true, displayName: true }
        });
        const nameMap = Object.fromEntries(patients.map(p => [p.id, p.displayName]));

        results = results.map(r => ({
            ...r,
            patientName: nameMap[r.sharedByUserId] || 'Patient'
        }));

        return res.json(results);
    } catch (error) {
        console.error('[HealthVault] Shared-with-me error:', error);
        return res.status(500).json({ error: 'Failed to load shared documents' });
    }
});

/**
 * GET /api/health-vault/shared-by-me
 * Returns documents this patient has shared with physicians.
 */
router.get('/shared-by-me', async (req, res) => {
    try {
        const userId = req.user.id;

        const shares = await prisma.documentShare.findMany({
            where: { sharedByUserId: userId },
            include: {
                document: { select: { title: true, category: true } }
            },
            orderBy: { sharedAt: 'desc' }
        });

        // Resolve physician names
        const physicianIds = [...new Set(shares.map(s => s.sharedWithUserId))];
        const physicians = await prisma.user.findMany({
            where: { id: { in: physicianIds } },
            select: { id: true, displayName: true }
        });
        const nameMap = Object.fromEntries(physicians.map(p => [p.id, p.displayName]));

        const results = shares.map(s => ({
            shareId: s.id,
            documentId: s.documentId,
            documentTitle: s.document.title,
            documentCategory: s.document.category,
            sharedWithName: nameMap[s.sharedWithUserId] || 'Doctor',
            sharedWithUserId: s.sharedWithUserId,
            accessLevel: s.accessLevel,
            status: s.status,
            message: s.message,
            sharedAt: s.sharedAt,
            viewedAt: s.viewedAt,
            expiresAt: s.expiresAt,
            revokedAt: s.revokedAt
        }));

        return res.json(results);
    } catch (error) {
        console.error('[HealthVault] Shared-by-me error:', error);
        return res.status(500).json({ error: 'Failed to load shared documents' });
    }
});

/**
 * PATCH /api/health-vault/shares/:shareId/viewed
 * Physician marks a shared document as viewed.
 */
router.patch('/shares/:shareId/viewed', async (req, res) => {
    try {
        const share = await prisma.documentShare.findUnique({
            where: { id: req.params.shareId }
        });
        if (!share || share.sharedWithUserId !== req.user.id) {
            return res.status(404).json({ error: 'Share not found' });
        }
        if (share.viewedAt) return res.json({ message: 'Already viewed' });

        await prisma.documentShare.update({
            where: { id: share.id },
            data: { viewedAt: new Date() }
        });

        // Notify patient that their document was viewed
        try {
            const { createNotification } = require('../services/notificationService');
            const physician = await prisma.user.findUnique({ where: { id: req.user.id }, select: { displayName: true } });
            const doc = await prisma.healthDocument.findUnique({ where: { id: share.documentId }, select: { title: true } });
            await createNotification({
                userId: share.sharedByUserId,
                type: 'DOCUMENT_VIEWED',
                title: 'Document Viewed',
                message: `Dr. ${physician?.displayName || 'Your doctor'} viewed your shared document: ${doc?.title || 'Document'}`
            });
        } catch { /* notification failure is non-critical */ }

        return res.json({ message: 'Marked as viewed' });
    } catch (error) {
        console.error('[HealthVault] Mark viewed error:', error);
        return res.status(500).json({ error: 'Failed to mark as viewed' });
    }
});

// ============================================================================
// M5.3: EXPORT HEALTH DATA (must be before /:id)
// ============================================================================

/**
 * GET /api/health-vault/export
 * Patient exports their complete health record as JSON.
 * Returns: visits, prescriptions, medications, documents, health metrics.
 */
router.get('/export', async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;

        if (userType !== 'PATIENT') {
            return res.status(403).json({ error: 'Only patients can export their health data' });
        }

        const [
            user, visits, prescriptions, documents, medications, subprofiles
        ] = await Promise.all([
            prisma.user.findUnique({
                where: { id: userId },
                select: { displayName: true, email: true, phone: true, dateOfBirth: true, gender: true, bloodType: true, emergencyContact: true }
            }),
            prisma.visit.findMany({
                where: { patientUserId: userId, status: 'COMPLETED' },
                include: {
                    clinic: { select: { name: true } },
                    physician: { select: { specialty: true, user: { select: { displayName: true } } } },
                    subprofile: { select: { name: true, relation: true } }
                },
                orderBy: { visitDate: 'desc' }
            }),
            prisma.prescription.findMany({
                where: { visit: { patientUserId: userId } },
                include: {
                    physician: { select: { user: { select: { displayName: true } } } },
                    visit: { select: { chiefComplaint: true, visitDate: true } }
                },
                orderBy: { createdAt: 'desc' }
            }),
            prisma.healthDocument.findMany({
                where: { patientUserId: userId },
                select: { id: true, title: true, category: true, source: true, notes: true, createdAt: true },
                orderBy: { createdAt: 'desc' }
            }),
            prisma.patientMedication.findMany({
                where: { patientUserId: userId, isActive: true },
                orderBy: { createdAt: 'desc' }
            }),
            prisma.familySubprofile.findMany({
                where: { parentUserId: userId, isActive: true },
                select: { name: true, relation: true, dateOfBirth: true, gender: true, bloodType: true }
            })
        ]);

        const exportData = {
            exportedAt: new Date().toISOString(),
            format: 'Tebrazi Health Record Export v1.0',
            patient: { ...user, familyMembers: subprofiles },
            visits: visits.map(v => ({
                date: v.visitDate, chiefComplaint: v.chiefComplaint,
                physician: v.physician?.user?.displayName, specialty: v.physician?.specialty,
                clinic: v.clinic?.name, subjective: v.subjective, objective: v.objective,
                assessment: v.assessment, plan: v.plan, diagnosisCodes: v.diagnosisCodes,
                followUpDate: v.followUpDate, followUpNotes: v.followUpNotes,
                forFamilyMember: v.subprofile ? `${v.subprofile.name} (${v.subprofile.relation})` : null,
                completedAt: v.completedAt
            })),
            prescriptions: prescriptions.map(rx => ({
                date: rx.createdAt, visitComplaint: rx.visit?.chiefComplaint,
                physician: rx.physician?.user?.displayName, status: rx.status,
                medications: rx.medications, notes: rx.notes, signedAt: rx.signedAt
            })),
            selfReportedMedications: medications.map(m => ({
                drugName: m.drugName, dosage: m.dosage, frequency: m.frequency,
                source: m.source, startDate: m.startDate, notes: m.notes
            })),
            documents: documents.map(d => ({
                title: d.title, category: d.category, source: d.source,
                notes: d.notes, uploadedAt: d.createdAt
            })),
            summary: {
                totalVisits: visits.length, totalPrescriptions: prescriptions.length,
                totalDocuments: documents.length, activeMedications: medications.length,
                familyMembers: subprofiles.length
            }
        };

        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Content-Disposition', `attachment; filename="tebrazi-health-export-${new Date().toISOString().slice(0, 10)}.json"`);
        return res.json(exportData);
    } catch (error) {
        console.error('[HealthVault] Export error:', error);
        return res.status(500).json({ error: 'Failed to export health data' });
    }
});


/**
 * POST /api/health-vault
 * Body: { title, category, description?, fileUrl, fileType?, fileSize?, subprofileId?, source? }
 */
router.post('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { title, category, description, fileUrl, fileType, fileSize, subprofileId, source } = req.body;

        if (!title || !category) {
            return res.status(400).json({ error: 'Title and category are required' });
        }

        const document = await prisma.healthDocument.create({
            data: {
                patientUserId: userId,
                title,
                category,
                description: description || null,
                fileUrl: fileUrl || '',
                fileType: fileType || null,
                fileSize: fileSize || null,
                subprofileId: subprofileId || null,
                uploadedBy: userId,
                source: source || 'MANUAL'
            }
        });

        // Notify all connected physicians about the new upload
        try {
            const { createNotification } = require('../services/notificationService');
            const patient = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
            const connections = await prisma.doctorPatientConnection.findMany({
                where: { patientUserId: userId, status: 'ACCEPTED' },
                select: { physicianUserId: true }
            });

            const categoryLabels = { LAB_RESULT: 'Lab Result', IMAGING: 'Imaging', REPORT: 'Report', OTHER: 'Document' };
            const label = categoryLabels[category] || 'Document';

            for (const conn of connections) {
                await createNotification({
                    userId: conn.physicianUserId,
                    type: 'DOCUMENT_UPLOADED',
                    title: `New ${label} uploaded`,
                    message: `${patient?.displayName || 'A patient'} uploaded: ${title}`,
                    data: { documentId: document.id, patientUserId: userId, category }
                });
            }
        } catch (notifErr) {
            console.warn('[HealthVault] Notification error (non-blocking):', notifErr.message);
        }

        return res.status(201).json(document);
    } catch (error) {
        console.error('[HealthVault] Create error:', error);
        return res.status(500).json({ error: 'Failed to create document' });
    }
});

// ============================================================================
// HEALTH DOCUMENTS — FILE UPLOAD
// ============================================================================

/**
 * POST /api/health-vault/upload
 * Accepts multipart file upload + metadata fields.
 * Fields: title, category, description?, subprofileId?
 * File field: "file"
 */
router.post('/upload', upload.single('file'), async (req, res) => {
    try {
        const userId = req.user.id;
        const { title, category, description, subprofileId } = req.body;
        const file = req.file;

        if (!file) return res.status(400).json({ error: 'No file uploaded' });
        if (!title || !category) return res.status(400).json({ error: 'Title and category are required' });

        const fileUrl = `/uploads/health-vault/${userId}/${file.filename}`;

        const document = await prisma.healthDocument.create({
            data: {
                patientUserId: userId,
                title,
                category,
                description: description || null,
                fileUrl,
                fileType: file.mimetype,
                fileSize: file.size,
                subprofileId: subprofileId || null,
                uploadedBy: userId,
                source: 'UPLOAD'
            }
        });

        // Notify connected physicians (non-blocking)
        try {
            const { createNotification } = require('../services/notificationService');
            const patient = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
            const connections = await prisma.doctorPatientConnection.findMany({
                where: { patientUserId: userId, status: 'ACCEPTED' },
                select: { physicianUserId: true }
            });
            const categoryLabels = { LAB_RESULT: 'Lab Result', IMAGING: 'Imaging', REPORT: 'Report', PRESCRIPTION: 'Prescription', OTHER: 'Document' };
            const label = categoryLabels[category] || 'Document';
            for (const conn of connections) {
                await createNotification({
                    userId: conn.physicianUserId,
                    type: 'DOCUMENT_UPLOADED',
                    title: `New ${label} uploaded`,
                    message: `${patient?.displayName || 'A patient'} uploaded: ${title}`,
                    data: { documentId: document.id, patientUserId: userId, category }
                });
            }
        } catch (notifErr) {
            console.warn('[HealthVault] Notification error (non-blocking):', notifErr.message);
        }

        return res.status(201).json(document);
    } catch (error) {
        console.error('[HealthVault] Upload error:', error);
        // Clean up uploaded file on DB failure
        if (req.file) {
            try { fs.unlinkSync(req.file.path); } catch {}
        }
        return res.status(500).json({ error: error.message || 'Failed to upload document' });
    }
});

// ============================================================================
// HEALTH DOCUMENTS — DOWNLOAD (authenticated)
// ============================================================================

/**
 * GET /api/health-vault/:id/download
 * Serves the actual file for authenticated owner or connected physicians.
 */
router.get('/:id/download', async (req, res) => {
    try {
        const { id } = req.params;
        const doc = await prisma.healthDocument.findUnique({ where: { id } });

        if (!doc) return res.status(404).json({ error: 'Document not found' });

        // Check access: owner OR connected physician OR active share
        let hasAccess = doc.patientUserId === req.user.id;
        if (!hasAccess && req.user.userType === 'PHYSICIAN') {
            // Check direct connection
            const conn = await prisma.doctorPatientConnection.findFirst({
                where: { physicianUserId: req.user.id, patientUserId: doc.patientUserId, status: 'ACCEPTED' }
            });
            hasAccess = !!conn;
        }
        if (!hasAccess) {
            // Check document sharing
            const share = await prisma.documentShare.findFirst({
                where: {
                    documentId: id,
                    sharedWithUserId: req.user.id,
                    status: 'ACTIVE',
                    OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }]
                }
            });
            hasAccess = !!share;
        }
        if (!hasAccess) return res.status(403).json({ error: 'Access denied' });

        if (!doc.fileUrl || !doc.fileUrl.startsWith('/uploads/')) {
            return res.status(404).json({ error: 'No file available for download' });
        }

        const filePath = path.join(__dirname, '../..', doc.fileUrl);
        if (!fs.existsSync(filePath)) {
            return res.status(404).json({ error: 'File not found on server' });
        }

        res.download(filePath, doc.title + path.extname(filePath));
    } catch (error) {
        console.error('[HealthVault] Download error:', error);
        return res.status(500).json({ error: 'Failed to download file' });
    }
});

// ============================================================================
// HEALTH DOCUMENTS — GET SINGLE
// ============================================================================

router.get('/:id', async (req, res) => {
    try {
        const { id } = req.params;


        const doc = await prisma.healthDocument.findUnique({
            where: { id },
            include: {
                subprofile: { select: { name: true, relation: true } }
            }
        });

        if (!doc) return res.status(404).json({ error: 'Document not found' });
        if (doc.patientUserId !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        return res.json(doc);
    } catch (error) {
        console.error('[HealthVault] Get error:', error);
        return res.status(500).json({ error: 'Failed to get document' });
    }
});

// ============================================================================
// HEALTH DOCUMENTS — UPDATE
// ============================================================================

router.put('/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { title, category, description, subprofileId } = req.body;

        const doc = await prisma.healthDocument.findUnique({ where: { id } });
        if (!doc) return res.status(404).json({ error: 'Document not found' });
        if (doc.patientUserId !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        const updateData = {};
        if (title !== undefined) updateData.title = title;
        if (category !== undefined) updateData.category = category;
        if (description !== undefined) updateData.description = description;
        if (subprofileId !== undefined) updateData.subprofileId = subprofileId || null;

        const updated = await prisma.healthDocument.update({
            where: { id },
            data: updateData
        });

        return res.json(updated);
    } catch (error) {
        console.error('[HealthVault] Update error:', error);
        return res.status(500).json({ error: 'Failed to update document' });
    }
});

// ============================================================================
// HEALTH DOCUMENTS — DELETE
// ============================================================================

router.delete('/:id', async (req, res) => {
    try {
        const { id } = req.params;

        const doc = await prisma.healthDocument.findUnique({ where: { id } });
        if (!doc) return res.status(404).json({ error: 'Document not found' });
        if (doc.patientUserId !== req.user.id) {
            return res.status(403).json({ error: 'Access denied' });
        }

        await prisma.healthDocument.delete({ where: { id } });

        // Clean up physical file
        if (doc.fileUrl && doc.fileUrl.startsWith('/uploads/')) {
            const filePath = path.join(__dirname, '../..', doc.fileUrl);
            try { if (fs.existsSync(filePath)) fs.unlinkSync(filePath); } catch {}
        }

        return res.json({ message: 'Document deleted' });
    } catch (error) {
        console.error('[HealthVault] Delete error:', error);
        return res.status(500).json({ error: 'Failed to delete document' });
    }
});

// ============================================================================
// DOCUMENT SHARING — Per-document operations (after /:id)
// ============================================================================

/**
 * POST /api/health-vault/:id/share
 * Patient shares a document with a connected physician.
 */
router.post('/:id/share', async (req, res) => {
    try {
        const userId = req.user.id;
        const documentId = req.params.id;
        const { physicianUserId, accessLevel = 'VIEW', message, expiresAt } = req.body;

        if (!physicianUserId) return res.status(400).json({ error: 'physicianUserId is required' });

        // Verify ownership
        const doc = await prisma.healthDocument.findUnique({ where: { id: documentId } });
        if (!doc || doc.patientUserId !== userId) {
            return res.status(404).json({ error: 'Document not found' });
        }

        // Verify active connection
        const connection = await prisma.doctorPatientConnection.findFirst({
            where: {
                physicianUserId,
                patientUserId: userId,
                status: 'ACCEPTED'
            }
        });
        if (!connection) {
            return res.status(403).json({ error: 'You must be connected with this physician to share documents' });
        }

        // Upsert (re-activate if previously revoked)
        const share = await prisma.documentShare.upsert({
            where: {
                documentId_sharedWithUserId: {
                    documentId,
                    sharedWithUserId: physicianUserId
                }
            },
            update: {
                status: 'ACTIVE',
                accessLevel,
                message: message || null,
                expiresAt: expiresAt ? new Date(expiresAt) : null,
                sharedAt: new Date(),
                revokedAt: null,
                viewedAt: null
            },
            create: {
                documentId,
                sharedByUserId: userId,
                sharedWithUserId: physicianUserId,
                accessLevel,
                message: message || null,
                expiresAt: expiresAt ? new Date(expiresAt) : null
            }
        });

        // Notify physician
        try {
            const { createNotification } = require('../services/notificationService');
            const patient = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
            await createNotification({
                userId: physicianUserId,
                type: 'DOCUMENT_SHARED',
                title: 'Document Shared',
                message: `${patient?.displayName || 'A patient'} shared a ${doc.category.replace('_', ' ').toLowerCase()} with you: ${doc.title}`
            });
        } catch { /* non-critical */ }

        return res.status(201).json(share);
    } catch (error) {
        console.error('[HealthVault] Share error:', error);
        return res.status(500).json({ error: 'Failed to share document' });
    }
});

/**
 * DELETE /api/health-vault/:id/share/:shareId
 * Patient revokes a share.
 */
router.delete('/:id/share/:shareId', async (req, res) => {
    try {
        const userId = req.user.id;
        const share = await prisma.documentShare.findUnique({
            where: { id: req.params.shareId },
            include: { document: { select: { title: true } } }
        });

        if (!share || share.sharedByUserId !== userId) {
            return res.status(404).json({ error: 'Share not found' });
        }

        await prisma.documentShare.update({
            where: { id: share.id },
            data: { status: 'REVOKED', revokedAt: new Date() }
        });

        // Notify physician
        try {
            const { createNotification } = require('../services/notificationService');
            const patient = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
            await createNotification({
                userId: share.sharedWithUserId,
                type: 'DOCUMENT_REVOKED',
                title: 'Document Access Revoked',
                message: `${patient?.displayName || 'A patient'} revoked access to: ${share.document?.title || 'Document'}`
            });
        } catch { /* non-critical */ }

        return res.json({ message: 'Share revoked' });
    } catch (error) {
        console.error('[HealthVault] Revoke error:', error);
        return res.status(500).json({ error: 'Failed to revoke share' });
    }
});

module.exports = router;
