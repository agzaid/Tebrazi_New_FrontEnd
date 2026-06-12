/**
 * Clinic Analytics Routes
 *
 * Dashboard stats for physicians: visit counts, patient counts,
 * prescription counts, recent activity, and time-series data.
 *
 * All endpoints accept optional query params:
 *   ?from=YYYY-MM-DD  — start of date range (default: 6 months ago)
 *   ?to=YYYY-MM-DD    — end of date range (default: today)
 *   ?clinicId=<id>    — filter to a specific clinic (default: all clinics)
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// ============================================================================
// AUTH MIDDLEWARE (physician only)
// ============================================================================

const authCheck = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }
        const token = authHeader.substring(7);
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        if (req.user.userType !== 'PHYSICIAN') {
            return res.status(403).json({ error: 'Physician access only' });
        }
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
    }
};

router.use(authCheck);

// Load physician profile once per request — avoids 8+ duplicate lookups
const loadPhysician = async (req, res, next) => {
    try {
        req.physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        next();
    } catch (error) {
        return res.status(500).json({ error: 'Failed to load physician profile' });
    }
};
router.use(loadPhysician);

// ============================================================================
// SHARED HELPERS
// ============================================================================

/**
 * Parse date range from query params.
 * Defaults: from = 6 months ago, to = now.
 */
function parseDateRange(query) {
    const to = query.to ? new Date(query.to) : new Date();
    to.setHours(23, 59, 59, 999);

    let from;
    if (query.from) {
        from = new Date(query.from);
    } else {
        from = new Date(to);
        from.setMonth(from.getMonth() - 6);
    }
    from.setHours(0, 0, 0, 0);

    // Also compute "previous period" of same length for trend deltas
    const rangeLengthMs = to - from;
    const prevTo = new Date(from.getTime() - 1);
    const prevFrom = new Date(prevTo.getTime() - rangeLengthMs);

    return { from, to, prevFrom, prevTo };
}

/**
 * Build a visit where clause with optional clinic filter and date range.
 */
function visitWhere(physicianId, from, to, clinicId) {
    return {
        physicianId,
        visitDate: { gte: from, lte: to },
        ...(clinicId ? { clinicId } : {})
    };
}

// ============================================================================
// OVERVIEW STATS
// ============================================================================

/**
 * GET /api/analytics/overview
 * Returns aggregate counts + trend deltas for the physician's practice.
 */
