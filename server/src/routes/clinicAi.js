/**
 * Clinic AI Agent Routes — "Hawi (حاوي) — Clinic Intelligence"
 *
 * Named after Al-Hawi fi al-Tibb, al-Razi's comprehensive medical encyclopedia.
 * Answers natural language questions about the physician's clinic data
 * by querying Prisma and synthesizing with LLM.
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { chat } = require('../services/aiGateway');
const { aiUsageCheck } = require('../services/aiUsageLimiter');

const prisma = new PrismaClient();

// ── Auth ──
const authCheck = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
        next();
    } catch { return res.status(401).json({ error: 'Invalid token' }); }
};

router.use(authCheck);

// ══════════════════════════════════════════════════════════════
// POST /api/clinic-ai/ask
// ══════════════════════════════════════════════════════════════

router.post('/ask', aiUsageCheck('clinic_ai'), async (req, res) => {
    try {
        const userId = req.user.id;
        const { question, clinicId: bodyClinicId, from, to, context } = req.body;
        const clinicId = bodyClinicId || req.headers['x-clinic-id'];

        if (!question || question.trim().length < 5) {
            return res.status(400).json({ error: 'Please provide a question (at least 5 characters)' });
        }

        if (!clinicId) {
            return res.status(400).json({ error: 'clinicId is required. Select a clinic first.' });
        }

        // Resolve physician
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) {
            return res.status(403).json({ error: 'Clinic AI is available to physicians only' });
        }

        // Date range (default: last 30 days)
        const now = new Date();
        const dateFrom = from ? new Date(from + 'T00:00:00') : new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        const dateTo = to ? new Date(to + 'T23:59:59.999') : now;

        // ── Smart Query Router ──
        const q = question.toLowerCase();
        const categories = detectCategories(q);

        // Build clinic filter
        const clinicFilter = clinicId ? { clinicId } : {};
        const physicianFilter = { physicianId: physician.id };
        const dateFilter = { gte: dateFrom, lte: dateTo };

        // ── Gather Data ──
        const data = {};
        const queried = [];

        if (categories.complaints || categories.visits) {
            queried.push('visits');
            data.visits = await gatherVisitData(physicianFilter, clinicFilter, dateFilter);
        }

        if (categories.complaints) {
            queried.push('complaints');
            data.complaints = await gatherComplaintData(physicianFilter, clinicFilter, dateFilter);
        }

        if (categories.diagnoses) {
            queried.push('diagnoses');
            data.diagnoses = await gatherDiagnosisData(physicianFilter, clinicFilter, dateFilter);
        }

        if (categories.appointments) {
            queried.push('appointments');
            data.appointments = await gatherAppointmentData(physicianFilter, clinicFilter, dateFilter);
        }

        if (categories.prescriptions) {
            queried.push('prescriptions');
            data.prescriptions = await gatherPrescriptionData(physicianFilter, clinicFilter, dateFilter);
        }

        if (categories.patients) {
            queried.push('patients');
            data.patients = await gatherPatientData(physician.id, clinicId, dateFilter);
        }

        if (categories.payments) {
            queried.push('payments');
            data.payments = await gatherPaymentData(physicianFilter, clinicFilter, dateFilter);
        }

        if (categories.waitingRoom) {
            queried.push('waiting_room');
            data.waitingRoom = await gatherWaitingRoomData(userId, clinicId);
        }

        // If no specific category detected, gather overview
        if (queried.length === 0) {
            queried.push('overview');
            data.visits = await gatherVisitData(physicianFilter, clinicFilter, dateFilter);
            data.complaints = await gatherComplaintData(physicianFilter, clinicFilter, dateFilter);
            data.appointments = await gatherAppointmentData(physicianFilter, clinicFilter, dateFilter);
            data.patients = await gatherPatientData(physician.id, clinicId, dateFilter);
        }

        // ── Build LLM prompt ──
        const dataText = Object.entries(data).map(([key, val]) =>
            `── ${key.toUpperCase()} ──\n${JSON.stringify(val, null, 2)}`
        ).join('\n\n');

        const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
        const dateRangeStr = `${dateFrom.toISOString().split('T')[0]} to ${dateTo.toISOString().split('T')[0]}`;

        // Resolve clinic name for context
        let clinicName = 'All clinics';
        if (clinicId) {
            try {
                const clinic = await prisma.clinic.findUnique({ where: { id: clinicId }, select: { name: true } });
                if (clinic) clinicName = clinic.name;
            } catch {}
        }

        const systemPrompt = `You are Hawi (حاوي) — Tebrazi's clinic intelligence assistant, named after Al-Hawi fi al-Tibb, the comprehensive medical encyclopedia by al-Razi.

TODAY'S DATE: ${today}
DATE RANGE: ${dateRangeStr}
SCOPE: ${clinicName}

RULES:
1. Answer ONLY from the CLINIC DATA provided below. If a number is 0, say 0. Never estimate, infer, or fabricate data.
2. Distinguish HISTORICAL data (within the date range) from UPCOMING data (future appointments). Never add them together unless explicitly asked for a combined total.
3. Use exact numbers and percentages (to 1 decimal place) from the data. Do not round or approximate.
4. If the data is empty or the question cannot be answered from the available data, say: "I don't have data for that in the current period." Do not speculate or provide general medical knowledge.
5. Never provide clinical advice, treatment recommendations, or medical opinions. You are a data analyst, not a clinician.
6. Respond in the SAME LANGUAGE as the physician's question (e.g., if they ask in Arabic, respond in Arabic).
7. When referring to time, use TODAY'S DATE above to interpret "today", "this week", "next week", "this month", etc.

FORMAT:
- Use markdown: ## headers, **bold** for key numbers, bullet points for lists.
- For rankings of 5 or more items, use a markdown table with columns: Rank, Name, Count, %.
- Keep answers between 100–400 words. Be concise — physicians are busy.
- Always end your response with exactly 2–3 follow-up questions under a section titled: ## Suggested Questions

DATA SCHEMA REFERENCE:
- Appointment statuses: PENDING, CONFIRMED, COMPLETED, NO_SHOW, CANCELLED
- Visit statuses: IN_PROGRESS, COMPLETED, CANCELLED
- Prescription statuses: DRAFT, SIGNED, SENT
- Appointment types: IN_PERSON, VIDEO
- The "upcoming" field in appointment data = future scheduled appointments (next 30 days from today). All other appointment data = historical within the selected date range.
- Patient gender values: MALE, FEMALE
- "connectedPatients" = patients connected via the Tebrazi app (social connection). "clinicPatients" = patients added directly by the physician/receptionist. "total" = the higher of the two.
- "newInPeriod" = clinic patients registered within the selected date range`;

        const userPrompt = `PHYSICIAN'S QUESTION: ${question}
${context && Array.isArray(context) && context.length > 0 ? `\nCONVERSATION HISTORY (recent):\n${context.map(c => `Q: ${c.q}\nA: ${c.a}`).join('\n\n')}\n` : ''}
CLINIC DATA:
${dataText || 'No data available for the given criteria.'}`;

        const aiResult = await chat({
            system: systemPrompt,
            user: userPrompt,
            temperature: 0.1,
            maxTokens: 2000,
            useCache: true,
            metadata: {
                agent: 'clinic_ai',
                userId,
                visitId: null,
            },
        });

        return res.json({
            answer: aiResult.text,
            queriedCategories: queried,
            dateRange: { from: dateFrom, to: dateTo },
            aiProvider: aiResult.provider,
            aiModel: aiResult.model,
            cached: aiResult.cached,
        });
    } catch (error) {
        console.error('[ClinicAI] Ask error:', error);
        return res.status(500).json({ error: 'Failed to process clinic query' });
    }
});

// ══════════════════════════════════════════════════════════════
// CATEGORY DETECTION
// ══════════════════════════════════════════════════════════════

function detectCategories(q) {
    return {
        complaints: /complaint|complain|reason|presenting|chief|common.*problem|frequent.*issue|come in for|why.*come|main.*issue|top.*issue/i.test(q),
        diagnoses: /diagnos|condition|icd|disease|morbidity|prevalence|common.*disease|what.*treat|treat.*most/i.test(q),
        appointments: /appointment|booking|book|no.?show|cancel|schedul|slot|availability|walk.?in|upcoming|today.*schedule/i.test(q),
        prescriptions: /prescri|medicat|drug|medicine|pharma|rx|pill|dosage|most.*prescri|what.*prescri|antibiot|painkill/i.test(q),
        patients: /patient|demographic|age|gender|blood.?type|how many.*patient|population|chronic|allerg|male|female|new.*registered|registered.*new/i.test(q),
        visits: /visit|consult|soap|workload|busy|busiest|how many.*visit|completion|volume|seen|complete.*this|this.*month|this.*week|per day|per week|daily|weekly|monthly/i.test(q),
        payments: /payment|revenue|billing|income|earn|money|financial|fee|collection|paid|unpaid|outstanding/i.test(q),
        waitingRoom: /wait|queue|waiting.?room|how long.*wait|average.*wait|wait.*time/i.test(q),
    };
}

// ══════════════════════════════════════════════════════════════
// DATA AGGREGATION FUNCTIONS
//
// ⚠️  SYNC RULE: Each function below MUST produce numbers consistent
//    with its counterpart in analytics.js. If you change a query here,
//    update the matching analytics endpoint (and vice versa).
// ══════════════════════════════════════════════════════════════

/**
 * MUST MATCH: analytics.js GET /overview → totalVisits, completedVisits, inProgressVisits
 * Source: Visit table, filtered by physicianId (PhysicianProfile.id) + clinicId + visitDate
 */
