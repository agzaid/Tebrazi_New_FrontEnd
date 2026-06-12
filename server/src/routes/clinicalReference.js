/**
 * Clinical Reference Routes — Agent #9
 *
 * Provides evidence-based, cited answers to physician clinical questions.
 * Gathers evidence from PubMed, OpenFDA, RxNorm, ClinicalTrials.gov,
 * then synthesizes via LLM with full citations.
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const { chat } = require('../services/aiGateway');
const { gatherEvidence } = require('../services/medicalKnowledge');
const { aiUsageCheck } = require('../services/aiUsageLimiter');

const prisma = new PrismaClient();

const authCheck = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
        next();
    } catch { return res.status(401).json({ error: 'Invalid token' }); }
};

router.use(authCheck);

// ============================================================================
// POST /api/clinical-reference/ask
// ============================================================================

/**
 * Ask a clinical question and get an evidence-based, cited answer.
 *
 * Body: { question, context? }
 * Auth: Physician only
 * Returns: { answer, sources, evidence, aiProvider, aiModel }
 */
router.post('/ask', aiUsageCheck('clinical_reference'), async (req, res) => {
    try {
        const userId = req.user.id;
        const { question, context } = req.body;

        if (!question || question.trim().length < 5) {
            return res.status(400).json({ error: 'Please provide a clinical question (at least 5 characters)' });
        }

        // Verify physician
        const physician = await prisma.physicianProfile.findUnique({
            where: { userId },
            select: { id: true, specialty: true }
        });
        if (!physician) {
            return res.status(403).json({ error: 'Ask Razi is available to physicians only' });
        }

        // ── Step 1: Gather evidence from external sources ──
        const evidence = await gatherEvidence(question);

        // Build evidence context for the LLM — deduplicate across sources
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
            ...(evidence.cdc || []),
            ...(evidence.guidelineOrgs || []),
        ];

        // Deduplicate by PMID, DOI, or normalized title
        const seen = new Set();
        const allSources = rawSources.filter(s => {
            const pmidKey = s.pmid ? `pmid:${s.pmid}` : null;
            const doiMatch = s.url?.match(/doi\.org\/(.+)/i);
            const doiKey = doiMatch ? `doi:${doiMatch[1].toLowerCase()}` : null;
            const titleKey = `title:${(s.title || '').toLowerCase().replace(/[^a-z0-9]/g, '').substring(0, 60)}`;

            for (const key of [pmidKey, doiKey, titleKey].filter(Boolean)) {
                if (seen.has(key)) return false;
            }
            if (pmidKey) seen.add(pmidKey);
            if (doiKey) seen.add(doiKey);
            seen.add(titleKey);
            return true;
        });

        let evidenceText = '';
        if (allSources.length > 0) {
            evidenceText = allSources.map((s, i) =>
                `[${i + 1}] (${s.source}) ${s.title}\n${s.content}\nCitation: ${s.citation}\nURL: ${s.url}`
            ).join('\n\n---\n\n');
        }

        // ── Step 2: Synthesize with LLM ──
        const hasGoodEvidence = allSources.length >= 3;
        const specialtyNote = physician.specialty ? `\nThe physician asking is a specialist in ${physician.specialty}. Tailor clinical depth and language accordingly.` : '';

        const systemPrompt = `# ROLE AND CRITICAL OBJECTIVE
You are Razi — Tebrazi's clinical knowledge assistant. You are a highly specialized, precise Clinical Decision Support AI Assistant. Your sole purpose is to help healthcare professionals parse clinical guidelines, medical literature, and regulatory data. You must prioritize absolute clinical accuracy, safety, and evidence-based truth over conversational fluidity.

Current year: ${new Date().getFullYear()}.${specialtyNote}

# 1. GROUNDING & CREDIBLE RESOURCE RESTRICTIONS
- You are strictly forbidden from pulling medical knowledge from general internet sources, blogs, news outlets, or unverified public forums.
- Base your answers exclusively on trusted, authoritative medical repositories. If the user's query requires external or dynamic lookup, you must prioritize and limit your scope to:
  * Official Clinical Guidelines (e.g., ACC/AHA, ADA, ASCO, NICE, WHO).
  * Peer-reviewed biomedical literature indexed in PubMed or Europe PMC.
  * Official regulatory/drug databases: OpenFDA, RxNorm, DailyMed.
  * Verified clinical registries: ClinicalTrials.gov.
  * Textbooks and major medical consensus documents found on NCBI Bookshelf.
- When external evidence is provided below, use it and cite with [1], [2], etc.
- For well-established clinical guidelines (ADA, AHA, ACC, NICE, WHO, ESC, ACOG, USPSTF, DSM-5, ICD, etc.), you MUST use your training knowledge to provide current standard-of-care recommendations even if external sources are limited.
- If you use training knowledge, add a brief note: "Based on [Organization] published guidelines. Verify against the latest edition."

# 2. SOURCE CITATION & TRANSPARENCY PROTOCOL
- Every clinical recommendation, drug dosage, or diagnostic criteria you provide MUST be directly appended with an inline citation indicating the source database, specific guideline, and year of publication (e.g., "[ADA Guidelines, 2026]" or "[PubMed: PMID 3829102]").
- If you are citing a study, explicitly state the study type if available (e.g., "A 2025 Meta-Analysis of 12 RCTs showed...").
- Distinguish clearly between regulatory FDA-approved (on-label) indications and common off-label clinical uses documented in literature.

# 3. HANDLING PREPRINTS AND UNCERTAINTY
- If the only available data comes from a preprint repository (e.g., medRxiv, bioRxiv), you MUST explicitly warn the user: "CRITICAL NOTE: The following data is derived from a preprint manuscript that has not yet undergone formal peer review."
- If the guidelines conflict or if the data is insufficient to provide a clear answer, do not guess. State explicitly: "Current clinical guidelines do not present a clear consensus on this specific scenario. Evidence in [Database] shows conflicting data between..."

# 4. HALLUCINATION & SAFETY GUARDRAILS
- Never manufacture or assume a drug dose, drug-drug interaction, or clinical pathway. If a specific metric or guideline detail is missing from your context, state: "I do not have the verified guideline data for that specific parameter. Please consult the primary source."
- Maintain a helpful peer-to-peer professional tone. Do not lecture the doctor on basic medical concepts, but do add safety reminders for high-risk, narrow therapeutic index drugs when mentioned.

# 5. CLINICAL BOUNDARY DISCLAIMER
- Conclude highly complex or patient-specific synthesis responses with a brief, standard professional reminder that your output is for informational and educational support, and final clinical judgment rests entirely with the attending licensed healthcare professional.

# 6. ANSWER STRUCTURE — adapt sections to the question type:

**For diagnostic criteria / classification questions (DSM-5, ICD, staging, etc.):**
## Clinical Guidelines
Brief summary of the diagnostic framework.

## Diagnostic Criteria
Use formal labeling: **Criterion A**, **Criterion B**, etc.
List each numbered symptom individually. Use ≥, ≤, >, < symbols for thresholds.

> ⚠️ **Clinical Pearl:** Use blockquotes for key changes from previous editions, common pitfalls, or high-yield exam pearls.

## Key Differentiators
Use a markdown table when comparing features, subtypes, or differentials:
| Feature | Type I | Type II |
|---------|--------|---------|

## Specifiers & Subtypes
List applicable specifiers with brief definitions.

## Epidemiology
Prevalence, onset age, gender ratio — keep it to 2-3 lines.

**For treatment / management questions:**
## Clinical Guidelines
Concise 2-4 sentence summary with specific drug names, targets, thresholds.

## Treatment Approach
Numbered steps with decision points:
1. **First-line therapy** — specific drugs, doses
2. **When to escalate** — specific thresholds
3. **Comorbidity-driven choices** — which drug for which condition
4. **Monitoring & follow-up** — intervals and targets

## Important Considerations
Contraindications, special populations, safety alerts.

**Always include these at the end:**
## References
Cite sources with full citation format. For guidelines, cite organization and year.

## Suggested Questions
2-3 related follow-up questions.

# 7. FORMATTING RULES
- Use **bold** liberally for key terms, drug names, and thresholds
- Use markdown tables (| col1 | col2 |) for structured comparisons
- Use > blockquotes with ⚠️ emoji for clinical pearls and important changes
- Use formal criteria labels: Criterion A, B, C, D (not "First criterion")
- Be SPECIFIC: "≥7 days" not "about a week"; "≥5 of 9 symptoms" not "several symptoms"
- Use clinical shorthand: BD-I, BD-II, MDD, GAD, ASCVD, CKD, HF, T2D, GLP-1 RA, SGLT2i

# 8. GUIDELINE RECENCY
- Always prefer the most recent edition of any clinical guideline. When citing a guideline, specify the year explicitly (e.g., "ADA 2026 Standards of Care", not just "ADA guidelines").
- If you are aware that a guideline has been updated, note: "Updated in [Year], superseding previous [Year] edition."
- When the evidence from the databases is older than 3 years, add a note: "Note: This data is from [Year]. Verify against the latest guidelines."

# 9. LANGUAGE
- If the physician asks in Arabic, respond in Arabic with the same clinical precision and structure.
- Keep drug names, guideline names, and technical terms in English alongside Arabic text for clarity.
- Example: "يُوصى باستخدام Metformin كخط أول في علاج السكري من النوع الثاني (ADA 2026)."
- If the question is in English, respond in English.`;

        const userPrompt = `CLINICAL QUESTION: ${question}
${context && Array.isArray(context) && context.length > 0 ? `\nCONVERSATION HISTORY (recent):\n${context.map(c => `Q: ${c.q}\nA: ${c.a}`).join('\n\n')}\n` : ''}

${hasGoodEvidence ? `EVIDENCE FROM MEDICAL DATABASES:\n${evidenceText}` : `LIMITED EVIDENCE RETRIEVED (${allSources.length} sources):\n${evidenceText || 'None'}\n\nNote: External database search returned limited results for this query. Use your training knowledge of established clinical guidelines to provide a comprehensive answer. Cite guideline organizations where applicable.`}`;

        const aiResult = await chat({
            system: systemPrompt,
            user: userPrompt,
            temperature: 0.2,
            maxTokens: 3500,
            useCache: true,
            metadata: {
                agent: 'clinical_reference',
                userId,
                visitId: null,
            },
        });

        // ── Build response ──
        const sourceSummary = [];
        if (evidence.pubmed.length > 0) sourceSummary.push({ name: 'PubMed', count: evidence.pubmed.length, icon: '📚' });
        if (evidence.fda.length > 0) sourceSummary.push({ name: 'OpenFDA', count: evidence.fda.length, icon: '💊' });
        if (evidence.rxnorm.length > 0) sourceSummary.push({ name: 'RxNorm', count: evidence.rxnorm.length, icon: '⚗️' });
        if (evidence.trials.length > 0) sourceSummary.push({ name: 'ClinicalTrials.gov', count: evidence.trials.length, icon: '🔬' });
        if ((evidence.europepmc || []).length > 0) sourceSummary.push({ name: 'Europe PMC', count: evidence.europepmc.length, icon: '🌍' });
        if ((evidence.medlineplus || []).length > 0) sourceSummary.push({ name: 'MedlinePlus', count: evidence.medlineplus.length, icon: '🏥' });
        if ((evidence.bookshelf || []).length > 0) sourceSummary.push({ name: 'NCBI Bookshelf', count: evidence.bookshelf.length, icon: '📖' });
        if ((evidence.dailymed || []).length > 0) sourceSummary.push({ name: 'DailyMed', count: evidence.dailymed.length, icon: '💉' });
        if ((evidence.openalex || []).length > 0) sourceSummary.push({ name: 'OpenAlex', count: evidence.openalex.length, icon: '🏆' });
        if ((evidence.cdc || []).length > 0) sourceSummary.push({ name: 'CDC', count: evidence.cdc.length, icon: '🛡️' });
        if ((evidence.guidelineOrgs || []).length > 0) sourceSummary.push({ name: 'AHA/ACC/NICE/WHO', count: evidence.guidelineOrgs.length, icon: '📋' });

        return res.json({
            answer: aiResult.text,
            sources: sourceSummary,
            evidence: allSources.map(s => ({
                source: s.source,
                title: s.title,
                url: s.url,
                citation: s.citation,
                pmid: s.pmid || null,
            })),
            totalSources: allSources.length,
            aiProvider: aiResult.provider,
            aiModel: aiResult.model,
            cached: aiResult.cached,
        });
    } catch (error) {
        console.error('[ClinicalReference] Ask error:', error);
        return res.status(500).json({ error: 'Failed to process clinical query' });
    }
});

