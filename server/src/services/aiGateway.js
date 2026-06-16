/**
 * AI Gateway Service — Tebrazi
 * 
 * Centralized AI service with:
 *  - Provider routing (OpenAI → Gemini → MicroMind fallback chain)
 *  - Response caching (in-memory, TTL-based)
 *  - Audit logging to AiAuditLog model
 *  - Cost tracking per call
 *  - Drug interaction checking via OpenFDA + LLM
 */

const crypto = require('crypto');
const prisma = require('../lib/prisma');

// ── Provider Costs (USD per 1K tokens) ──
const COST_TABLE = {
    'gpt-4o':            { input: 0.0025, output: 0.01 },
    'gpt-4o-mini':       { input: 0.00015, output: 0.0006 },
    'gemini-2.0-flash':  { input: 0.0001, output: 0.0004 },
    'whisper-1':         { perMinute: 0.006 },
};

// ── LRU Cache with periodic sweep ──
const cache = new Map();
const CACHE_TTL = parseInt(process.env.AI_CACHE_TTL_MS) || 3600000;
const CACHE_MAX_SIZE = 200;

function getCacheKey(prompt) {
    return crypto.createHash('sha256').update(JSON.stringify(prompt)).digest('hex');
}

function getFromCache(key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL) { cache.delete(key); return null; }
    // LRU: move to end (most recently used)
    cache.delete(key);
    cache.set(key, entry);
    return entry.data;
}

function setCache(key, data) {
    // If key exists, delete first to maintain LRU order
    if (cache.has(key)) cache.delete(key);
    cache.set(key, { data, ts: Date.now() });
    // Evict oldest entries if over max size
    while (cache.size > CACHE_MAX_SIZE) {
        const oldest = cache.keys().next().value;
        cache.delete(oldest);
    }
}

// Periodic cache sweep — remove expired entries every 5 minutes
setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of cache) {
        if (now - entry.ts > CACHE_TTL) cache.delete(key);
    }
}, 5 * 60 * 1000).unref();

// ── Singleton AI SDK clients (reuse HTTP connections) ──
let _openaiClient = null;
function getOpenAIClient() {
    if (!_openaiClient) {
        const OpenAI = require('openai');
        _openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    }
    return _openaiClient;
}

let _geminiClient = null;
function getGeminiClient() {
    if (!_geminiClient) {
        const { GoogleGenerativeAI } = require('@google/generative-ai');
        _geminiClient = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    }
    return _geminiClient;
}

/**
 * Retry a function with exponential backoff.
 * @param {Function} fn - Async function to retry
 * @param {number} maxRetries - Max retry attempts (default 2 = 3 total attempts)
 * @param {number} baseDelayMs - Initial delay in ms (default 1000)
 * @returns {Promise} Result of fn()
 */
async function withRetry(fn, maxRetries = 2, baseDelayMs = 1000) {
    let lastError;
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await fn();
        } catch (err) {
            lastError = err;
            // Don't retry on client errors (4xx equivalent) or prompt validation errors
            if (err.message?.includes('Prompt too long') ||
                err.status === 400 || err.status === 401 || err.status === 403 ||
                err.code === 'invalid_api_key') {
                throw err; // Don't retry, fail fast
            }
            if (attempt < maxRetries) {
                const delay = baseDelayMs * Math.pow(2, attempt) + Math.random() * 500;
                await new Promise(resolve => setTimeout(resolve, delay));
            }
        }
    }
    throw lastError;
}

// ── Audit Logger ──
async function logAudit({ agent, provider, model, userId, inputHash, tokensUsed, costUsd, latencyMs, success, errorMsg, cached, metadata }) {
    try {
        await prisma.aiAuditLog.create({
            data: { agent, provider, model, userId, inputHash, tokensUsed, costUsd, latencyMs, success, errorMsg, cached, metadata }
        });
    } catch (e) {
        console.error('[AI Gateway] Audit log error:', e.message);
    }
}

