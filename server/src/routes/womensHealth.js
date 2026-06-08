/**
 * Women's Health Tracking Routes
 *
 * Period/cycle tracking, pregnancy mode, baby profiles, and vaccinations.
 * Patient-only feature (PATIENT userType).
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
// CYCLE LOGS — Period / Ovulation Tracking
// ============================================================================

// GET /api/womens-health/cycles
router.get('/cycles', async (req, res) => {
    try {
        const cycles = await prisma.cycleLog.findMany({
            where: { userId: req.user.id },
            orderBy: { startDate: 'desc' },
            take: 12
        });
        return res.json(cycles);
    } catch (error) {
        console.error('[WomensHealth] Cycles list error:', error);
        return res.status(500).json({ error: 'Failed to list cycles' });
    }
});

// POST /api/womens-health/cycles
router.post('/cycles', async (req, res) => {
    try {
        const { startDate, endDate, flowIntensity, symptoms, mood, notes } = req.body;
        if (!startDate) return res.status(400).json({ error: 'startDate is required' });

        // Calculate ovulation (approx day 14 of cycle)
        const start = new Date(startDate);
        const ovulationDate = new Date(start);
        ovulationDate.setDate(ovulationDate.getDate() + 14);
        const fertileStart = new Date(ovulationDate);
        fertileStart.setDate(fertileStart.getDate() - 5);
        const fertileEnd = new Date(ovulationDate);
        fertileEnd.setDate(fertileEnd.getDate() + 1);

        // Calculate period/cycle length from previous cycle
        const lastCycle = await prisma.cycleLog.findFirst({
            where: { userId: req.user.id },
            orderBy: { startDate: 'desc' }
        });
        const cycleLength = lastCycle
            ? Math.round((start - new Date(lastCycle.startDate)) / (1000 * 60 * 60 * 24))
            : null;
        const periodLength = endDate
            ? Math.round((new Date(endDate) - start) / (1000 * 60 * 60 * 24))
            : null;

        const cycle = await prisma.cycleLog.create({
            data: {
                userId: req.user.id,
                startDate: start,
                endDate: endDate ? new Date(endDate) : null,
                cycleLength,
                periodLength,
                flowIntensity: flowIntensity || null,
                symptoms: symptoms || null,
                mood: mood || null,
                notes: notes || null,
                ovulationDate,
                fertileWindowStart: fertileStart,
                fertileWindowEnd: fertileEnd
            }
        });
        return res.status(201).json(cycle);
    } catch (error) {
        console.error('[WomensHealth] Cycle create error:', error);
        return res.status(500).json({ error: 'Failed to log cycle' });
    }
});

// DELETE /api/womens-health/cycles/:id
router.delete('/cycles/:id', async (req, res) => {
    try {
        const cycle = await prisma.cycleLog.findUnique({ where: { id: req.params.id } });
        if (!cycle || cycle.userId !== req.user.id) return res.status(404).json({ error: 'Not found' });
        await prisma.cycleLog.delete({ where: { id: req.params.id } });
        return res.json({ message: 'Deleted' });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to delete' });
    }
});

// PUT /api/womens-health/cycles/:id — Edit existing cycle entry
router.put('/cycles/:id', async (req, res) => {
    try {
        const cycle = await prisma.cycleLog.findUnique({ where: { id: req.params.id } });
        if (!cycle || cycle.userId !== req.user.id) return res.status(404).json({ error: 'Not found' });

        const { startDate, endDate, flowIntensity, symptoms, mood, notes } = req.body;
        const data = {};
        if (startDate) data.startDate = new Date(startDate);
        if (endDate !== undefined) data.endDate = endDate ? new Date(endDate) : null;
        if (flowIntensity) data.flowIntensity = flowIntensity;
        if (symptoms !== undefined) data.symptoms = symptoms;
        if (mood) data.mood = mood;
        if (notes !== undefined) data.notes = notes;

        // Recalculate period length if dates changed
        const start = data.startDate || cycle.startDate;
        const end = data.endDate !== undefined ? data.endDate : cycle.endDate;
        if (start && end) {
            data.periodLength = Math.round((new Date(end) - new Date(start)) / (1000 * 60 * 60 * 24));
        }

        const updated = await prisma.cycleLog.update({ where: { id: req.params.id }, data });
        return res.json(updated);
    } catch (error) {
        console.error('[WomensHealth] Cycle update error:', error);
        return res.status(500).json({ error: 'Failed to update' });
    }
});


// ============================================================================
// PREGNANCY TRACKER
// ============================================================================

// GET /api/womens-health/pregnancy
router.get('/pregnancy', async (req, res) => {
    try {
        const trackers = await prisma.pregnancyTracker.findMany({
            where: { userId: req.user.id },
            orderBy: { createdAt: 'desc' }
        });
        return res.json(trackers);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to list' });
    }
});

// POST /api/womens-health/pregnancy
router.post('/pregnancy', async (req, res) => {
    try {
        const { dueDate, lastPeriodDate, notes } = req.body;
        if (!dueDate) return res.status(400).json({ error: 'dueDate is required' });

        // Estimate conception (~2 weeks after last period, or 38 weeks before due date)
        const due = new Date(dueDate);
        const conception = new Date(due);
        conception.setDate(conception.getDate() - 266); // 38 weeks

        const tracker = await prisma.pregnancyTracker.create({
            data: {
                userId: req.user.id,
                dueDate: due,
                conceptionDate: conception,
                lastPeriodDate: lastPeriodDate ? new Date(lastPeriodDate) : null,
                notes: notes || null,
                weeklyLogs: []
            }
        });
        return res.status(201).json(tracker);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to create' });
    }
});

// PUT /api/womens-health/pregnancy/:id — update weekly log
router.put('/pregnancy/:id', async (req, res) => {
    try {
        const tracker = await prisma.pregnancyTracker.findUnique({ where: { id: req.params.id } });
        if (!tracker || tracker.userId !== req.user.id) return res.status(404).json({ error: 'Not found' });

        const { weeklyLog, birthDate, birthOutcome, notes, isActive } = req.body;
        const data = {};
        if (notes !== undefined) data.notes = notes;
        if (isActive !== undefined) data.isActive = isActive;
        if (birthDate) { data.birthDate = new Date(birthDate); data.isActive = false; }
        if (birthOutcome) data.birthOutcome = birthOutcome;
        if (weeklyLog) {
            const existing = Array.isArray(tracker.weeklyLogs) ? tracker.weeklyLogs : [];
            data.weeklyLogs = [...existing, weeklyLog];
        }

        const updated = await prisma.pregnancyTracker.update({ where: { id: req.params.id }, data });
        return res.json(updated);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to update' });
    }
});

// DELETE /api/womens-health/pregnancy/:id
router.delete('/pregnancy/:id', async (req, res) => {
    try {
        const tracker = await prisma.pregnancyTracker.findUnique({ where: { id: req.params.id } });
        if (!tracker || tracker.userId !== req.user.id) return res.status(404).json({ error: 'Not found' });
        await prisma.pregnancyTracker.delete({ where: { id: req.params.id } });
        return res.json({ message: 'Deleted' });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to delete pregnancy' });
    }
});

// ============================================================================
// BABY PROFILES
// ============================================================================

// GET /api/womens-health/babies
router.get('/babies', async (req, res) => {
    try {
        const babies = await prisma.babyProfile.findMany({
            where: { userId: req.user.id },
            include: { vaccinations: { orderBy: { scheduledDate: 'asc' } } },
            orderBy: { dateOfBirth: 'desc' }
        });
        return res.json(babies);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to list' });
    }
});

// POST /api/womens-health/babies
router.post('/babies', async (req, res) => {
    try {
        const { name, dateOfBirth, gender, birthWeight, birthHeight, bloodType, notes } = req.body;
        if (!name || !dateOfBirth) return res.status(400).json({ error: 'name and dateOfBirth are required' });

        const baby = await prisma.babyProfile.create({
            data: {
                userId: req.user.id,
                name,
                dateOfBirth: new Date(dateOfBirth),
                gender: gender || null,
                birthWeight: birthWeight ? parseFloat(birthWeight) : null,
                birthHeight: birthHeight ? parseFloat(birthHeight) : null,
                bloodType: bloodType || null,
                notes: notes || null,
                growthLogs: []
            }
        });
        return res.status(201).json(baby);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to create' });
    }
});

// PUT /api/womens-health/babies/:id — add growth log
router.put('/babies/:id', async (req, res) => {
    try {
        const baby = await prisma.babyProfile.findUnique({ where: { id: req.params.id } });
        if (!baby || baby.userId !== req.user.id) return res.status(404).json({ error: 'Not found' });

        const { growthLog, name, notes } = req.body;
        const data = {};
        if (name) data.name = name;
        if (notes !== undefined) data.notes = notes;
        if (growthLog) {
            const existing = Array.isArray(baby.growthLogs) ? baby.growthLogs : [];
            data.growthLogs = [...existing, growthLog];
        }

        const updated = await prisma.babyProfile.update({
            where: { id: req.params.id }, data,
            include: { vaccinations: true }
        });
        return res.json(updated);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to update' });
    }
});

// DELETE /api/womens-health/babies/:id
router.delete('/babies/:id', async (req, res) => {
    try {
        const baby = await prisma.babyProfile.findUnique({ where: { id: req.params.id } });
        if (!baby || baby.userId !== req.user.id) return res.status(404).json({ error: 'Not found' });
        // Delete associated vaccinations first
        await prisma.vaccinationRecord.deleteMany({ where: { babyProfileId: req.params.id } });
        await prisma.babyProfile.delete({ where: { id: req.params.id } });
        return res.json({ message: 'Deleted' });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to delete baby profile' });
    }
});

// ============================================================================
// VACCINATION RECORDS
// ============================================================================

// POST /api/womens-health/vaccinations
router.post('/vaccinations', async (req, res) => {
    try {
        const { babyProfileId, vaccineName, doseNumber, scheduledDate, givenDate, administeredBy, facility, notes } = req.body;
        if (!vaccineName) return res.status(400).json({ error: 'vaccineName is required' });

        const record = await prisma.vaccinationRecord.create({
            data: {
                userId: req.user.id,
                babyProfileId: babyProfileId || null,
                vaccineName,
                doseNumber: doseNumber || 1,
                scheduledDate: scheduledDate ? new Date(scheduledDate) : null,
                givenDate: givenDate ? new Date(givenDate) : null,
                isGiven: !!givenDate,
                administeredBy: administeredBy || null,
                facility: facility || null,
                notes: notes || null
            }
        });
        return res.status(201).json(record);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to create' });
    }
});

// PUT /api/womens-health/vaccinations/:id/give
router.put('/vaccinations/:id/give', async (req, res) => {
    try {
        const record = await prisma.vaccinationRecord.findUnique({ where: { id: req.params.id } });
        if (!record || record.userId !== req.user.id) return res.status(404).json({ error: 'Not found' });

        const updated = await prisma.vaccinationRecord.update({
            where: { id: req.params.id },
            data: { isGiven: true, givenDate: new Date(), administeredBy: req.body.administeredBy || null }
        });
        return res.json(updated);
    } catch (error) {
        return res.status(500).json({ error: 'Failed to update' });
    }
});

module.exports = router;
