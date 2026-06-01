/**
 * Clinical CRM — Patient Segmentation, Campaigns, Insights
 */
const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const authCheck = (req, res, next) => {
    try {
        const h = req.headers.authorization;
        if (!h?.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        req.user = jwt.verify(h.substring(7), process.env.JWT_SECRET);
        next();
    } catch { return res.status(401).json({ error: 'Invalid token' }); }
};
router.use(authCheck);
const physicianOnly = (req, res, next) => {
    if (req.user.userType !== 'PHYSICIAN') return res.status(403).json({ error: 'Physicians only' });
    next();
};
router.use(physicianOnly);

// ============================================================================
// SEGMENTS
// ============================================================================

/** GET /api/crm/segments */
router.get('/segments', async (req, res) => {
    try {
        const segments = await prisma.patientSegment.findMany({
            where: { physicianUserId: req.user.id, isActive: true },
            orderBy: { createdAt: 'desc' },
            include: { _count: { select: { campaigns: true } } }
        });
        return res.json(segments);
    } catch (e) { console.error('[CRM] Segments list:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** POST /api/crm/segments */
router.post('/segments', async (req, res) => {
    try {
        const { name, description, filters, color } = req.body;
        if (!name || !filters) return res.status(400).json({ error: 'name and filters required' });
        const count = await resolveSegmentCount(req.user.id, filters);
        const seg = await prisma.patientSegment.create({
            data: { physicianUserId: req.user.id, name, description, filters, color, patientCount: count }
        });
        return res.status(201).json(seg);
    } catch (e) { console.error('[CRM] Segment create:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** PUT /api/crm/segments/:id */
router.put('/segments/:id', async (req, res) => {
    try {
        const seg = await prisma.patientSegment.findFirst({ where: { id: req.params.id, physicianUserId: req.user.id } });
        if (!seg) return res.status(404).json({ error: 'Not found' });
        const { name, description, filters, color } = req.body;
        const data = {};
        if (name !== undefined) data.name = name;
        if (description !== undefined) data.description = description;
        if (color !== undefined) data.color = color;
        if (filters !== undefined) {
            data.filters = filters;
            data.patientCount = await resolveSegmentCount(req.user.id, filters);
        }
        const updated = await prisma.patientSegment.update({ where: { id: seg.id }, data });
        return res.json(updated);
    } catch (e) { console.error('[CRM] Segment update:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** DELETE /api/crm/segments/:id */
router.delete('/segments/:id', async (req, res) => {
    try {
        const seg = await prisma.patientSegment.findFirst({ where: { id: req.params.id, physicianUserId: req.user.id } });
        if (!seg) return res.status(404).json({ error: 'Not found' });
        await prisma.patientSegment.update({ where: { id: seg.id }, data: { isActive: false } });
        return res.json({ message: 'Deleted' });
    } catch (e) { console.error('[CRM] Segment delete:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** GET /api/crm/segments/:id/patients — resolve filters to patients */
router.get('/segments/:id/patients', async (req, res) => {
    try {
        const seg = await prisma.patientSegment.findFirst({ where: { id: req.params.id, physicianUserId: req.user.id } });
        if (!seg) return res.status(404).json({ error: 'Not found' });
        const patients = await resolveSegmentPatients(req.user.id, seg.filters);
        return res.json(patients);
    } catch (e) { console.error('[CRM] Segment patients:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** POST /api/crm/segments/:id/refresh — recalculate count */
router.post('/segments/:id/refresh', async (req, res) => {
    try {
        const seg = await prisma.patientSegment.findFirst({ where: { id: req.params.id, physicianUserId: req.user.id } });
        if (!seg) return res.status(404).json({ error: 'Not found' });
        const count = await resolveSegmentCount(req.user.id, seg.filters);
        const updated = await prisma.patientSegment.update({ where: { id: seg.id }, data: { patientCount: count } });
        return res.json(updated);
    } catch (e) { console.error('[CRM] Segment refresh:', e); return res.status(500).json({ error: 'Failed' }); }
});

// ============================================================================
// SEGMENT RESOLUTION ENGINE
// ============================================================================

async function resolveSegmentPatients(physicianUserId, filters) {
    const f = typeof filters === 'string' ? JSON.parse(filters) : filters;
    const where = { physicianUserId, isActive: true };
    const andClauses = [];

    if (f.conditions?.length) {
        andClauses.push({ chronicConditions: { hasSome: f.conditions } });
    }
    if (f.gender) {
        andClauses.push({ gender: f.gender });
    }
    if (f.lastVisitBefore) {
        andClauses.push({ OR: [{ lastVisitDate: { lt: new Date(f.lastVisitBefore) } }, { lastVisitDate: null }] });
    }
    if (f.lastVisitAfter) {
        andClauses.push({ lastVisitDate: { gte: new Date(f.lastVisitAfter) } });
    }
    if (f.ageMin || f.ageMax) {
        const now = new Date();
        if (f.ageMax) {
            const minDob = new Date(now.getFullYear() - f.ageMax - 1, now.getMonth(), now.getDate());
            andClauses.push({ dateOfBirth: { gte: minDob } });
        }
        if (f.ageMin) {
            const maxDob = new Date(now.getFullYear() - f.ageMin, now.getMonth(), now.getDate());
            andClauses.push({ dateOfBirth: { lte: maxDob } });
        }
    }

    if (andClauses.length) where.AND = andClauses;

    const clinicPatients = await prisma.clinicPatient.findMany({
        where,
        select: { id: true, name: true, phone: true, email: true, gender: true, dateOfBirth: true, chronicConditions: true, lastVisitDate: true, linkedUserId: true },
        orderBy: { name: 'asc' },
        take: 500
    });

    // Also check tags if filter has tags
    let results = clinicPatients;
    if (f.tags?.length) {
        const taggedIds = await prisma.patientTag.findMany({
            where: { physicianUserId, tag: { in: f.tags } },
            select: { clinicPatientId: true }
        });
        const taggedSet = new Set(taggedIds.map(t => t.clinicPatientId).filter(Boolean));
        results = clinicPatients.filter(p => taggedSet.has(p.id));
    }

    return results.map(p => ({
        ...p,
        source: 'clinic',
        age: p.dateOfBirth ? Math.floor((new Date() - new Date(p.dateOfBirth)) / (365.25 * 24 * 60 * 60 * 1000)) : null
    }));
}

async function resolveSegmentCount(physicianUserId, filters) {
    const patients = await resolveSegmentPatients(physicianUserId, filters);
    return patients.length;
}

// ============================================================================
// CAMPAIGNS
// ============================================================================

/** GET /api/crm/campaigns */
router.get('/campaigns', async (req, res) => {
    try {
        const campaigns = await prisma.campaign.findMany({
            where: { physicianUserId: req.user.id },
            include: { segment: { select: { name: true, color: true } }, _count: { select: { deliveries: true } } },
            orderBy: { createdAt: 'desc' }
        });
        return res.json(campaigns);
    } catch (e) { console.error('[CRM] Campaigns list:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** POST /api/crm/campaigns */
router.post('/campaigns', async (req, res) => {
    try {
        const { name, segmentId, channel, messageTemplate } = req.body;
        if (!name || !messageTemplate) return res.status(400).json({ error: 'name and messageTemplate required' });
        if (segmentId) {
            const seg = await prisma.patientSegment.findFirst({ where: { id: segmentId, physicianUserId: req.user.id } });
            if (!seg) return res.status(404).json({ error: 'Segment not found' });
        }
        const campaign = await prisma.campaign.create({
            data: { physicianUserId: req.user.id, name, segmentId: segmentId || null, channel: channel || 'IN_APP', messageTemplate, status: 'DRAFT' }
        });
        return res.status(201).json(campaign);
    } catch (e) { console.error('[CRM] Campaign create:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** PUT /api/crm/campaigns/:id */
router.put('/campaigns/:id', async (req, res) => {
    try {
        const camp = await prisma.campaign.findFirst({ where: { id: req.params.id, physicianUserId: req.user.id } });
        if (!camp) return res.status(404).json({ error: 'Not found' });
        if (camp.status !== 'DRAFT') return res.status(400).json({ error: 'Can only edit DRAFT campaigns' });
        const { name, segmentId, channel, messageTemplate } = req.body;
        const data = {};
        if (name !== undefined) data.name = name;
        if (segmentId !== undefined) data.segmentId = segmentId;
        if (channel !== undefined) data.channel = channel;
        if (messageTemplate !== undefined) data.messageTemplate = messageTemplate;
        const updated = await prisma.campaign.update({ where: { id: camp.id }, data });
        return res.json(updated);
    } catch (e) { console.error('[CRM] Campaign update:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** POST /api/crm/campaigns/:id/send — send immediately */
router.post('/campaigns/:id/send', async (req, res) => {
    try {
        const camp = await prisma.campaign.findFirst({
            where: { id: req.params.id, physicianUserId: req.user.id },
            include: { segment: true }
        });
        if (!camp) return res.status(404).json({ error: 'Not found' });
        if (camp.status !== 'DRAFT' && camp.status !== 'SCHEDULED') return res.status(400).json({ error: 'Campaign already sent or cancelled' });

        // Resolve patients
        let patients = [];
        if (camp.segment) {
            patients = await resolveSegmentPatients(req.user.id, camp.segment.filters);
        }
        if (!patients.length) return res.status(400).json({ error: 'No patients match this segment' });

        // Create deliveries + send in-app notifications
        const deliveries = [];
        for (const p of patients) {
            const message = camp.messageTemplate.replace(/\{\{patientName\}\}/g, p.name || 'Patient');
            const delivery = await prisma.campaignDelivery.create({
                data: {
                    campaignId: camp.id,
                    clinicPatientId: p.id,
                    patientUserId: p.linkedUserId || null,
                    patientName: p.name,
                    status: 'SENT',
                    sentAt: new Date()
                }
            });
            deliveries.push(delivery);

            // Send in-app notification if patient has a linked account
            if (p.linkedUserId) {
                try {
                    const { createNotification } = require('../services/notificationService');
                    await createNotification({
                        userId: p.linkedUserId,
                        type: 'CAMPAIGN_MESSAGE',
                        title: camp.name,
                        message,
                        data: { campaignId: camp.id }
                    });
                } catch (e) { console.error('[CRM] Notification error:', e.message); }
            }
        }

        // Update campaign status
        const updated = await prisma.campaign.update({
            where: { id: camp.id },
            data: {
                status: 'COMPLETED',
                sentAt: new Date(),
                recipientCount: deliveries.length,
                deliveredCount: deliveries.filter(d => d.status === 'SENT').length
            }
        });

        return res.json({ ...updated, deliveriesCreated: deliveries.length });
    } catch (e) { console.error('[CRM] Campaign send:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** POST /api/crm/campaigns/:id/cancel */
router.post('/campaigns/:id/cancel', async (req, res) => {
    try {
        const camp = await prisma.campaign.findFirst({ where: { id: req.params.id, physicianUserId: req.user.id } });
        if (!camp) return res.status(404).json({ error: 'Not found' });
        if (camp.status === 'COMPLETED') return res.status(400).json({ error: 'Already completed' });
        const updated = await prisma.campaign.update({ where: { id: camp.id }, data: { status: 'CANCELLED' } });
        return res.json(updated);
    } catch (e) { console.error('[CRM] Campaign cancel:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** GET /api/crm/campaigns/:id/deliveries */
router.get('/campaigns/:id/deliveries', async (req, res) => {
    try {
        const camp = await prisma.campaign.findFirst({ where: { id: req.params.id, physicianUserId: req.user.id } });
        if (!camp) return res.status(404).json({ error: 'Not found' });
        const deliveries = await prisma.campaignDelivery.findMany({
            where: { campaignId: camp.id },
            orderBy: { createdAt: 'desc' }
        });
        return res.json(deliveries);
    } catch (e) { console.error('[CRM] Deliveries:', e); return res.status(500).json({ error: 'Failed' }); }
});

// ============================================================================
// INSIGHTS / DASHBOARD
// ============================================================================

/** GET /api/crm/overview */
router.get('/overview', async (req, res) => {
    try {
        const uid = req.user.id;
        const [totalPatients, totalSegments, activeCampaigns, completedCampaigns, inactivePatients] = await Promise.all([
            prisma.clinicPatient.count({ where: { physicianUserId: uid, isActive: true } }),
            prisma.patientSegment.count({ where: { physicianUserId: uid, isActive: true } }),
            prisma.campaign.count({ where: { physicianUserId: uid, status: { in: ['DRAFT', 'SCHEDULED'] } } }),
            prisma.campaign.count({ where: { physicianUserId: uid, status: 'COMPLETED' } }),
            getInactiveCount(uid)
        ]);
        return res.json({ totalPatients, totalSegments, activeCampaigns, completedCampaigns, inactivePatients });
    } catch (e) { console.error('[CRM] Overview:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** GET /api/crm/inactive-patients?days=90 */
router.get('/inactive-patients', async (req, res) => {
    try {
        const days = parseInt(req.query.days) || 90;
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - days);
        const patients = await prisma.clinicPatient.findMany({
            where: {
                physicianUserId: req.user.id,
                isActive: true,
                OR: [{ lastVisitDate: { lt: cutoff } }, { lastVisitDate: null }]
            },
            select: { id: true, name: true, phone: true, lastVisitDate: true, chronicConditions: true },
            orderBy: { lastVisitDate: 'asc' },
            take: 50
        });
        const enriched = patients.map(p => ({
            ...p,
            daysSinceVisit: p.lastVisitDate ? Math.floor((new Date() - new Date(p.lastVisitDate)) / (1000 * 60 * 60 * 24)) : null
        }));
        return res.json(enriched);
    } catch (e) { console.error('[CRM] Inactive:', e); return res.status(500).json({ error: 'Failed' }); }
});

/** GET /api/crm/growth?months=6 */
router.get('/growth', async (req, res) => {
    try {
        const months = parseInt(req.query.months) || 6;
        const result = [];
        for (let i = months - 1; i >= 0; i--) {
            const start = new Date();
            start.setMonth(start.getMonth() - i, 1);
            start.setHours(0, 0, 0, 0);
            const end = new Date(start);
            end.setMonth(end.getMonth() + 1);
            const count = await prisma.clinicPatient.count({
                where: { physicianUserId: req.user.id, createdAt: { gte: start, lt: end } }
            });
            result.push({
                month: start.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
                count
            });
        }
        return res.json(result);
    } catch (e) { console.error('[CRM] Growth:', e); return res.status(500).json({ error: 'Failed' }); }
});

async function getInactiveCount(physicianUserId) {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 90);
    return prisma.clinicPatient.count({
        where: {
            physicianUserId,
            isActive: true,
            OR: [{ lastVisitDate: { lt: cutoff } }, { lastVisitDate: null }]
        }
    });
}

module.exports = router;