router.get('/overview', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json({
            totalVisits: 0, monthVisits: 0, weekVisits: 0, todayVisits: 0,
            totalPatients: 0, totalPrescriptions: 0, totalClinics: 0,
            completionRate: 0, inProgressVisits: 0,
            delta: {}
        });

        const { from, to, prevFrom, prevTo } = parseDateRange(req.query);
        const { clinicId } = req.query;

        const now = new Date();
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - now.getDay());
        startOfWeek.setHours(0, 0, 0, 0);

        const baseWhere = { physicianId: physician.id, ...(clinicId ? { clinicId } : {}) };
        const rangeWhere = { ...baseWhere, visitDate: { gte: from, lte: to } };

        const [
            totalVisitsAllTime, completedVisits, inProgressVisits,
            monthVisits, weekVisits, todayVisits,
            totalPatients, totalPrescriptions, totalClinics,
            // Current period
            rangeVisits, rangeCompletedVisits,
            // Previous period for deltas
            prevTotalVisits, prevCompletedVisits
        ] = await Promise.all([
            prisma.visit.count({ where: baseWhere }),
            prisma.visit.count({ where: { ...baseWhere, status: 'COMPLETED' } }),
            prisma.visit.count({ where: { ...baseWhere, status: 'IN_PROGRESS' } }),
            prisma.visit.count({ where: { ...baseWhere, visitDate: { gte: startOfMonth } } }),
            prisma.visit.count({ where: { ...baseWhere, visitDate: { gte: startOfWeek } } }),
            prisma.visit.count({ where: { ...baseWhere, visitDate: { gte: startOfToday } } }),
            prisma.doctorPatientConnection.count({ where: { physicianUserId: userId, status: 'ACCEPTED' } }),
            prisma.prescription.count({ where: { physicianId: physician.id } }),
            prisma.clinic.count({ where: { physicianId: physician.id } }),
            // Current period
            prisma.visit.count({ where: rangeWhere }),
            prisma.visit.count({ where: { ...rangeWhere, status: 'COMPLETED' } }),
            // Previous period
            prisma.visit.count({ where: { ...baseWhere, visitDate: { gte: prevFrom, lte: prevTo } } }),
            prisma.visit.count({ where: { ...baseWhere, visitDate: { gte: prevFrom, lte: prevTo }, status: 'COMPLETED' } }),
        ]);

        // Delta helpers
        const pct = (curr, prev) => prev === 0 ? null : Math.round(((curr - prev) / prev) * 100);
        const rangeCompletionRate = rangeVisits > 0 ? Math.round((rangeCompletedVisits / rangeVisits) * 100) : 0;
        const prevCompletionRate = prevTotalVisits > 0 ? Math.round((prevCompletedVisits / prevTotalVisits) * 100) : 0;

        return res.json({
            totalVisits: rangeVisits, monthVisits, weekVisits, todayVisits,
            completedVisits: rangeCompletedVisits, inProgressVisits,
            totalPatients, totalPrescriptions, totalClinics,
            completionRate: rangeCompletionRate,
            rangeVisits,
            delta: {
                visits: pct(rangeVisits, prevTotalVisits),
                completionRate: pct(rangeCompletionRate, prevCompletionRate)
            }
        });
    } catch (error) {
        console.error('[Analytics] Overview error:', error);
        return res.status(500).json({ error: 'Failed to load analytics' });
    }
});

// ============================================================================
// VISITS BY MONTH (time series)  — FIXED: 1 query instead of N+1
// ============================================================================

/**
 * GET /api/analytics/visits-by-month
 * Returns visit counts bucketed by month for the selected date range.
 */
router.get('/visits-by-month', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json([]);

        const { from, to } = parseDateRange(req.query);
        const { clinicId } = req.query;

        // Single query — fetch all visit dates in range, bucket in JS
        const visits = await prisma.visit.findMany({
            where: visitWhere(physician.id, from, to, clinicId),
            select: { visitDate: true }
        });

        // Build month buckets from the range
        const buckets = {};
        const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
        const endMonth = new Date(to.getFullYear(), to.getMonth(), 1);
        while (cursor <= endMonth) {
            const key = `${cursor.getFullYear()}-${cursor.getMonth()}`;
            const label = cursor.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            buckets[key] = { month: label, visits: 0 };
            cursor.setMonth(cursor.getMonth() + 1);
        }

        // Fill counts
        visits.forEach(v => {
            const d = new Date(v.visitDate);
            const key = `${d.getFullYear()}-${d.getMonth()}`;
            if (buckets[key]) buckets[key].visits++;
        });

        return res.json(Object.values(buckets));
    } catch (error) {
        console.error('[Analytics] Visits by month error:', error);
        return res.status(500).json({ error: 'Failed to load visit trends' });
    }
});

// ============================================================================
// TOP DIAGNOSES — FIXED: uses ICD diagnosisCodes, fallback to chiefComplaint
// ============================================================================

/**
 * GET /api/analytics/top-diagnoses
 * Returns top 10 most common ICD diagnoses. Falls back to chiefComplaint
 * for visits that do not have structured diagnosis codes.
 */
