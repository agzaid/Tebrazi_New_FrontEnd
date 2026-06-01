/**
 * Razi — Patient-Specific Clinical Decision Support
 *
 * Provides AI-powered clinical suggestions during visit documentation.
 * Analyzes SOAP notes + patient context + external evidence sources
 * (PubMed, OpenFDA, RxNorm, ClinicalTrials.gov, Europe PMC, etc.)
 * → returns actionable, evidence-backed suggestions.
 *
 * All suggestions are advisory — physicians accept/reject individually.
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { aiUsageCheck } = require('../services/aiUsageLimiter');
const { gatherEvidence } = require('../services/medicalKnowledge');

const prisma = new PrismaClient();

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
// POST /api/clinical-support/suggestions
// ============================================================================

/**
 * Generates clinical decision support suggestions for a visit.
 *
 * Body: { visitId }
 * Auth: Physician only (must own the visit)
 *
 * Returns: { suggestions: [...], aiProvider, aiModel }
 */
router.post('/suggestions', aiUsageCheck('cds'), async (req, res) => {
    try {
        const { visitId } = req.body;
        const userId = req.user.id;

        if (!visitId) {
            return res.status(400).json({ error: 'visitId is required' });
        }

        // ── Verify physician ownership ──
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) {
            return res.status(403).json({ error: 'Only physicians can request CDS suggestions' });
        }

        const visit = await prisma.visit.findUnique({
            where: { id: visitId },
            include: {
                prescriptions: {
                    where: { status: { not: 'DRAFT' } },
                    orderBy: { createdAt: 'desc' },
                    take: 3,
                },
                investigations: {
                    orderBy: { requestedAt: 'desc' },
                    take: 5,
                },
            },
        });

        if (!visit) return res.status(404).json({ error: 'Visit not found' });
        if (visit.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your visit' });
        }

        // ── Check if we have enough content to analyze ──
        const hasSOAP = visit.subjective || visit.objective || visit.assessment || visit.plan;
        const hasNotes = visit.rawNotes || visit.rawTranscript;
        if (!hasSOAP && !hasNotes) {
            return res.json({
                suggestions: [],
                message: 'Add SOAP notes or raw clinical notes before requesting suggestions.',
            });
        }

        // ── Build patient context ──
        let patientContext = '';
        let patientAge = null;
        let patientGender = null;

        if (visit.subprofileId) {
            try {
                const sub = await prisma.familySubprofile.findUnique({
                    where: { id: visit.subprofileId },
                    include: {
                        allergies: { where: { isActive: true } },
                        chronicConditions: { where: { isActive: true } },
                        currentMedications: { where: { isActive: true } },
                        patient: true,
                    },
                });
                if (sub) {
                    // Try to get age from patient profile
                    if (sub.patient?.dateOfBirth) {
                        patientAge = Math.floor((Date.now() - new Date(sub.patient.dateOfBirth).getTime()) / 31557600000);
                    } else if (sub.dateOfBirth) {
                        patientAge = Math.floor((Date.now() - new Date(sub.dateOfBirth).getTime()) / 31557600000);
                    }
                    patientGender = sub.patient?.gender || sub.gender || null;

                    patientContext = [
                        `Patient: ${sub.name} (${sub.relation})`,
                        patientAge ? `Age: ${patientAge} years` : null,
                        patientGender ? `Gender: ${patientGender}` : null,
                        `Allergies: ${sub.allergies.map(a => `${a.allergen} (${a.severity || 'unknown'})`).join(', ') || 'None documented'}`,
                        `Chronic Conditions: ${sub.chronicConditions.map(c => c.name).join(', ') || 'None documented'}`,
                        `Current Medications: ${sub.currentMedications.map(m => `${m.drugName} ${m.dosage || ''}`).join(', ') || 'None documented'}`,
                    ].filter(Boolean).join('\n');
                }
            } catch { /* continue without family context */ }
        }

        // Fallback: try to get patient context from the main patient profile
        if (!patientContext && visit.patientUserId) {
            try {
                const patient = await prisma.patientProfile.findUnique({
                    where: { userId: visit.patientUserId },
                    include: {
                        allergies: true,
                        conditions: true,
                        medications: true,
                    },
                });
                if (patient) {
                    if (patient.dateOfBirth) {
                        patientAge = Math.floor((Date.now() - new Date(patient.dateOfBirth).getTime()) / 31557600000);
                    }
                    patientGender = patient.gender || null;

                    patientContext = [
                        patientAge ? `Age: ${patientAge} years` : null,
                        patientGender ? `Gender: ${patientGender}` : null,
                        `Allergies: ${(patient.allergies || []).map(a => `${a.allergen} (${a.severity || 'unknown'})`).join(', ') || 'None documented'}`,
                        `Chronic Conditions: ${(patient.conditions || []).map(c => c.condition).join(', ') || 'None documented'}`,
                        `Current Medications: ${(patient.medications || []).map(m => `${m.drugName} ${m.dosage || ''}`).join(', ') || 'None documented'}`,
                    ].filter(Boolean).join('\n');
                }
            } catch { /* continue without patient context */ }
        }

        // ── Build vitals string from rawNotes ──
        let vitalsStr = '';
        if (visit.rawNotes) {
            const vitalMatch = visit.rawNotes.match(/##VITALS##(.+?)##END_VITALS##/s);
            if (vitalMatch) {
                try {
                    const v = JSON.parse(vitalMatch[1]);
                    const parts = [];
                    if (v.sys && v.dia) parts.push(`BP: ${v.sys}/${v.dia} mmHg`);
                    if (v.hr) parts.push(`HR: ${v.hr} bpm`);
                    if (v.temp) parts.push(`Temp: ${v.temp}°C`);
                    if (v.spo2) parts.push(`SpO2: ${v.spo2}%`);
                    if (v.weight) parts.push(`Weight: ${v.weight} kg`);
                    if (v.height) parts.push(`Height: ${v.height} cm`);
                    vitalsStr = parts.join(', ');
                } catch {}
            }
        }

        // ── Build prescriptions context ──
        const rxContext = visit.prescriptions.length > 0
            ? `Recently prescribed: ${visit.prescriptions.map(rx => {
                  const meds = Array.isArray(rx.medications) ? rx.medications : [];
                  return meds.map(m => m.drugName || m).join(', ');
              }).join('; ')}`
            : '';

        // ── Build existing diagnosis codes context ──
        const existingCodes = Array.isArray(visit.diagnosisCodes) && visit.diagnosisCodes.length > 0
            ? `Existing diagnosis codes: ${visit.diagnosisCodes.map(c => `${c.code} (${c.description})`).join(', ')}`
            : '';

        // ── Call AI Gateway ──
        try {
            const ai = require('../services/aiGateway');

            const soapContent = [
                visit.chiefComplaint ? `Chief Complaint: ${visit.chiefComplaint}` : '',
                visit.subjective ? `SUBJECTIVE: ${visit.subjective}` : '',
                visit.objective ? `OBJECTIVE: ${visit.objective}` : '',
                visit.assessment ? `ASSESSMENT: ${visit.assessment}` : '',
                visit.plan ? `PLAN: ${visit.plan}` : '',
                vitalsStr ? `VITALS: ${vitalsStr}` : '',
                rxContext,
                existingCodes,
            ].filter(Boolean).join('\n\n');

            // ── Gather external evidence (same sources as Ask Razi) ──
            const evidenceQuery = visit.assessment || visit.chiefComplaint || visit.subjective || '';
            let evidenceText = '';
            let evidenceSources = [];
            try {
                const evidence = await gatherEvidence(evidenceQuery.substring(0, 200));
                evidenceSources = [
                    ...evidence.pubmed,
                    ...evidence.fda,
                    ...evidence.rxnorm,
                    ...evidence.trials,
                    ...(evidence.europepmc || []),
                    ...(evidence.medlineplus || []),
                    ...(evidence.bookshelf || []),
                    ...(evidence.dailymed || []),
                    ...(evidence.openalex || []),
                ];
                if (evidenceSources.length > 0) {
                    evidenceText = evidenceSources.slice(0, 12).map((s, i) =>
                        `[${i + 1}] (${s.source}) ${s.title}\n${s.content}\nURL: ${s.url}`
                    ).join('\n---\n');
                }
            } catch (evErr) {
                console.error('[Razi CDS] Evidence gathering failed (non-blocking):', evErr.message);
            }

            const result = await ai.chat({
                system: `You are Razi — Tebrazi's clinical intelligence agent. You provide patient-specific, evidence-backed clinical suggestions during visit documentation.

You have two knowledge sources:
1. PATIENT DATA — the visit documentation, vitals, medications, allergies, and conditions provided below.
2. EXTERNAL EVIDENCE — real-time results from PubMed, OpenFDA, RxNorm, ClinicalTrials.gov, Europe PMC, MedlinePlus, and DailyMed provided below.

For each suggestion, provide a JSON object with:
- type: one of "SCREENING_DUE", "DRUG_ALERT", "DIFFERENTIAL", "GUIDELINE", "FOLLOW_UP"
- title: Short title (max 80 chars)
- description: Clinical rationale (2-3 sentences max)
- evidence: The specific guideline, study, or source. When external evidence is provided, prefer citing those real sources with [1], [2] etc.
- evidenceDetail: Full citation — organization, year, recommendation section. For external sources, include the title and source from the evidence block.
- citationUrl: Direct URL from the evidence sources when available. Use null if unsure.
- urgency: "HIGH", "MODERATE", or "LOW"

CITATION RULES:
- PREFER the external evidence sources provided — they are real, verified results
- When citing external evidence, reference them as [1], [2], etc. and use their actual URLs
- For well-established guidelines (ACC/AHA, WHO, NICE, USPSTF, ADA, etc.), use your training knowledge with a note about the source
- NEVER fabricate journal names, DOIs, or URLs
- If no external evidence is available for a suggestion, cite the guideline body and year

CLINICAL RULES:
- Generate 2-6 suggestions based on available data
- Prioritize patient safety (drug alerts, allergy cross-reactivity) as HIGH urgency
- Include age/gender-appropriate screening recommendations when relevant
- Do NOT suggest tests/screenings the documentation already mentions as completed
- If medications are prescribed, check for common contraindications with documented conditions
- Be specific and actionable — avoid vague "monitor patient" suggestions

Respond ONLY with a JSON array of suggestion objects. No markdown, no explanation.`,

                user: `${patientContext ? `PATIENT CONTEXT:\n${patientContext}\n\n` : ''}VISIT DOCUMENTATION:\n${soapContent}${!hasSOAP && hasNotes ? `\n\nRAW NOTES:\n${(visit.rawNotes || visit.rawTranscript || '').substring(0, 2000)}` : ''}${evidenceText ? `\n\n── EXTERNAL EVIDENCE (from PubMed, FDA, RxNorm, trials, etc.) ──\n${evidenceText}` : ''}`,

                temperature: 0.2,
                maxTokens: 2000,
                useCache: false,
                metadata: { agent: 'razi_cds', visitId, userId },
            });

            // ── Parse AI response ──
            let suggestions = [];
            try {
                const cleaned = result.text
                    .replace(/```json\n?/g, '')
                    .replace(/```\n?/g, '')
                    .trim();
                suggestions = JSON.parse(cleaned);

                // Validate and sanitize
                if (!Array.isArray(suggestions)) suggestions = [];
                suggestions = suggestions
                    .filter(s => s && s.type && s.title && s.description)
                    .map(s => ({
                        type: ['SCREENING_DUE', 'DRUG_ALERT', 'DIFFERENTIAL', 'GUIDELINE', 'FOLLOW_UP'].includes(s.type) ? s.type : 'GUIDELINE',
                        title: String(s.title).substring(0, 120),
                        description: String(s.description).substring(0, 500),
                        evidence: s.evidence ? String(s.evidence).substring(0, 300) : null,
                        evidenceDetail: s.evidenceDetail ? String(s.evidenceDetail).substring(0, 500) : null,
                        citationUrl: s.citationUrl && typeof s.citationUrl === 'string' && s.citationUrl.startsWith('http') ? s.citationUrl.substring(0, 500) : null,
                        urgency: ['HIGH', 'MODERATE', 'LOW'].includes(s.urgency) ? s.urgency : 'MODERATE',
                    }))
                    .slice(0, 6); // Max 6 suggestions
            } catch {
                console.error('[CDS] Failed to parse AI response, returning empty suggestions');
                suggestions = [];
            }

            return res.json({
                suggestions,
                aiProvider: result.provider,
                aiModel: result.model,
            });
        } catch (aiError) {
            console.error('[CDS] AI error:', aiError.message);
            return res.status(502).json({ error: 'AI service unavailable. Try again later.' });
        }
    } catch (error) {
        console.error('[CDS] Error:', error);
        return res.status(500).json({ error: 'Failed to generate clinical suggestions' });
    }
});

module.exports = router;
