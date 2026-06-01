/**
 * Specialty Clubs Routes
 * Physician communities organized by medical specialty.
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

// GET /api/clubs — list all clubs (with user's membership status)
router.get('/', async (req, res) => {
  try {
    const clubs = await prisma.specialtyClub.findMany({
      include: { members: { where: { userId: req.user.id }, select: { id: true, role: true } } },
      orderBy: { memberCount: 'desc' }
    });
    return res.json(clubs.map(c => ({
      ...c,
      isMember: c.members.length > 0,
      myRole: c.members[0]?.role || null,
      members: undefined
    })));
  } catch (error) {
    return res.status(500).json({ error: 'Failed to list clubs' });
  }
});

// POST /api/clubs — create a club
router.post('/', async (req, res) => {
  try {
    const { name, specialty, description } = req.body;
    if (!name || !specialty) return res.status(400).json({ error: 'name and specialty required' });

    const club = await prisma.specialtyClub.create({
      data: { name, specialty, description, memberCount: 1 }
    });
    await prisma.clubMembership.create({
      data: { clubId: club.id, userId: req.user.id, role: 'ADMIN' }
    });
    return res.status(201).json(club);
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Club name already exists' });
    return res.status(500).json({ error: 'Failed to create club' });
  }
});

// POST /api/clubs/:id/join
router.post('/:id/join', async (req, res) => {
  try {
    await prisma.clubMembership.create({ data: { clubId: req.params.id, userId: req.user.id } });
    await prisma.specialtyClub.update({ where: { id: req.params.id }, data: { memberCount: { increment: 1 } } });
    return res.json({ success: true });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ error: 'Already a member' });
    return res.status(500).json({ error: 'Failed to join club' });
  }
});

// DELETE /api/clubs/:id/leave
router.delete('/:id/leave', async (req, res) => {
  try {
    await prisma.clubMembership.deleteMany({ where: { clubId: req.params.id, userId: req.user.id } });
    await prisma.specialtyClub.update({ where: { id: req.params.id }, data: { memberCount: { decrement: 1 } } });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to leave club' });
  }
});

module.exports = router;