async function gatherVisitData(physicianFilter, clinicFilter, dateFilter) {
    const visits = await prisma.visit.findMany({
        where: { ...physicianFilter, ...clinicFilter, visitDate: dateFilter },
        select: { id: true, status: true, visitDate: true, chiefComplaint: true, completedAt: true },
    });

    const total = visits.length;
    const completed = visits.filter(v => v.status === 'COMPLETED').length;
    const inProgress = visits.filter(v => v.status === 'IN_PROGRESS').length;
    const cancelled = visits.filter(v => v.status === 'CANCELLED').length;

    // Visits per day of week
    const dayMap = { 0: 'Sunday', 1: 'Monday', 2: 'Tuesday', 3: 'Wednesday', 4: 'Thursday', 5: 'Friday', 6: 'Saturday' };
    const byDay = {};
    visits.forEach(v => {
        if (v.visitDate) {
            const day = dayMap[new Date(v.visitDate).getDay()];
            byDay[day] = (byDay[day] || 0) + 1;
        }
    });

    return {
        total, completed, inProgress, cancelled,
        completionRate: total > 0 ? Math.round((completed / total) * 100) + '%' : 'N/A',
        byDayOfWeek: byDay,
    };
}

/**
 * MUST MATCH: analytics.js GET /complaints → topComplaints
 * Source: Visit.chiefComplaint, filtered by physicianId + clinicId + visitDate
 */