router.get('/top-diagnoses', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json([]);

        const { from, to } = parseDateRange(req.query);
        const { clinicId } = req.query;

        const visits = await prisma.visit.findMany({
            where: visitWhere(physician.id, from, to, clinicId),
            select: { diagnosisCodes: true, chiefComplaint: true },
            orderBy: { visitDate: 'desc' },
            take: 500
        });

        const counts = {};
        visits.forEach(v => {
            const codes = Array.isArray(v.diagnosisCodes) && v.diagnosisCodes.length > 0
                ? v.diagnosisCodes
                : v.chiefComplaint
                    ? [{ description: v.chiefComplaint.trim().toLowerCase() }]
                    : [];

            codes.forEach(c => {
                const label = c.code
                    ? `${c.code} — ${c.description || c.code}`
                    : (c.description || '').trim().toLowerCase();
                if (label) counts[label] = (counts[label] || 0) + 1;
            });
        });

        const sorted = Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([diagnosis, count]) => ({ diagnosis, count }));

        return res.json(sorted);
    } catch (error) {
        console.error('[Analytics] Top diagnoses error:', error);
        return res.status(500).json({ error: 'Failed to load diagnoses' });
    }
});

// ============================================================================
// RECENT ACTIVITY — FIXED: JOIN user in single query (no N+1)
// ============================================================================

/**
 * GET /api/analytics/recent-activity
 * Returns the 10 most recent visits with basic info.
 */
router.get('/recent-activity', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json([]);

        const { from, to } = parseDateRange(req.query);
        const { clinicId } = req.query;

        // Single query with JOINs — no per-visit user lookups
        const visits = await prisma.visit.findMany({
            where: visitWhere(physician.id, from, to, clinicId),
            include: {
                clinic: { select: { name: true } },
                subprofile: { select: { name: true } },
                clinicPatient: { select: { name: true } }
            },
            orderBy: { visitDate: 'desc' },
            take: 20
        });

        // Batch-fetch patient display names (single query)
        const patientIds = [...new Set(visits.map(v => v.patientUserId).filter(Boolean))];
        const patients = patientIds.length > 0
            ? await prisma.user.findMany({
                where: { id: { in: patientIds } },
                select: { id: true, displayName: true }
            })
            : [];
        const patientMap = Object.fromEntries(patients.map(p => [p.id, p.displayName]));

        const enriched = visits.map(v => ({
            id: v.id,
            chiefComplaint: v.chiefComplaint,
            status: v.status,
            visitDate: v.visitDate,
            clinicName: v.clinic?.name,
            patientName: v.clinicPatient?.name || patientMap[v.patientUserId] || 'Unknown',
            subprofileName: v.subprofile?.name
        }));

        return res.json(enriched);
    } catch (error) {
        console.error('[Analytics] Recent activity error:', error);
        return res.status(500).json({ error: 'Failed to load activity' });
    }
});

// ============================================================================
// PATIENT DEMOGRAPHICS (J3)
// ============================================================================

/**
 * GET /api/analytics/demographics
 * Age distribution, gender, blood type from connected patients.
 * Accepts optional ?from=&to=&clinicId= to filter to patients seen in that period/clinic.
 */