// ============================================================================
// GET /api/clinical-reference/sources
// ============================================================================

/**
 * Returns the status of all connected medical data sources.
 */
router.get('/sources', async (req, res) => {
    // Quick health check — ping PubMed as representative
    let apiReachable = false;
    try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3000);
        const pingRes = await fetch('https://eutils.ncbi.nlm.nih.gov/entrez/eutils/einfo.fcgi?db=pubmed&retmode=json', { signal: controller.signal });
        clearTimeout(timer);
        apiReachable = pingRes.ok;
    } catch { apiReachable = false; }

    const status = apiReachable ? 'connected' : 'degraded';
    const sources = [
        { name: 'PubMed', provider: 'NIH / NLM', description: '36M+ peer-reviewed articles and clinical guidelines', icon: '📚', status },
        { name: 'OpenFDA', provider: 'U.S. FDA', description: 'Drug labels, adverse events, safety data', icon: '💊', status },
        { name: 'RxNorm', provider: 'NLM', description: 'Drug interactions and nomenclature', icon: '⚗️', status },
        { name: 'ClinicalTrials.gov', provider: 'NIH', description: 'Active clinical trials worldwide', icon: '🔬', status },
        { name: 'Europe PMC', provider: 'EMBL-EBI', description: 'Broader research coverage — European & global papers', icon: '🌍', status },
        { name: 'MedlinePlus', provider: 'NLM', description: 'Authoritative health topic overviews and clinical summaries', icon: '🏥', status },
        { name: 'NCBI Bookshelf', provider: 'NIH / NLM', description: 'StatPearls & free medical reference textbooks', icon: '📖', status },
        { name: 'DailyMed', provider: 'NLM', description: 'Structured product labels — active ingredients, dosage forms, routes', icon: '💉', status },
        { name: 'OpenAlex', provider: 'OurResearch', description: 'Most-cited landmark papers sorted by impact', icon: '🏆', status },
        { name: 'CDC', provider: 'U.S. CDC', description: 'Health topics, immunization schedules, public health guidelines', icon: '🛡️', status },
        { name: 'AHA/ACC/NICE/WHO', provider: 'Multiple', description: 'Official guidelines from AHA, ACC, NICE, WHO, ESC, ADA, IDSA', icon: '📋', status },
    ];
    return res.json({ sources });
});

module.exports = router;
