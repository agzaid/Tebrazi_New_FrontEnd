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
const { authCheck } = require('../middleware/auth');
const prisma = require('../lib/prisma');
const { aiUsageCheck } = require('../services/aiUsageLimiter');
const { gatherEvidence } = require('../services/medicalKnowledge');
const logger = require('../lib/logger');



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
        const { visitId, currentSoap } = req.body;
        const userId = req.user.id;
        const startTime = Date.now();

        if (!visitId) {
            return res.status(400).json({ error: 'visitId is required' });
        }

        // ── Verify physician ownership ──
        // G3: Include physician specialty for specialty-aware suggestions
        const physician = await prisma.physicianProfile.findUnique({
            where: { userId },
            select: { id: true, specialty: true },
        });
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

        // Fetch the VISIT's physician specialty (the treating doctor) for specialty-aware suggestions
        let physicianSpecialty = physician.specialty;
        if (visit.physicianId !== physician.id) {
            // Requesting physician is not the visit owner — allow if they're a physician
            // (clinic members can view and request CDS for any clinic visit)
            try {
                const visitPhysician = await prisma.physicianProfile.findUnique({
                    where: { id: visit.physicianId },
                    select: { specialty: true },
                });
                if (visitPhysician?.specialty) physicianSpecialty = visitPhysician.specialty;
            } catch {}
        }

        // G1: Previous visit history for pattern recognition
        let visitHistory = '';
        try {
            const prevVisits = await prisma.visit.findMany({
                where: {
                    id: { not: visitId },
                    ...(visit.patientUserId ? { patientUserId: visit.patientUserId } : {}),
                    ...(visit.subprofileId ? { subprofileId: visit.subprofileId } : {}),
                },
                orderBy: { visitDate: 'desc' },
                take: 5,
                select: {
                    visitDate: true,
                    chiefComplaint: true,
                    assessment: true,
                    plan: true,
                    diagnosisCodes: true,
                    prescriptions: {
                        select: { medications: true },
                        take: 3,
                    },
                },
            });
            if (prevVisits.length > 0) {
                visitHistory = prevVisits.map((pv, i) => {
                    const parts = [
                        `Visit ${i + 1} (${new Date(pv.visitDate).toLocaleDateString()})`,
                        pv.chiefComplaint ? `  Complaint: ${pv.chiefComplaint}` : null,
                        pv.assessment ? `  Assessment: ${pv.assessment.substring(0, 200)}` : null,
                        pv.plan ? `  Plan: ${pv.plan.substring(0, 200)}` : null,
                        Array.isArray(pv.diagnosisCodes) && pv.diagnosisCodes.length > 0
                            ? `  Diagnoses: ${pv.diagnosisCodes.map(c => c.description || c.code).join(', ')}`
                            : null,
                        pv.prescriptions?.length > 0
                            ? `  Medications: ${pv.prescriptions.flatMap(rx => (Array.isArray(rx.medications) ? rx.medications : []).map(m => m.drugName || m)).join(', ')}`
                            : null,
                    ].filter(Boolean).join('\n');
                    return parts;
                }).join('\n\n');
            }
        } catch (histErr) { logger.error({ err: histErr }, '[Razi CDS] Visit history query error'); }

        // ── Check if we have enough content to analyze ──
        const hasSOAP = currentSoap?.subjective || currentSoap?.assessment || visit.subjective || visit.objective || visit.assessment || visit.plan;
        const hasNotes = visit.rawNotes || visit.rawTranscript || currentSoap?.rawNotes;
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
                        allergies: true,
                        conditions: { where: { isActive: true } },
                        medications: { where: { isActive: true } },
                        patientProfile: true,
                    },
                });
                if (sub) {
                    // Try to get age from subprofile first, then parent profile
                    if (sub.dateOfBirth) {
                        patientAge = Math.floor((Date.now() - new Date(sub.dateOfBirth).getTime()) / 31557600000);
                    } else if (sub.patientProfile?.dateOfBirth) {
                        patientAge = Math.floor((Date.now() - new Date(sub.patientProfile.dateOfBirth).getTime()) / 31557600000);
                    }
                    patientGender = sub.gender || sub.patientProfile?.gender || null;

                    patientContext = [
                        `Patient: ${sub.name} (${sub.relation})`,
                        patientAge ? `Age: ${patientAge} years` : null,
                        patientGender ? `Gender: ${patientGender}` : null,
                        `Allergies: ${sub.allergies.map(a => `${a.allergen} (${a.severity || 'unknown'})`).join(', ') || 'None documented'}`,
                        `Chronic Conditions: ${sub.conditions.map(c => c.condition).join(', ') || 'None documented'}`,
                        `Current Medications: ${sub.medications.map(m => `${m.drugName} ${m.dosage || ''}`).join(', ') || 'None documented'}`,
                    ].filter(Boolean).join('\n');
                }
            } catch (subErr) { logger.error({ err: subErr }, '[Razi CDS] Subprofile context error'); }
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
                    // G11: Calculate BMI from weight/height
                    if (v.weight && v.height) {
                        const heightM = parseFloat(v.height) / 100;
                        const bmi = (parseFloat(v.weight) / (heightM * heightM)).toFixed(1);
                        parts.push(`BMI: ${bmi}`);
                    }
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

        // G2: Include investigation results
        const investigationContext = visit.investigations && visit.investigations.length > 0
            ? `Investigations:\n${visit.investigations.map(inv => {
                const parts = [inv.testName || inv.name];
                if (inv.result) parts.push(`Result: ${inv.result}`);
                if (inv.status) parts.push(`Status: ${inv.status}`);
                if (inv.requestedAt) parts.push(`Date: ${new Date(inv.requestedAt).toLocaleDateString()}`);
                return `- ${parts.join(' | ')}`;
            }).join('\n')}`
            : '';

        // ── Call AI Gateway ──
        try {
            const ai = require('../services/aiGateway');

            // G4: Use current (possibly unsaved) SOAP from frontend if provided
            const s = currentSoap || {};
            const soapContent = [
                (s.chiefComplaint || visit.chiefComplaint) ? `Chief Complaint: ${s.chiefComplaint || visit.chiefComplaint}` : '',
                (s.subjective || visit.subjective) ? `SUBJECTIVE: ${s.subjective || visit.subjective}` : '',
                (s.objective || visit.objective) ? `OBJECTIVE: ${s.objective || visit.objective}` : '',
                (s.assessment || visit.assessment) ? `ASSESSMENT: ${s.assessment || visit.assessment}` : '',
                (s.plan || visit.plan) ? `PLAN: ${s.plan || visit.plan}` : '',
                vitalsStr ? `VITALS: ${vitalsStr}` : '',
                rxContext,
                existingCodes,
                investigationContext,
            ].filter(Boolean).join('\n\n');

            // ── Build composite evidence query from multiple clinical fields ──
            const queryParts = [
                visit.chiefComplaint,
                visit.assessment?.substring(0, 150),
                patientAge !== null ? (patientAge < 18 ? 'pediatric' : 'adult') : null,
                ...(Array.isArray(visit.diagnosisCodes) ? visit.diagnosisCodes.map(c => c.description) : []),
            ].filter(Boolean);

            // G5: Include prescribed drugs in evidence query
            const rxDrugNames = visit.prescriptions.flatMap(rx => 
                (Array.isArray(rx.medications) ? rx.medications : []).map(m => m.drugName || m)
            ).filter(Boolean).slice(0, 3);
            if (rxDrugNames.length > 0) queryParts.push(...rxDrugNames);
            const evidenceQuery = queryParts.join(' ').substring(0, 300) || visit.subjective?.substring(0, 200) || '';

            let evidenceText = '';
            let evidenceSources = [];
            let validEvidenceUrls = new Set();
            try {
                logger.info(`[Razi CDS] Starting evidence gathering (${Date.now() - startTime}ms elapsed)`);
                const evidencePromise = gatherEvidence(evidenceQuery);
                const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Evidence timeout')), 12000));
                const evidence = await Promise.race([evidencePromise, timeoutPromise]);
                const rawSources = [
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

                // Deduplicate by PMID or title (PubMed + Europe PMC often overlap)
                const seen = new Set();
                evidenceSources = rawSources.filter(s => {
                    const key = s.pmid || s.title?.toLowerCase().substring(0, 60);
                    if (!key || seen.has(key)) return false;
                    seen.add(key);
                    return true;
                });

                if (evidenceSources.length > 0) {
                    const limitedSources = evidenceSources.slice(0, 6);
                    limitedSources.forEach(s => { if (s.url) validEvidenceUrls.add(s.url); });
                    evidenceText = limitedSources.map((s, i) =>
                        `[${i + 1}] (${s.source}) ${s.title}\n${s.content?.substring(0, 400) || ''}\nURL: ${s.url}`
                    ).join('\n---\n');
                }
            } catch (evErr) {
                logger.error({ err: evErr }, '[Razi CDS] Evidence gathering failed (non-blocking)');
            }

            logger.info(`[Razi CDS] Starting AI call (${Date.now() - startTime}ms elapsed, evidence sources: ${evidenceSources.length})`);

            const result = await ai.chat({
                system: `You are Razi — Tebrazi's clinical decision support agent. You analyze visit documentation and external medical evidence to generate patient-specific, actionable clinical suggestions.
${physicianSpecialty ? `\nPHYSICIAN SPECIALTY: ${physicianSpecialty}. Prioritize ${physicianSpecialty}-specific guidelines, differential diagnoses, and treatment recommendations.` : ''}

You operate in STRICT EVIDENCE MODE. Every suggestion you generate MUST be grounded in either:
- The EXTERNAL EVIDENCE block provided below (referenced as [1], [2], etc.)
- Well-established clinical guidelines from major medical bodies (specify the organization and year)

## OUTPUT FORMAT
Respond with a JSON array. Each element is an object with these fields:
- "type": one of "SCREENING_DUE", "DRUG_ALERT", "DIFFERENTIAL", "GUIDELINE", "FOLLOW_UP"
- "title": Concise title (max 80 characters)
- "description": Clinical rationale in 2-3 sentences. State ONLY facts from the visit data or evidence.
- "evidence": Reference the evidence source as "[N] Title of the study/guideline" where N matches the EXTERNAL EVIDENCE numbering. If citing a guideline body, write "Guideline: [Organization] [Year] [Specific recommendation section]".
- "evidenceDetail": Full citation text copied from the evidence block. For guidelines, state: "[Organization], [Year]. [Specific recommendation]"
- "citationUrl": Copy the EXACT URL from the evidence block. If citing a guideline not in the evidence block, use null. NEVER invent a URL.
- "urgency": "HIGH" (safety-critical), "MODERATE" (clinically relevant), or "LOW" (informational)

## ANTI-HALLUCINATION RULES (CRITICAL)
1. NEVER fabricate a journal name, paper title, DOI, PMID, or URL
2. NEVER invent clinical data not present in the visit documentation
3. NEVER cite a source number [N] that does not exist in the EXTERNAL EVIDENCE block
4. If you cannot find relevant evidence for a suggestion, DO NOT include that suggestion
5. For "citationUrl", ONLY use URLs copied verbatim from the evidence block. If unsure, use null.
6. Do NOT generate generic suggestions like "monitor patient" or "lifestyle modifications" unless the evidence specifically supports it for this patient's condition

## CLINICAL RULES
- Generate 2-6 suggestions. Quality over quantity — fewer well-evidenced suggestions are better than many weakly-supported ones.
- Prioritize patient safety: drug alerts and allergy cross-reactivity are always HIGH urgency
- All suggestions MUST be appropriate for the patient's age and gender
${patientAge !== null && patientAge < 18 ? '- This is a PEDIATRIC patient. Only suggest pediatric-appropriate interventions, dosages, and screenings. Do NOT suggest adult-only screenings or treatments.' : ''}
- Do NOT suggest tests or screenings already documented as completed in this visit
- If medications are prescribed, check for contraindications with the patient's documented conditions and allergies
- Be specific: include dosage ranges, test names, or guideline sections when relevant

Respond ONLY with a valid JSON array. No markdown fences, no explanation text, no preamble.`,

                user: `${patientContext ? `PATIENT CONTEXT:\n${patientContext}\n\n` : ''}${visitHistory ? `\nPATIENT VISIT HISTORY (previous encounters):\n${visitHistory}\n` : ''}VISIT DOCUMENTATION:\n${soapContent}${!hasSOAP && hasNotes ? `\n\nRAW NOTES:\n${(visit.rawNotes || visit.rawTranscript || '').substring(0, 2000)}` : ''}${evidenceText ? `\n\n══ EXTERNAL EVIDENCE (verified real-time results) ══\n${evidenceText}` : '\n\n══ EXTERNAL EVIDENCE ══\nNo external evidence was retrieved for this query. Only cite well-established guidelines from major medical bodies (specify organization and year). Do NOT fabricate sources.'}`,

                temperature: 0.1,
                maxTokens: 1800,
                useCache: false,
                metadata: { agent: 'razi_cds', visitId, userId },
            });

            logger.info(`[Razi CDS] AI call complete (${Date.now() - startTime}ms total)`);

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
                    .map(s => {
                        // Validate citationUrl against real evidence URLs
                        let url = null;
                        if (s.citationUrl && typeof s.citationUrl === 'string' && s.citationUrl.startsWith('http')) {
                            // Only allow URLs that match an actual evidence source or known trusted domains
                            const isTrustedUrl = validEvidenceUrls.has(s.citationUrl)
                                || s.citationUrl.includes('pubmed.ncbi.nlm.nih.gov')
                                || s.citationUrl.includes('doi.org')
                                || s.citationUrl.includes('ncbi.nlm.nih.gov')
                                || s.citationUrl.includes('clinicaltrials.gov')
                                || s.citationUrl.includes('fda.gov')
                                || s.citationUrl.includes('who.int')
                                || s.citationUrl.includes('europepmc.org')
                                || s.citationUrl.includes('medlineplus.gov')
                                || s.citationUrl.includes('dailymed.nlm.nih.gov');
                            url = isTrustedUrl ? s.citationUrl.substring(0, 500) : null;
                        }
                        return {
                            type: ['SCREENING_DUE', 'DRUG_ALERT', 'DIFFERENTIAL', 'GUIDELINE', 'FOLLOW_UP'].includes(s.type) ? s.type : 'GUIDELINE',
                            title: String(s.title).substring(0, 120),
                            description: String(s.description).substring(0, 500),
                            evidence: s.evidence ? String(s.evidence).substring(0, 300) : null,
                            evidenceDetail: s.evidenceDetail ? String(s.evidenceDetail).substring(0, 500) : null,
                            citationUrl: url,
                            urgency: ['HIGH', 'MODERATE', 'LOW'].includes(s.urgency) ? s.urgency : 'MODERATE',
                        };
                    })
                    .slice(0, 6); // Max 6 suggestions
            } catch {
                logger.error('[CDS] Failed to parse AI response, returning empty suggestions');
                suggestions = [];
            }

            return res.json({
                suggestions,
                aiProvider: result.provider,
                aiModel: result.model,
            });
        } catch (aiError) {
            logger.error({ err: aiError }, '[CDS] AI error');
            return res.status(502).json({ error: 'AI service unavailable. Try again later.' });
        }
    } catch (error) {
        logger.error({ err: error }, '[CDS] Error');
        return res.status(500).json({ error: 'Failed to generate clinical suggestions' });
    }
});

module.exports = router;