router.get('/demographics', async (req, res) => {
    try {
        const userId = req.user.id;
        const { from, to, clinicId } = req.query;

        let patientIds;

        if (clinicId || (from && to)) {
            // Filter to patients who had visits in the specified period/clinic
            const physician = req.physician;
            if (!physician) return res.json({ ageBuckets: [], genderDist: {}, bloodTypes: {}, total: 0 });

            const visitWhere = { physicianId: physician.id };
            if (from && to) visitWhere.visitDate = { gte: new Date(from), lte: new Date(to) };
            if (clinicId) visitWhere.clinicId = clinicId;

            const visits = await prisma.visit.findMany({
                where: visitWhere,
                select: { patientUserId: true },
                distinct: ['patientUserId']
            });
            patientIds = visits.map(v => v.patientUserId).filter(Boolean);
        } else {
            // Default: all connected patients
            const connections = await prisma.doctorPatientConnection.findMany({
                where: { physicianUserId: userId, status: 'ACCEPTED' },
                select: { patientUserId: true }
            });
            patientIds = connections.map(c => c.patientUserId);
        }

        if (patientIds.length === 0) return res.json({ ageBuckets: [], genderDist: {}, bloodTypes: {}, total: 0 });

        const profiles = await prisma.patientProfile.findMany({
            where: { userId: { in: patientIds } },
            select: { dateOfBirth: true, gender: true, bloodType: true }
        });

        // Age distribution
        const now = new Date();
        const buckets = { '0–17': 0, '18–30': 0, '31–45': 0, '46–60': 0, '61+': 0, 'Unknown': 0 };
        profiles.forEach(p => {
            if (!p.dateOfBirth) { buckets['Unknown']++; return; }
            const age = Math.floor((now - new Date(p.dateOfBirth)) / (365.25 * 24 * 60 * 60 * 1000));
            if (age <= 17) buckets['0–17']++;
            else if (age <= 30) buckets['18–30']++;
            else if (age <= 45) buckets['31–45']++;
            else if (age <= 60) buckets['46–60']++;
            else buckets['61+']++;
        });
        const ageBuckets = Object.entries(buckets)
            .filter(([, v]) => v > 0)
            .map(([label, count]) => ({ label, count }));

        // Gender distribution
        const genderDist = {};
        profiles.forEach(p => {
            const g = p.gender || 'UNKNOWN';
            genderDist[g] = (genderDist[g] || 0) + 1;
        });

        // Blood type distribution
        const bloodTypes = {};
        profiles.forEach(p => {
            if (p.bloodType) bloodTypes[p.bloodType] = (bloodTypes[p.bloodType] || 0) + 1;
        });

        return res.json({ ageBuckets, genderDist, bloodTypes, total: profiles.length });
    } catch (error) {
        console.error('[Analytics] Demographics error:', error);
        return res.status(500).json({ error: 'Failed to load demographics' });
    }
});

// ============================================================================
// PRESCRIPTION ANALYTICS (J6)
// ============================================================================

/**
 * GET /api/analytics/prescription-stats
 * Top medications, monthly trend, status distribution.
 */
router.get('/prescription-stats', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json({ topMedications: [], byMonth: [], statusDist: {}, total: 0 });

        const { from, to } = parseDateRange(req.query);
        const { clinicId } = req.query;

        const prescriptions = await prisma.prescription.findMany({
            where: {
                physicianId: physician.id,
                createdAt: { gte: from, lte: to },
                ...(clinicId ? { visit: { clinicId } } : {})
            },
            select: { medications: true, status: true, createdAt: true }
        });

        // Top medications
        const medCounts = {};
        prescriptions.forEach(rx => {
            const meds = Array.isArray(rx.medications) ? rx.medications : [];
            meds.forEach(m => {
                const name = (m.drugName || m.name || 'Unknown').trim();
                if (name) medCounts[name] = (medCounts[name] || 0) + 1;
            });
        });
        const topMedications = Object.entries(medCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([name, count]) => ({ name, count }));

        // Prescriptions by month — bucket in JS (single query)
        const buckets = {};
        const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
        const endMonth = new Date(to.getFullYear(), to.getMonth(), 1);
        while (cursor <= endMonth) {
            const key = `${cursor.getFullYear()}-${cursor.getMonth()}`;
            const label = cursor.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            buckets[key] = { month: label, count: 0 };
            cursor.setMonth(cursor.getMonth() + 1);
        }
        prescriptions.forEach(rx => {
            const d = new Date(rx.createdAt);
            const key = `${d.getFullYear()}-${d.getMonth()}`;
            if (buckets[key]) buckets[key].count++;
        });
        const byMonth = Object.values(buckets);

        // Status distribution
        const statusDist = {};
        prescriptions.forEach(rx => {
            statusDist[rx.status] = (statusDist[rx.status] || 0) + 1;
        });

        return res.json({ topMedications, byMonth, statusDist, total: prescriptions.length });
    } catch (error) {
        console.error('[Analytics] Prescription stats error:', error);
        return res.status(500).json({ error: 'Failed to load prescription stats' });
    }
});