// ══════════════════════════════════════════════════════════════
// OPENAI PROVIDER
// ══════════════════════════════════════════════════════════════

async function chatOpenAI({ system, user, model, temperature, maxTokens }) {
    const client = getOpenAIClient();
    const mdl = model || process.env.OPENAI_MODEL || 'gpt-4o';

    const completion = await client.chat.completions.create({
        model: mdl,
        messages: [
            { role: 'system', content: system },
            { role: 'user', content: user }
        ],
        temperature: temperature ?? 0.3,
        max_tokens: maxTokens || 2000,
    }, { timeout: 30000 });

    const choice = completion.choices?.[0];
    const usage = completion.usage || {};
    const tokens = (usage.prompt_tokens || 0) + (usage.completion_tokens || 0);
    const cost = COST_TABLE[mdl]
        ? ((usage.prompt_tokens || 0) / 1000 * COST_TABLE[mdl].input) + ((usage.completion_tokens || 0) / 1000 * COST_TABLE[mdl].output)
        : null;

    return {
        text: choice?.message?.content || '',
        provider: 'openai',
        model: mdl,
        tokensUsed: tokens,
        costUsd: cost ? parseFloat(cost.toFixed(6)) : null,
    };
}

async function transcribeOpenAI({ audio, language }) {
    const client = getOpenAIClient();
    const fs = require('fs');
    const path = require('path');
    const os = require('os');

    // Write buffer to temp file (Whisper API requires a file)
    const tmpPath = path.join(os.tmpdir(), `tebrazi_audio_${Date.now()}.webm`);
    fs.writeFileSync(tmpPath, audio);

    try {
        // Build Whisper options — omit language to enable auto-detection
        const whisperOptions = {
            model: 'whisper-1',
            file: fs.createReadStream(tmpPath),
            response_format: 'verbose_json',
            // Medical dictation prompt improves accuracy for clinical terminology
            prompt: 'Medical clinical dictation. Patient presents with symptoms. Assessment, diagnosis, treatment plan, medications, follow-up.',
        };
        // Only set language if explicitly provided (otherwise Whisper auto-detects)
        if (language) {
            whisperOptions.language = language;
        }

        const transcription = await client.audio.transcriptions.create(whisperOptions, { timeout: 60000 });

        const durationMin = (transcription.duration || 0) / 60;
        const cost = durationMin * (COST_TABLE['whisper-1']?.perMinute || 0.006);

        return {
            text: transcription.text || '',
            duration: transcription.duration || 0,
            language: transcription.language || language,
            provider: 'openai',
            model: 'whisper-1',
            costUsd: parseFloat(cost.toFixed(6)),
        };
    } finally {
        fs.unlinkSync(tmpPath);
    }
}

// ══════════════════════════════════════════════════════════════
// GEMINI PROVIDER
// ══════════════════════════════════════════════════════════════

async function chatGemini({ system, user, model, temperature, maxTokens }) {
    const genAI = getGeminiClient();
    const mdl = model || process.env.GEMINI_MODEL || 'gemini-2.0-flash';

    const genModel = genAI.getGenerativeModel({
        model: mdl,
        systemInstruction: system,
    });

    const result = await Promise.race([
        genModel.generateContent({
            contents: [{ role: 'user', parts: [{ text: user }] }],
            generationConfig: {
                temperature: temperature ?? 0.3,
                maxOutputTokens: maxTokens || 2000,
            },
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('Gemini timeout after 30s')), 30000))
    ]);

    const response = result.response;
    const text = response.text() || '';
    const usage = response.usageMetadata || {};
    const tokens = (usage.promptTokenCount || 0) + (usage.candidatesTokenCount || 0);
    const cost = COST_TABLE[mdl]
        ? ((usage.promptTokenCount || 0) / 1000 * COST_TABLE[mdl].input) + ((usage.candidatesTokenCount || 0) / 1000 * COST_TABLE[mdl].output)
        : null;

    return {
        text,
        provider: 'gemini',
        model: mdl,
        tokensUsed: tokens,
        costUsd: cost ? parseFloat(cost.toFixed(6)) : null,
    };
}