async function gatherComplaintData(physicianFilter, clinicFilter, dateFilter) {
    const visits = await prisma.visit.findMany({
        where: { ...physicianFilter, ...clinicFilter, visitDate: dateFilter, chiefComplaint: { not: null } },
        select: { chiefComplaint: true },
    });

    // Count occurrences
    const counts = {};
    visits.forEach(v => {
        const cc = (v.chiefComplaint || '').trim().toLowerCase();
        if (cc) counts[cc] = (counts[cc] || 0) + 1;
    });

    const ranked = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
        .map(([complaint, count]) => ({
            complaint: complaint.charAt(0).toUpperCase() + complaint.slice(1),
            count,
            percentage: Math.round((count / visits.length) * 100) + '%',
        }));

    return { totalWithComplaints: visits.length, topComplaints: ranked };
}

/**
 * MUST MATCH: analytics.js GET /diagnoses → topDiagnoses
 * Source: Visit.diagnosis + Visit.diagnosisCodes, filtered by physicianId + clinicId + visitDate
 */
async function gatherDiagnosisData(physicianFilter, clinicFilter, dateFilter) {
    const visits = await prisma.visit.findMany({
        where: {
            ...physicianFilter, ...clinicFilter, visitDate: dateFilter,
            OR: [
                { diagnosis: { isEmpty: false } },
                { diagnosisCodes: { not: null } },
            ],
        },
        select: { diagnosis: true, diagnosisCodes: true },
    });

    const counts = {};
    visits.forEach(v => {
        // Try structured codes first
        if (v.diagnosisCodes && Array.isArray(v.diagnosisCodes)) {
            v.diagnosisCodes.forEach(dc => {
                const key = dc.description || dc.code || 'Unknown';
                counts[key] = (counts[key] || 0) + 1;
            });
        } else if (v.diagnosis && v.diagnosis.length > 0) {
            v.diagnosis.forEach(d => {
                const key = d.trim().toLowerCase();
                if (key) counts[key] = (counts[key] || 0) + 1;
            });
        }
    });

    const ranked = Object.entries(counts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
        .map(([diagnosis, count]) => ({
            diagnosis: diagnosis.charAt(0).toUpperCase() + diagnosis.slice(1),
            count,
        }));

    return { totalVisitsWithDiagnosis: visits.length, topDiagnoses: ranked };
}

/**
 * MUST MATCH: analytics.js GET /appointments → total, byStatus, upcoming
 * Source: Appointment table, filtered by physicianId (PhysicianProfile.id) + clinicId + appointmentDate
 * Note: Also fetches upcoming (next 30 days, PENDING/CONFIRMED) independently of date filter
 */
async function gatherAppointmentData(physicianFilter, clinicFilter, dateFilter) {
    // Historical appointments (within selected period)
    const appointments = await prisma.appointment.findMany({
        where: { ...physicianFilter, ...clinicFilter, appointmentDate: dateFilter },
        select: { status: true, appointmentType: true, appointmentDate: true, startTime: true, reason: true, cancelReason: true },
    });

    // Upcoming appointments (next 30 days from today, regardless of period filter)
    const now = new Date();
    const futureEnd = new Date(now); futureEnd.setDate(futureEnd.getDate() + 30); futureEnd.setHours(23, 59, 59, 999);
    const upcoming = await prisma.appointment.findMany({
        where: {
            ...physicianFilter, ...clinicFilter,
            appointmentDate: { gte: now, lte: futureEnd },
            status: { in: ['PENDING', 'CONFIRMED'] },
        },
        select: { status: true, appointmentType: true, appointmentDate: true, startTime: true, reason: true },
        orderBy: { appointmentDate: 'asc' },
    });

    const total = appointments.length;
    const byStatus = {};
    const byType = {};
    const reasons = {};

    appointments.forEach(a => {
        byStatus[a.status] = (byStatus[a.status] || 0) + 1;
        if (a.appointmentType) byType[a.appointmentType] = (byType[a.appointmentType] || 0) + 1;
        if (a.reason) {
            const r = a.reason.trim().toLowerCase();
            if (r && r !== 'walk-in') reasons[r] = (reasons[r] || 0) + 1;
        }
    });

    const noShows = byStatus['NO_SHOW'] || 0;
    const cancelled = byStatus['CANCELLED'] || 0;

    // Upcoming summary
    const upcomingByStatus = {};
    const upcomingByDay = {};
    upcoming.forEach(a => {
        upcomingByStatus[a.status] = (upcomingByStatus[a.status] || 0) + 1;
        const dayStr = new Date(a.appointmentDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
        if (!upcomingByDay[dayStr]) upcomingByDay[dayStr] = [];
        upcomingByDay[dayStr].push({ time: a.startTime, type: a.appointmentType, reason: a.reason });
    });

    return {
        total,
        byStatus,
        byType,
        noShowRate: total > 0 ? Math.round((noShows / total) * 100) + '%' : 'N/A',
        cancellationRate: total > 0 ? Math.round((cancelled / total) * 100) + '%' : 'N/A',
        topReasons: Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 10)
            .map(([reason, count]) => ({ reason, count })),
        upcoming: {
            total: upcoming.length,
            byStatus: upcomingByStatus,
            byDay: upcomingByDay,
        },
    };
}

/**
 * MUST MATCH: analytics.js GET /overview → totalPrescriptions
 * Source: Prescription table, filtered by physicianId (PhysicianProfile.id) + createdAt
 */
async function gatherPrescriptionData(physicianFilter, clinicFilter, dateFilter) {
    // Prescriptions link through Visit
    const prescriptions = await prisma.prescription.findMany({
        where: {
            ...physicianFilter,
            createdAt: dateFilter,
            ...(clinicFilter.clinicId ? { visit: { clinicId: clinicFilter.clinicId } } : {}),
        },
        select: { medications: true, status: true, createdAt: true },
    });

    const total = prescriptions.length;
    const byStatus = {};
    const drugCounts = {};

    prescriptions.forEach(p => {
        byStatus[p.status] = (byStatus[p.status] || 0) + 1;
        if (p.medications && Array.isArray(p.medications)) {
            p.medications.forEach(m => {
                const name = (m.name || m.drugName || m.medication || '').trim().toLowerCase();
                if (name) drugCounts[name] = (drugCounts[name] || 0) + 1;
            });
        }
    });

    const topDrugs = Object.entries(drugCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 15)
        .map(([drug, count]) => ({
            medication: drug.charAt(0).toUpperCase() + drug.slice(1),
            count,
        }));

    return { total, byStatus, topMedications: topDrugs };
}

/**
 * MUST MATCH: analytics.js GET /overview → totalPatients (line ~141)
 * Sources: DoctorPatientConnection (connectedPatients) + ClinicPatient (clinicPatients)
 * The dashboard uses DoctorPatientConnection.count for the "Connected Patients" card.
 * total = max(connected, clinicPatients) to stay consistent with the dashboard.
 */
async function gatherPatientData(physicianId, clinicId, dateFilter) {
    const physician = await prisma.physicianProfile.findUnique({ where: { id: physicianId }, select: { userId: true } });
    if (!physician) return { total: 0 };

    // ── Source 1: Connected patients (DoctorPatientConnection — same as dashboard) ──
    const connectedCount = await prisma.doctorPatientConnection.count({
        where: { physicianUserId: physician.userId, status: 'ACCEPTED' },
    });

    // ── Source 2: Clinic patients (physician-owned charts) ──
    const baseWhere = { physicianUserId: physician.userId, isActive: true, ...(clinicId ? { clinicId } : {}) };
    const clinicPatients = await prisma.clinicPatient.findMany({
        where: baseWhere,
        select: { gender: true, dateOfBirth: true, bloodType: true, chronicConditions: true, allergies: true, createdAt: true },
    });

    const clinicPatientCount = clinicPatients.length;
    const total = Math.max(connectedCount, clinicPatientCount); // Use whichever is higher to avoid confusion

    // New clinic patients within the date range
    const newInPeriod = dateFilter
        ? clinicPatients.filter(p => p.createdAt && p.createdAt >= dateFilter.gte && p.createdAt <= dateFilter.lte).length
        : clinicPatientCount;

    // Gender distribution (from clinic patients that have demographics)
    const genderDist = {};
    clinicPatients.forEach(p => {
        const g = p.gender || 'Unknown';
        genderDist[g] = (genderDist[g] || 0) + 1;
    });

    // Age distribution
    const ageBuckets = { '0-17': 0, '18-30': 0, '31-45': 0, '46-60': 0, '61+': 0, 'Unknown': 0 };
    const now = new Date();
    clinicPatients.forEach(p => {
        if (!p.dateOfBirth) { ageBuckets['Unknown']++; return; }
        const age = Math.floor((now - new Date(p.dateOfBirth)) / (365.25 * 24 * 60 * 60 * 1000));
        if (age < 18) ageBuckets['0-17']++;
        else if (age <= 30) ageBuckets['18-30']++;
        else if (age <= 45) ageBuckets['31-45']++;
        else if (age <= 60) ageBuckets['46-60']++;
        else ageBuckets['61+']++;
    });

    // Top chronic conditions
    const condCounts = {};
    clinicPatients.forEach(p => {
        (p.chronicConditions || []).forEach(c => {
            const key = c.trim().toLowerCase();
            if (key) condCounts[key] = (condCounts[key] || 0) + 1;
        });
    });
    const topConditions = Object.entries(condCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([condition, count]) => ({ condition, count }));

    // Top allergies
    const allerCounts = {};
    clinicPatients.forEach(p => {
        (p.allergies || []).forEach(a => {
            const key = a.trim().toLowerCase();
            if (key) allerCounts[key] = (allerCounts[key] || 0) + 1;
        });
    });
    const topAllergies = Object.entries(allerCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([allergy, count]) => ({ allergy, count }));

    return {
        total,
        connectedPatients: connectedCount,
        clinicPatients: clinicPatientCount,
        newInPeriod,
        genderDistribution: genderDist,
        ageDistribution: ageBuckets,
        topChronicConditions: topConditions,
        topAllergies: topAllergies,
    };
}

/**
 * MUST MATCH: analytics.js GET /revenue → totalAmount, byStatus
 * Source: Payment table, filtered by physicianId + clinicId + createdAt
 */
async function gatherPaymentData(physicianFilter, clinicFilter, dateFilter) {
    try {
        const payments = await prisma.payment.findMany({
            where: { ...physicianFilter, ...clinicFilter, createdAt: dateFilter },
            select: { amount: true, status: true, createdAt: true, paymentMethod: true },
        });

        const total = payments.length;
        const totalAmount = payments.reduce((sum, p) => sum + (p.amount || 0), 0);
        const byStatus = {};
        const byMethod = {};

        payments.forEach(p => {
            byStatus[p.status] = (byStatus[p.status] || 0) + 1;
            if (p.paymentMethod) byMethod[p.paymentMethod] = (byMethod[p.paymentMethod] || 0) + 1;
        });

        return { totalPayments: total, totalAmount, byStatus, byMethod };
    } catch {
        return { totalPayments: 0, note: 'Payment data not available' };
    }
}

/**
 * Source: WaitingQueue table, filtered by physicianUserId + clinicId
 * Note: No date filter — always returns recent 100 entries
 */
async function gatherWaitingRoomData(userId, clinicId) {
    try {
        const where = { physicianUserId: userId };
        if (clinicId) where.clinicId = clinicId;

        const entries = await prisma.waitingQueue.findMany({
            where,
            select: { status: true, reason: true, createdAt: true, calledAt: true },
            orderBy: { createdAt: 'desc' },
            take: 100,
        });

        const total = entries.length;
        const byStatus = {};
        entries.forEach(e => {
            byStatus[e.status] = (byStatus[e.status] || 0) + 1;
        });

        // Average wait time for called entries
        const waitTimes = entries
            .filter(e => e.calledAt && e.createdAt)
            .map(e => (new Date(e.calledAt) - new Date(e.createdAt)) / 60000);
        const avgWait = waitTimes.length > 0 ? Math.round(waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length) : null;

        return {
            recentEntries: total,
            byStatus,
            averageWaitMinutes: avgWait,
        };
    } catch {
        return { recentEntries: 0, note: 'Waiting room data not available' };
    }
}

module.exports = router;
