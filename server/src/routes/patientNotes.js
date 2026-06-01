/**
 * Patient Notes & Tags Routes
 * Private doctor notes and patient labels (physician-scoped).
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const authCheck = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token provided' });
    req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
    next();
  } catch { return res.status(401).json({ error: 'Invalid token' }); }
};

router.use(authCheck);

const physicianOnly = (req, res, next) => {
    if (req.user.userType !== 'PHYSICIAN') {
        return res.status(403).json({ error: 'Only physicians can manage patient notes' });
    }
    next();
};

router.use(physicianOnly);

const validateConnection = async (physicianUserId, patientUserId) => {
    const connection = await prisma.doctorPatientConnection.findFirst({
        where: {
            physicianUserId,
            patientUserId,
            status: 'ACCEPTED'
        }
    });
    return !!connection;
};

// GET /api/patient-notes/bulk/summary
// Returns { notes: { [patientUserId]: { content, isPinned } }, tags: { [patientUserId]: [{ id, tag, color }] } }
router.get('/bulk/summary', async (req, res) => {
    try {
        const [notes, tags] = await Promise.all([
            prisma.patientNote.findMany({
                where: { physicianUserId: req.user.id },
                select: { patientUserId: true, content: true, isPinned: true }
            }),
            prisma.patientTag.findMany({
                where: { physicianUserId: req.user.id },
                select: { patientUserId: true, tag: true, color: true, id: true },
                orderBy: { createdAt: 'asc' }
            })
        ]);

        const notesMap = {};
        notes.forEach(n => {
            notesMap[n.patientUserId] = { content: n.content, isPinned: n.isPinned };
        });

        const tagsMap = {};
        tags.forEach(t => {
            if (!tagsMap[t.patientUserId]) tagsMap[t.patientUserId] = [];
            tagsMap[t.patientUserId].push({ id: t.id, tag: t.tag, color: t.color });
        });

        return res.json({ notes: notesMap, tags: tagsMap });
    } catch (error) {
        console.error('[PatientNotes] Bulk summary error:', error);
        return res.status(500).json({ error: 'Failed to load summary' });
    }
});


// ── Notes ──

// GET /api/patient-notes/:patientUserId — get doctor's note for a patient
router.get('/:patientUserId', async (req, res) => {
  try {
    const isConnected = await validateConnection(req.user.id, req.params.patientUserId);
    if (!isConnected) return res.status(403).json({ error: 'Not connected to this patient' });

    const note = await prisma.patientNote.findFirst({
      where: { physicianUserId: req.user.id, patientUserId: req.params.patientUserId }
    });
    return res.json(note || { content: '', isPinned: false });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to get note' });
  }
});

// POST /api/patient-notes/:patientUserId — create or update note (upsert)
router.post('/:patientUserId', async (req, res) => {
  try {
    const isConnected = await validateConnection(req.user.id, req.params.patientUserId);
    if (!isConnected) return res.status(403).json({ error: 'Not connected to this patient' });

    const { content, isPinned, subprofileId } = req.body;

    if (content && content.length > 5000) {
        return res.status(400).json({ error: 'Note content exceeds 5000 character limit' });
    }

    const note = await prisma.patientNote.upsert({
      where: {
        physicianUserId_patientUserId_subprofileId: {
          physicianUserId: req.user.id,
          patientUserId: req.params.patientUserId,
          subprofileId: subprofileId || null
        }
      },
      update: { content, isPinned: isPinned ?? false },
      create: {
        physicianUserId: req.user.id,
        patientUserId: req.params.patientUserId,
        subprofileId: subprofileId || null,
        content: content || '',
        isPinned: isPinned ?? false
      }
    });
    return res.json(note);
  } catch (error) {
    console.error('[PatientNotes] Upsert error:', error);
    return res.status(500).json({ error: 'Failed to save note' });
  }
});

// ── Tags ──

// GET /api/patient-notes/:patientUserId/tags
router.get('/:patientUserId/tags', async (req, res) => {
  try {
    const isConnected = await validateConnection(req.user.id, req.params.patientUserId);
    if (!isConnected) return res.status(403).json({ error: 'Not connected to this patient' });

    const tags = await prisma.patientTag.findMany({
      where: { physicianUserId: req.user.id, patientUserId: req.params.patientUserId },
      orderBy: { createdAt: 'asc' }
    });
    return res.json(tags);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to get tags' });
  }
});

// POST /api/patient-notes/:patientUserId/tags — add tag
router.post('/:patientUserId/tags', async (req, res) => {
  try {
    const isConnected = await validateConnection(req.user.id, req.params.patientUserId);
    if (!isConnected) return res.status(403).json({ error: 'Not connected to this patient' });

    const { tag, color } = req.body;
    if (!tag) return res.status(400).json({ error: 'tag is required' });
    if (tag.length > 30) return res.status(400).json({ error: 'Tag name exceeds 30 character limit' });

    if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) {
        return res.status(400).json({ error: 'Invalid color format. Use hex: #RRGGBB' });
    }

    const created = await prisma.patientTag.create({
      data: {
        physicianUserId: req.user.id,
        patientUserId: req.params.patientUserId,
        tag: tag.trim(),
        color: color || '#6B7280'
      }
    });
    return res.status(201).json(created);
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Tag already exists for this patient' });
    return res.status(500).json({ error: 'Failed to add tag' });
  }
});

// DELETE /api/patient-notes/:patientUserId/tags/:tagId
router.delete('/:patientUserId/tags/:tagId', async (req, res) => {
  try {
    await prisma.patientTag.deleteMany({
      where: { id: req.params.tagId, physicianUserId: req.user.id }
    });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to remove tag' });
  }
});

module.exports = router;