// ══════════════════════════════════════════════════════════════
// MICROMIND PROVIDER (existing — fallback)
// ══════════════════════════════════════════════════════════════

async function chatMicroMind({ system, user }) {
    const url = `${process.env.AI_API_URL}/api/v1/prediction/${process.env.AI_CHATFLOW_ID}`;
    // IMPORTANT: Only send the user question to MicroMind, NOT the system prompt.
    // The system prompt may contain patient health records (PHI) that should not
    // be sent to external chatflow APIs without proper data handling agreements.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    try {
        const response = await fetch(url, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${process.env.AI_API_KEY}`,
            },
            body: JSON.stringify({ question: user }),
            signal: controller.signal,
        });

        if (!response.ok) throw new Error(`MicroMind API error: ${response.status}`);
        const data = await response.json();

        return {
            text: data.text || '',
            provider: 'micromind',
            model: 'micromind-agent',
            tokensUsed: null,
            costUsd: null,
        };
    } finally {
        clearTimeout(timeoutId);
    }
}

// ══════════════════════════════════════════════════════════════
// DRUG INTERACTION DATA SOURCES
// ══════════════════════════════════════════════════════════════

function drugCombinations(drugs) {
    const pairs = [];
    for (let i = 0; i < drugs.length; i++) {
        for (let j = i + 1; j < drugs.length; j++) {
            pairs.push([drugs[i], drugs[j]]);
        }
    }
    return pairs;
}

/**
 * Stage 1A: OpenFDA Drug Labeling API — Clinical interaction warnings
 * Queries actual drug label text for interaction warnings between drug pairs.
 * This is reliable clinical data from FDA-approved drug labels.
 */
async function checkDrugsViaFDALabels(drugs) {
    const pairs = drugCombinations(drugs);
    const results = [];

    for (const [drug1, drug2] of pairs) {
        try {
            const url = `https://api.fda.gov/drug/label.json?search=drug_interactions:"${encodeURIComponent(drug1)}"+AND+drug_interactions:"${encodeURIComponent(drug2)}"&limit=2`;
            const r = await fetch(url);
            if (r.ok) {
                const data = await r.json();
                if (data.results && data.results.length > 0) {
                    let interactionText = '';
                    for (const label of data.results) {
                        const sections = label.drug_interactions || [];
                        for (const section of sections) {
                            const lower = section.toLowerCase();
                            if (lower.includes(drug1.toLowerCase()) || lower.includes(drug2.toLowerCase())) {
                                interactionText += section.substring(0, 300) + ' ';
                                break;
                            }
                        }
                    }
                    if (interactionText.trim()) {
                        results.push({
                            drug1, drug2,
                            labelText: interactionText.trim().substring(0, 600),
                            source: 'fda_label',
                        });
                    }
                }
            }
        } catch (e) {
            console.error(`[AI Gateway] FDA Label error for ${drug1}+${drug2}:`, e.message);
        }
    }
    return results;
}

/**
 * Stage 1B: OpenFDA Adverse Event API — Supplementary data
 * Reports co-occurrence in adverse events (less reliable, but adds context).
 */
async function checkDrugsViaFDAEvents(drugs) {
    const pairs = drugCombinations(drugs);
    const results = [];

    for (const [drug1, drug2] of pairs) {
        try {
            const url = `https://api.fda.gov/drug/event.json?search=patient.drug.medicinalproduct:"${encodeURIComponent(drug1)}"+AND+patient.drug.medicinalproduct:"${encodeURIComponent(drug2)}"&limit=3`;
            const r = await fetch(url);
            if (r.ok) {
                const data = await r.json();
                if (data.results && data.results.length > 0) {
                    const reactions = [];
                    for (const event of data.results) {
                        if (event.patient?.reaction) {
                            for (const rx of event.patient.reaction) {
                                if (rx.reactionmeddrapt && !reactions.includes(rx.reactionmeddrapt)) {
                                    reactions.push(rx.reactionmeddrapt);
                                }
                            }
                        }
                    }
                    results.push({
                        drug1, drug2,
                        eventCount: data.meta?.results?.total || data.results.length,
                        reactions: reactions.slice(0, 5),
                        source: 'fda_events',
                    });
                }
            }
        } catch (e) {
            console.error(`[AI Gateway] FDA Event error for ${drug1}+${drug2}:`, e.message);
        }
    }
    return results;
}