// ============================================================================
// APPOINTMENTS ANALYTICS (NEW)
// ============================================================================

/**
 * GET /api/analytics/appointments
 * No-show rate, cancellation rate, peak hours, peak days, monthly trend.
 */
router.get('/appointments', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json({
            total: 0, confirmed: 0, completed: 0, noShow: 0, cancelled: 0,
            noShowRate: 0, completionRate: 0,
            peakDays: [], peakHours: [], byMonth: [], upcoming: { total: 0, confirmed: 0, pending: 0 }
        });

        const { from, to } = parseDateRange(req.query);
        const { clinicId } = req.query;

        // Historical appointments within the selected period
        const appointments = await prisma.appointment.findMany({
            where: {
                physicianId: physician.id,
                appointmentDate: { gte: from, lte: to },
                ...(clinicId ? { clinicId } : {})
            },
            select: {
                status: true,
                appointmentDate: true,
                startTime: true,
                createdAt: true
            }
        });

        // Upcoming appointments (next 30 days from now, regardless of period filter)
        const now = new Date();
        const futureEnd = new Date(now); futureEnd.setDate(futureEnd.getDate() + 30); futureEnd.setHours(23, 59, 59, 999);
        const upcomingAppts = await prisma.appointment.findMany({
            where: {
                physicianId: physician.id,
                appointmentDate: { gte: now, lte: futureEnd },
                status: { in: ['PENDING', 'CONFIRMED'] },
                ...(clinicId ? { clinicId } : {})
            },
            select: { status: true, appointmentDate: true, startTime: true }
        });

        const total = appointments.length;
        const statusCounts = { PENDING: 0, CONFIRMED: 0, COMPLETED: 0, NO_SHOW: 0, CANCELLED: 0 };
        appointments.forEach(a => {
            if (statusCounts[a.status] !== undefined) statusCounts[a.status]++;
        });

        // Peak days (0 = Sunday … 6 = Saturday)
        const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        const dayCounts = [0, 0, 0, 0, 0, 0, 0];
        appointments.forEach(a => {
            const day = new Date(a.appointmentDate).getDay();
            dayCounts[day]++;
        });
        const peakDays = DAY_NAMES.map((day, i) => ({ day, count: dayCounts[i] }))
            .filter(d => d.count > 0)
            .sort((a, b) => b.count - a.count);

        // Peak hours — bucket by hour of startTime ("09:30" → 9)
        const hourCounts = {};
        appointments.forEach(a => {
            if (!a.startTime) return;
            const hour = a.startTime.split(':')[0];
            const label = `${hour}:00`;
            hourCounts[label] = (hourCounts[label] || 0) + 1;
        });
        const peakHours = Object.entries(hourCounts)
            .map(([hour, count]) => ({ hour, count }))
            .sort((a, b) => b.count - a.count)
            .slice(0, 8);

        // Monthly trend — bucket in JS (extend range to include future months if upcoming exist)
        const buckets = {};
        const monthEnd = upcomingAppts.length > 0
            ? new Date(Math.max(to.getTime(), futureEnd.getTime()))
            : to;
        const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
        const endMonth = new Date(monthEnd.getFullYear(), monthEnd.getMonth(), 1);
        while (cursor <= endMonth) {
            const key = `${cursor.getFullYear()}-${cursor.getMonth()}`;
            const label = cursor.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            buckets[key] = { month: label, count: 0 };
            cursor.setMonth(cursor.getMonth() + 1);
        }
        // Count both historical and upcoming in the monthly trend
        [...appointments, ...upcomingAppts].forEach(a => {
            const d = new Date(a.appointmentDate);
            const key = `${d.getFullYear()}-${d.getMonth()}`;
            if (buckets[key]) buckets[key].count++;
        });

        const noShowRate = total > 0
            ? Math.round((statusCounts.NO_SHOW / total) * 100 * 10) / 10
            : 0;
        const completionRate = total > 0
            ? Math.round((statusCounts.COMPLETED / total) * 100 * 10) / 10
            : 0;
        const cancellationRate = total > 0
            ? Math.round((statusCounts.CANCELLED / total) * 100 * 10) / 10
            : 0;

        // Upcoming summary
        const upcomingConfirmed = upcomingAppts.filter(a => a.status === 'CONFIRMED').length;
        const upcomingPending = upcomingAppts.filter(a => a.status === 'PENDING').length;

        return res.json({
            total,
            pending: statusCounts.PENDING,
            confirmed: statusCounts.CONFIRMED,
            completed: statusCounts.COMPLETED,
            noShow: statusCounts.NO_SHOW,
            cancelled: statusCounts.CANCELLED,
            noShowRate,
            completionRate,
            cancellationRate,
            peakDays,
            peakHours,
            byMonth: Object.values(buckets),
            upcoming: {
                total: upcomingAppts.length,
                confirmed: upcomingConfirmed,
                pending: upcomingPending,
            }
        });
    } catch (error) {
        console.error('[Analytics] Appointments error:', error);
        return res.status(500).json({ error: 'Failed to load appointment analytics' });
    }
});

