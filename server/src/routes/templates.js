/**
 * Templates Routes
 * Visit templates, investigation templates, Rx favorites.
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { searchDrugs, getDrugForms } = require('../services/drugDatabaseService');
const { searchICD } = require('../services/icdService');
const prisma = new PrismaClient();

// GET /api/templates/specialties — list all specialties (used on signup + clinic forms)
router.get('/specialties', (req, res) => {
  try {
    const specialties = require('../../prisma/seeds/specialties.json');
    return res.json(specialties);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to load specialties' });
  }
});

const authCheck = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token provided' });
    req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
    next();
  } catch { return res.status(401).json({ error: 'Invalid token' }); }
};

router.use(authCheck);

// ── Visit Templates ──

// GET /api/templates/visits — list physician's + global templates
router.get('/visits', async (req, res) => {
  try {
    const templates = await prisma.visitTemplate.findMany({
      where: { OR: [{ physicianUserId: req.user.id }, { isGlobal: true }] },
      orderBy: [{ usageCount: 'desc' }, { name: 'asc' }]
    });
    return res.json(templates);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to list visit templates' });
  }
});

// POST /api/templates/visits — create new template
router.post('/visits', async (req, res) => {
  try {
    const { name, specialty, chiefComplaint, subjective, objective, assessment, plan } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const template = await prisma.visitTemplate.create({
      data: { physicianUserId: req.user.id, name, specialty, chiefComplaint, subjective, objective, assessment, plan }
    });
    return res.status(201).json(template);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create template' });
  }
});

// PUT /api/templates/visits/:id/use — increment usage count
router.put('/visits/:id/use', async (req, res) => {
  try {
    const template = await prisma.visitTemplate.update({
      where: { id: req.params.id },
      data: { usageCount: { increment: 1 } }
    });
    return res.json(template);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to update template usage' });
  }
});

// DELETE /api/templates/visits/:id
router.delete('/visits/:id', async (req, res) => {
  try {
    await prisma.visitTemplate.deleteMany({
      where: { id: req.params.id, physicianUserId: req.user.id, isGlobal: false }
    });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to delete template' });
  }
});

// ── Investigation Templates ──

// GET /api/templates/investigations
router.get('/investigations', async (req, res) => {
  try {
    const templates = await prisma.investigationTemplate.findMany({
      where: { OR: [{ physicianUserId: req.user.id }, { isGlobal: true }] },
      orderBy: [{ usageCount: 'desc' }, { name: 'asc' }]
    });
    return res.json(templates);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to list investigation templates' });
  }
});

// POST /api/templates/investigations
router.post('/investigations', async (req, res) => {
  try {
    const { name, type, items } = req.body;
    if (!name || !type || !items) return res.status(400).json({ error: 'name, type, and items are required' });

    const template = await prisma.investigationTemplate.create({
      data: { physicianUserId: req.user.id, name, type, items }
    });
    return res.status(201).json(template);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create investigation template' });
  }
});

// ── Rx Favorites ──

// GET /api/templates/rx-favorites
router.get('/rx-favorites', async (req, res) => {
  try {
    const favorites = await prisma.rxFavorite.findMany({
      where: { physicianUserId: req.user.id },
      orderBy: { usageCount: 'desc' }
    });
    return res.json(favorites);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to list Rx favorites' });
  }
});

// POST /api/templates/rx-favorites
router.post('/rx-favorites', async (req, res) => {
  try {
    const { drugName, dosage, frequency, duration, instructions } = req.body;
    if (!drugName) return res.status(400).json({ error: 'drugName is required' });

    const favorite = await prisma.rxFavorite.upsert({
      where: {
        physicianUserId_drugName_dosage: { physicianUserId: req.user.id, drugName, dosage: dosage || null }
      },
      update: { frequency, duration, instructions, usageCount: { increment: 1 } },
      create: { physicianUserId: req.user.id, drugName, dosage, frequency, duration, instructions }
    });
    return res.status(201).json(favorite);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to save Rx favorite' });
  }
});

// DELETE /api/templates/rx-favorites/:id
router.delete('/rx-favorites/:id', async (req, res) => {
  try {
    await prisma.rxFavorite.deleteMany({ where: { id: req.params.id, physicianUserId: req.user.id } });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to delete Rx favorite' });
  }
});

// ── Drug & ICD Search (used across pages) ──

// GET /api/templates/drugs/search?q=metformin
router.get('/drugs/search', async (req, res) => {
  const results = searchDrugs(req.query.q, parseInt(req.query.limit) || 10);
  return res.json(results);
});

// GET /api/templates/drugs/:name/forms
router.get('/drugs/:name/forms', async (req, res) => {
  const forms = getDrugForms(req.params.name);
  return res.json(forms);
});

// GET /api/templates/icd/search?q=diabetes
router.get('/icd/search', async (req, res) => {
  const results = searchICD(req.query.q, parseInt(req.query.limit) || 10);
  return res.json(results);
});

module.exports = router;