// ══════════════════════════════════════════════════════════════
// PUBLIC API — chat()
// ══════════════════════════════════════════════════════════════

/**
 * Send a chat completion request to the AI provider chain.
 * 
 * @param {Object} options
 * @param {string} options.system - System prompt
 * @param {string} options.user - User prompt
 * @param {string} [options.model] - Model override
 * @param {number} [options.temperature=0.3] - Temperature
 * @param {number} [options.maxTokens=2000] - Max tokens
 * @param {boolean} [options.useCache=true] - Cache responses
 * @param {Object} [options.metadata] - { agent, visitId, etc. }
 * @returns {Object} { text, provider, model, tokensUsed, costUsd, cached }
 */
async function chat(options) {
    const { system, user, model, temperature, maxTokens, useCache = true, metadata = {} } = options;

    // Validate prompt length to prevent cost abuse
    const MAX_PROMPT_LENGTH = 50000; // ~12.5K tokens
    if (user && user.length > MAX_PROMPT_LENGTH) {
        throw new Error(`Prompt too long (${user.length} chars, max ${MAX_PROMPT_LENGTH})`);
    }
    if (system && system.length > MAX_PROMPT_LENGTH) {
        throw new Error(`System prompt too long (${system.length} chars, max ${MAX_PROMPT_LENGTH})`);
    }

    const start = Date.now();
    const inputHash = crypto.createHash('sha256').update(system + user).digest('hex');

    // Check cache
    if (useCache) {
        const cached = getFromCache(inputHash);
        if (cached) {
            if (metadata.userId) {
                logAudit({ agent: metadata.agent || 'chat', provider: cached.provider, model: cached.model, userId: metadata.userId, inputHash, tokensUsed: 0, costUsd: 0, latencyMs: Date.now() - start, success: true, cached: true, metadata });
            }
            return { ...cached, cached: true };
        }
    }

    const primary = process.env.AI_PRIMARY_PROVIDER || 'openai';
    const fallback = process.env.AI_FALLBACK_PROVIDER || 'gemini';
    const maxRetries = parseInt(process.env.AI_MAX_RETRIES) || 2;

    // ── Smart Model Routing ──
    // Each agent maps to a cost-effective default provider.
    // Premium (GPT-4o) is used only when explicitly requested or for complex tasks.
    const AGENT_MODEL_DEFAULTS = {
        soap:               { provider: 'gemini', model: 'gemini-2.0-flash' },
        icd_coder:          { provider: 'gemini', model: 'gemini-2.0-flash' },
        drug_check:         { provider: 'gemini', model: 'gemini-2.0-flash' },
        scribe:             { provider: 'openai', model: 'whisper-1' },  // Whisper only
        smart_reply:        { provider: 'gemini', model: 'gemini-2.0-flash' },
        health_chat:        { provider: 'gemini', model: 'gemini-2.0-flash' },
        cds:                { provider: 'openai', model: 'gpt-4o' },     // Complex reasoning
        clinical_reference: { provider: 'openai', model: 'gpt-4o' },     // Citation synthesis
        // 'enhance' prefix = doctor explicitly requested premium
        'soap_enhanced':    { provider: 'openai', model: 'gpt-4o' },
    };

    // Determine provider chain: use agent-specific default OR env override OR explicit model
    let agentConfig = null;
    if (!model && metadata.agent && AGENT_MODEL_DEFAULTS[metadata.agent]) {
        agentConfig = AGENT_MODEL_DEFAULTS[metadata.agent];
    }

    let providerChain;
    if (agentConfig) {
        // Agent-specific routing: try agent default first, then fallback chain
        providerChain = [agentConfig.provider, primary, fallback, 'micromind'].filter((v, i, a) => a.indexOf(v) === i);
    } else {
        providerChain = [primary, fallback, 'micromind'].filter((v, i, a) => a.indexOf(v) === i);
    }

    const providerFns = { openai: chatOpenAI, gemini: chatGemini, micromind: chatMicroMind };

    let lastError = null;

    for (const providerName of providerChain) {
        const fn = providerFns[providerName];
        if (!fn) continue;

        // Check if API key is configured
        if (providerName === 'openai' && !process.env.OPENAI_API_KEY) continue;
        if (providerName === 'gemini' && !process.env.GEMINI_API_KEY) continue;
        if (providerName === 'micromind' && !process.env.AI_API_KEY) continue;

        try {
            const result = await withRetry(
                () => fn({ system, user, model, temperature, maxTokens }),
                maxRetries
            );
            const latencyMs = Date.now() - start;

            // Cache result
            if (useCache) setCache(inputHash, result);

            // Audit log
            if (metadata.userId) {
                logAudit({
                    agent: metadata.agent || 'chat',
                    provider: result.provider,
                    model: result.model,
                    userId: metadata.userId,
                    inputHash,
                    tokensUsed: result.tokensUsed,
                    costUsd: result.costUsd,
                    latencyMs,
                    success: true,
                    cached: false,
                    metadata,
                });
            }

            return { ...result, cached: false };
        } catch (err) {
            lastError = err;
            console.error(`[AI Gateway] ${providerName} failed after retries:`, err.message);
        }
    }

    // All providers failed
    const latencyMs = Date.now() - start;
    if (metadata.userId) {
        logAudit({
            agent: metadata.agent || 'chat',
            provider: 'none',
            model: null,
            userId: metadata.userId,
            inputHash,
            tokensUsed: 0,
            costUsd: 0,
            latencyMs,
            success: false,
            errorMsg: lastError?.message || 'All providers failed',
            cached: false,
            metadata,
        });
    }

    throw new Error(`AI Gateway: All providers failed. Last error: ${lastError?.message}`);
}