// ============================================================================
// INVESTIGATIONS ANALYTICS (C1)
// ============================================================================

/**
 * GET /api/analytics/investigations
 * Type breakdown, status distribution, monthly trend, completion rate.
 */
router.get('/investigations', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json({ total: 0, completed: 0, completionRate: 0, byType: [], byStatus: {}, byMonth: [] });

        const { from, to } = parseDateRange(req.query);
        const { clinicId } = req.query;

        // Get visit IDs for this physician in range
        const visits = await prisma.visit.findMany({
            where: visitWhere(physician.id, from, to, clinicId),
            select: { id: true }
        });
        const visitIds = visits.map(v => v.id);
        if (visitIds.length === 0) return res.json({ total: 0, completed: 0, completionRate: 0, byType: [], byStatus: {}, byMonth: [] });

        const investigations = await prisma.investigation.findMany({
            where: { visitId: { in: visitIds } },
            select: { type: true, name: true, status: true, requestedAt: true, completedAt: true }
        });

        const total = investigations.length;
        const completed = investigations.filter(i => i.status === 'COMPLETED').length;

        // By type
        const typeCounts = {};
        investigations.forEach(i => {
            const t = i.type || 'Other';
            typeCounts[t] = (typeCounts[t] || 0) + 1;
        });
        const byType = Object.entries(typeCounts)
            .sort((a, b) => b[1] - a[1])
            .map(([type, count]) => ({ type, count }));

        // By status
        const byStatus = {};
        investigations.forEach(i => { byStatus[i.status] = (byStatus[i.status] || 0) + 1; });

        // Monthly trend (bucket by requestedAt)
        const buckets = {};
        const cursor = new Date(from.getFullYear(), from.getMonth(), 1);
        const endMonth = new Date(to.getFullYear(), to.getMonth(), 1);
        while (cursor <= endMonth) {
            const key = `${cursor.getFullYear()}-${cursor.getMonth()}`;
            const label = cursor.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            buckets[key] = { month: label, count: 0 };
            cursor.setMonth(cursor.getMonth() + 1);
        }
        investigations.forEach(i => {
            const d = new Date(i.requestedAt);
            const key = `${d.getFullYear()}-${d.getMonth()}`;
            if (buckets[key]) buckets[key].count++;
        });

        return res.json({
            total, completed,
            completionRate: total > 0 ? Math.round((completed / total) * 100) : 0,
            byType, byStatus, byMonth: Object.values(buckets)
        });
    } catch (error) {
        console.error('[Analytics] Investigations error:', error);
        return res.status(500).json({ error: 'Failed to load investigation analytics' });
    }
});

// ============================================================================
// CONDITIONS PREVALENCE (C2)
// ============================================================================

/**
 * GET /api/analytics/conditions
 * Top ICD-coded diagnoses across the physician's visit history.
 * Used for the Demographics tab conditions breakdown.
 */
