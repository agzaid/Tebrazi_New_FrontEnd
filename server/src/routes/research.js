/**
 * Clinical Research Routes
 * Cross-patient SOAP search and case data export.
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const prisma = require('../lib/prisma');
const { toCSV, anonymizePatientData } = require('../services/exportService');
const logger = require('../lib/logger');


router.use(authCheck);

// GET /api/research/search?q=metformin+resistance — full-text SOAP search
router.get('/search', async (req, res) => {
  try {
    const { q, limit } = req.query;
    if (!q || q.length < 3) return res.status(400).json({ error: 'Query must be at least 3 characters' });

    const userId = req.user.id;
    const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
    if (!physician) return res.status(403).json({ error: 'Physician profile required' });

    // Search across SOAP fields for this physician's visits
    const visits = await prisma.visit.findMany({
      where: {
        physicianId: physician.id,
        OR: [
          { subjective: { contains: q, mode: 'insensitive' } },
          { objective: { contains: q, mode: 'insensitive' } },
          { assessment: { contains: q, mode: 'insensitive' } },
          { plan: { contains: q, mode: 'insensitive' } },
          { rawNotes: { contains: q, mode: 'insensitive' } },
          { chiefComplaint: { contains: q, mode: 'insensitive' } }
        ]
      },
      include: {
        clinic: { select: { name: true } },
        subprofile: { select: { name: true } }
      },
      orderBy: { visitDate: 'desc' },
      take: parseInt(limit) || 20
    });

    // Batch-fetch patient names (avoid N+1)
    const patientIds = [...new Set(visits.map(v => v.patientUserId).filter(Boolean))];
    const patients = patientIds.length > 0
      ? await prisma.user.findMany({ where: { id: { in: patientIds } }, select: { id: true, displayName: true } })
      : [];
    const patientMap = Object.fromEntries(patients.map(p => [p.id, p.displayName]));

    const enriched = visits.map(v => ({
      ...v,
      patientName: patientMap[v.patientUserId] || undefined,
    }));

    return res.json({ query: q, count: enriched.length, results: enriched });
  } catch (error) {
    logger.error({ err: error }, '[Research] Search error');
    return res.status(500).json({ error: 'Search failed' });
  }
});

// POST /api/research/export — export selected visits as anonymized CSV
router.post('/export', async (req, res) => {
  try {
    const { visitIds, format = 'csv' } = req.body;
    if (!visitIds?.length) return res.status(400).json({ error: 'visitIds required' });

    const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
    if (!physician) return res.status(403).json({ error: 'Physician profile required' });

    const visits = await prisma.visit.findMany({
      where: { id: { in: visitIds }, physicianId: physician.id }
    });

    // Batch-fetch patient names then anonymize (avoid N+1)
    const patientIds = [...new Set(visits.map(v => v.patientUserId).filter(Boolean))];
    const patients = patientIds.length > 0
      ? await prisma.user.findMany({ where: { id: { in: patientIds } }, select: { id: true, displayName: true } })
      : [];
    const patientMap = Object.fromEntries(patients.map(p => [p.id, p.displayName]));

    const enriched = visits.map(v => ({
      visitDate: v.visitDate,
      patientName: patientMap[v.patientUserId] || 'Unknown',
      chiefComplaint: v.chiefComplaint,
      subjective: v.subjective,
      objective: v.objective,
      assessment: v.assessment,
      plan: v.plan,
      diagnosis: v.diagnosis?.join('; ')
    }));

    const anonymized = anonymizePatientData(enriched);

    if (format === 'json') {
      return res.json(anonymized);
    }

    const csv = toCSV(anonymized, ['visitDate', 'patientName', 'chiefComplaint', 'subjective', 'objective', 'assessment', 'plan', 'diagnosis']);
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="case_export.csv"');
    return res.send(csv);
  } catch (error) {
    logger.error({ err: error }, '[Research] Export error');
    return res.status(500).json({ error: 'Export failed' });
  }
});

module.exports = router;