// ══════════════════════════════════════════════════════════════
// PUBLIC API — transcribe()
// ══════════════════════════════════════════════════════════════

/**
 * Transcribe audio buffer to text.
 * Currently only OpenAI Whisper is supported.
 */
async function transcribe(options) {
    const { audio, language, metadata = {} } = options;
    const start = Date.now();
    const inputHash = crypto.createHash('sha256').update(audio).digest('hex');

    if (!process.env.OPENAI_API_KEY) {
        throw new Error('Transcription requires OPENAI_API_KEY (Whisper API)');
    }

    try {
        const result = await withRetry(() => transcribeOpenAI({ audio, language }), 1);
        const latencyMs = Date.now() - start;

        if (metadata.userId) {
            logAudit({
                agent: metadata.agent || 'scribe',
                provider: 'openai',
                model: 'whisper-1',
                userId: metadata.userId,
                inputHash,
                tokensUsed: null,
                costUsd: result.costUsd,
                latencyMs,
                success: true,
                cached: false,
                metadata,
            });
        }

        return result;
    } catch (err) {
        const latencyMs = Date.now() - start;
        if (metadata.userId) {
            logAudit({
                agent: metadata.agent || 'scribe',
                provider: 'openai',
                model: 'whisper-1',
                userId: metadata.userId,
                inputHash,
                tokensUsed: 0,
                costUsd: 0,
                latencyMs,
                success: false,
                errorMsg: err.message,
                cached: false,
                metadata,
            });
        }
        throw err;
    }
}

// ══════════════════════════════════════════════════════════════
// PUBLIC API — checkDrugs()
// ══════════════════════════════════════════════════════════════