router.get('/conditions', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json([]);

        const { from, to } = parseDateRange(req.query);
        const { clinicId } = req.query;

        const visits = await prisma.visit.findMany({
            where: visitWhere(physician.id, from, to, clinicId),
            select: { diagnosisCodes: true, patientUserId: true }
        });

        // Count unique patients per ICD code
        const codePatients = {}; // code → Set of patientUserIds
        visits.forEach(v => {
            const codes = Array.isArray(v.diagnosisCodes) ? v.diagnosisCodes : [];
            codes.forEach(c => {
                const key = c.code ? `${c.code} — ${c.description || c.code}` : null;
                if (!key) return;
                if (!codePatients[key]) codePatients[key] = new Set();
                codePatients[key].add(v.patientUserId);
            });
        });

        const result = Object.entries(codePatients)
            .map(([label, patients]) => ({ label, patientCount: patients.size, visitCount: 0 }))
            .sort((a, b) => b.patientCount - a.patientCount)
            .slice(0, 10);

        // Also count visits per condition
        visits.forEach(v => {
            const codes = Array.isArray(v.diagnosisCodes) ? v.diagnosisCodes : [];
            codes.forEach(c => {
                const key = c.code ? `${c.code} — ${c.description || c.code}` : null;
                if (!key) return;
                const entry = result.find(r => r.label === key);
                if (entry) entry.visitCount++;
            });
        });

        return res.json(result);
    } catch (error) {
        console.error('[Analytics] Conditions error:', error);
        return res.status(500).json({ error: 'Failed to load conditions' });
    }
});


// ============================================================================
// VISITS BY DAY (C1 — 7-day sparkline)
// ============================================================================

/**
 * GET /api/analytics/visits-by-day
 * Returns daily visit counts for the last 7 days for the sparkline widget.
 */
router.get('/visits-by-day', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = req.physician;
        if (!physician) return res.json([]);

        const today = new Date(); today.setHours(23, 59, 59, 999);
        const sevenDaysAgo = new Date(); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6); sevenDaysAgo.setHours(0, 0, 0, 0);

        const visits = await prisma.visit.findMany({
            where: { physicianId: physician.id, visitDate: { gte: sevenDaysAgo, lte: today } },
            select: { visitDate: true }
        });

        // Build 7-day bucket
        const days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date(); d.setDate(d.getDate() - i); d.setHours(0, 0, 0, 0);
            days.push({
                day: d.toLocaleDateString('en-US', { weekday: 'short' }),
                date: d.toISOString().split('T')[0],
                count: 0
            });
        }
        visits.forEach(v => {
            const key = new Date(v.visitDate).toISOString().split('T')[0];
            const bucket = days.find(d => d.date === key);
            if (bucket) bucket.count++;
        });

        return res.json(days);
    } catch (error) {
        console.error('[Analytics] Visits-by-day error:', error);
        return res.status(500).json({ error: 'Failed to load daily visits' });
    }
});

// ============================================================================
// SCRATCHPAD (C3 — DB-backed physician notes)
// ============================================================================

/**
 * GET /api/analytics/scratchpad
 * Returns the physician's scratchpad notes.
 */
router.get('/scratchpad', async (req, res) => {
    try {
        return res.json({ notes: req.physician?.scratchpadNotes || '' });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to load scratchpad' });
    }
});

/**
 * PUT /api/analytics/scratchpad
 * Body: { notes: string }
 */
router.put('/scratchpad', async (req, res) => {
    try {
        const { notes } = req.body;
        const physician = req.physician;
        if (!physician) return res.status(404).json({ error: 'Profile not found' });
        await prisma.physicianProfile.update({
            where: { userId: req.user.id },
            data: { scratchpadNotes: notes || null }
        });
        return res.json({ success: true });
    } catch (error) {
        return res.status(500).json({ error: 'Failed to save scratchpad' });
    }
});

module.exports = router;