/**
 * Multi-stage drug interaction checking:
 *  Stage 1A: OpenFDA Drug Labeling (clinical interaction text from drug labels)
 *  Stage 1B: OpenFDA Adverse Events (supplementary co-occurrence data)
 *  Stage 2:  LLM clinical reasoning (severity, recommendations, cross-reactivity)
 *  Stage 3:  Allergy cross-check (string matching + LLM for cross-reactive drugs)
 */
async function checkDrugs(options) {
    const { drugs, patientAllergies = [], patientConditions = [], metadata = {} } = options;
    const start = Date.now();

    if (!drugs || drugs.length < 2) {
        return { interactions: [], drugsChecked: drugs, message: 'Need at least 2 drugs to check' };
    }

    // Stage 1A: FDA Drug Label lookup (primary — actual clinical data)
    const labelResults = await checkDrugsViaFDALabels(drugs);

    // Stage 1B: FDA Adverse Events (supplementary — adds reaction data)
    const eventResults = await checkDrugsViaFDAEvents(drugs);

    // Merge: combine label + event data by drug pair
    const pairMap = new Map();
    for (const r of labelResults) {
        const key = [r.drug1, r.drug2].sort().join('|');
        pairMap.set(key, { ...r });
    }
    for (const r of eventResults) {
        const key = [r.drug1, r.drug2].sort().join('|');
        if (pairMap.has(key)) {
            const existing = pairMap.get(key);
            existing.eventCount = r.eventCount;
            existing.reactions = r.reactions;
        } else {
            // Only event data — lower confidence
            pairMap.set(key, { ...r });
        }
    }
    const mergedResults = Array.from(pairMap.values());

    // Stage 2: LLM reasoning for severity, recommendations, and cross-reactivity
    let enrichedInteractions = [];

    // Build LLM prompt with all available data
    const hasData = mergedResults.length > 0;
    const hasAllergies = patientAllergies.length > 0;

    if (hasData || hasAllergies) {
        try {
            const fdaContext = mergedResults.length > 0
                ? `FDA interaction data:\n${JSON.stringify(mergedResults, null, 1)}`
                : 'No FDA interaction data found for these drug pairs.';

            const allergyContext = patientAllergies.length > 0
                ? `Patient allergies: ${patientAllergies.join(', ')}`
                : 'Patient allergies: None documented';

            const conditionContext = patientConditions.length > 0
                ? `Patient conditions: ${patientConditions.join(', ')}`
                : 'Patient conditions: None documented';

            const reasoningResult = await chat({
                system: `You are a clinical pharmacist AI assistant. Your job is to analyze drug interactions AND allergy cross-reactivity for patient safety.

TASK 1 — DRUG INTERACTIONS:
For each confirmed drug interaction from the FDA data, provide severity and recommendations.

TASK 2 — ALLERGY CROSS-REACTIVITY:
Check if ANY of the patient's allergies are cross-reactive with ANY drug being taken. Common cross-reactivity groups include:
- Penicillin class: Amoxicillin, Ampicillin, Piperacillin, Dicloxacillin (5-10% cross-react with Cephalosporins)
- Sulfonamide: Sulfamethoxazole, Sulfasalazine (may cross-react with Celecoxib, Thiazides)
- NSAID: Ibuprofen, Naproxen, Aspirin, Diclofenac, Ketorolac (cross-reactive class)
- Opioid: Codeine, Morphine, Oxycodone, Hydrocodone (cross-reactive class)
- Statin: Atorvastatin, Simvastatin, Rosuvastatin (rare cross-reactivity)
- ACE inhibitor: Lisinopril, Enalapril, Ramipril (cross-reactive class)

TASK 3 — DRUG-CONDITION CONTRAINDICATIONS:
Check if any drug is contraindicated given the patient's conditions.

Return a JSON array of interaction/warning objects. Each object must have:
- drug1: first drug name (or drug name for allergy/condition warning)
- drug2: second drug name, OR "ALLERGY: [allergen]" for allergy warnings, OR "CONDITION: [condition]" for condition warnings
- severity: "HIGH", "MODERATE", or "LOW"
- description: Brief clinical description
- recommendation: Actionable recommendation
- alternatives: Array of 1-2 alternative drugs if applicable, or empty array

Return ONLY the JSON array. No markdown, no explanation. Return an empty array [] if nothing found.`,

                user: `All drugs being checked: ${drugs.join(', ')}

${fdaContext}

${allergyContext}
${conditionContext}`,
                temperature: 0.1,
                maxTokens: 2000,
                useCache: false, // Always fresh for drug checks
                metadata: { ...metadata, agent: 'drug_check' },
            });

            // Parse LLM response
            try {
                const cleaned = reasoningResult.text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
                enrichedInteractions = JSON.parse(cleaned);
                if (!Array.isArray(enrichedInteractions)) enrichedInteractions = [];
            } catch {
                // Fallback: map FDA results without LLM enrichment
                enrichedInteractions = mergedResults.map(r => ({
                    drug1: r.drug1,
                    drug2: r.drug2,
                    severity: r.source === 'fda_label' ? 'MODERATE' : (r.eventCount > 100 ? 'HIGH' : r.eventCount > 20 ? 'MODERATE' : 'LOW'),
                    description: r.labelText || `FDA reports ${r.eventCount || '?'} adverse events. Reactions: ${(r.reactions || []).join(', ')}`,
                    recommendation: 'Review patient history and monitor closely.',
                    alternatives: [],
                }));
            }
        } catch (err) {
            // LLM failed — use FDA data with basic severity mapping
            console.error('[AI Gateway] Drug reasoning LLM error:', err.message);
            enrichedInteractions = mergedResults.map(r => ({
                drug1: r.drug1,
                drug2: r.drug2,
                severity: r.source === 'fda_label' ? 'MODERATE' : (r.eventCount > 100 ? 'HIGH' : r.eventCount > 20 ? 'MODERATE' : 'LOW'),
                description: r.labelText || `FDA reports ${r.eventCount || '?'} adverse events. Reactions: ${(r.reactions || []).join(', ')}`,
                recommendation: 'Review patient history and monitor closely.',
                alternatives: [],
            }));
        }
    }

    // Stage 3: Basic allergy string-match fallback (catches exact matches the LLM might miss)
    const allergyWarnings = [];
    for (const drug of drugs) {
        for (const allergy of patientAllergies) {
            if (drug.toLowerCase().includes(allergy.toLowerCase()) || allergy.toLowerCase().includes(drug.toLowerCase())) {
                // Only add if LLM didn't already catch it
                const alreadyCaught = enrichedInteractions.some(i =>
                    i.drug1?.toLowerCase() === drug.toLowerCase() && (i.drug2 || '').toLowerCase().includes(allergy.toLowerCase())
                );
                if (!alreadyCaught) {
                    allergyWarnings.push({
                        drug1: drug,
                        drug2: `ALLERGY: ${allergy}`,
                        severity: 'HIGH',
                        description: `Patient has a documented allergy to ${allergy}. ${drug} may cause an allergic reaction.`,
                        recommendation: 'DO NOT prescribe. Consider alternatives.',
                        alternatives: [],
                    });
                }
            }
        }
    }

    const allInteractions = [...allergyWarnings, ...enrichedInteractions];
    const latencyMs = Date.now() - start;

    // Audit log
    if (metadata.userId) {
        logAudit({
            agent: 'drug_check',
            provider: mergedResults.length > 0 ? 'fda_label+llm' : 'llm_only',
            model: null,
            userId: metadata.userId,
            inputHash: crypto.createHash('sha256').update(drugs.join(',')).digest('hex'),
            tokensUsed: null,
            costUsd: null,
            latencyMs,
            success: true,
            cached: false,
            metadata,
        });
    }

    return {
        interactions: allInteractions,
        drugsChecked: drugs,
        message: allInteractions.length > 0
            ? `${allInteractions.length} interaction(s) found`
            : 'No known interactions detected',
    };
}

// ══════════════════════════════════════════════════════════════
// EXPORTS
// ══════════════════════════════════════════════════════════════

module.exports = { chat, transcribe, checkDrugs };
