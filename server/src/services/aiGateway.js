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
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// ── Provider Costs (USD per 1K tokens) ──
const COST_TABLE = {
    'gpt-4o':            { input: 0.0025, output: 0.01 },
    'gpt-4o-mini':       { input: 0.00015, output: 0.0006 },
    'gemini-2.0-flash':  { input: 0.0001, output: 0.0004 },
    'whisper-1':         { perMinute: 0.006 },
};

// ── In-memory cache ──
const cache = new Map();
const CACHE_TTL = parseInt(process.env.AI_CACHE_TTL_MS) || 3600000;

function getCacheKey(prompt) {
    return crypto.createHash('sha256').update(JSON.stringify(prompt)).digest('hex');
}

function getFromCache(key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL) { cache.delete(key); return null; }
    return entry.data;
}

function setCache(key, data) {
    cache.set(key, { data, ts: Date.now() });
    // Prune cache if too large (>500 entries)
    if (cache.size > 500) {
        const oldest = cache.keys().next().value;
        cache.delete(oldest);
    }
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
    const OpenAI = require('openai');
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const mdl = model || process.env.OPENAI_MODEL || 'gpt-4o';

    const completion = await client.chat.completions.create({
        model: mdl,
        messages: [
            { role: 'system', content: system },
            { role: 'user', content: user }
        ],
        temperature: temperature ?? 0.3,
        max_tokens: maxTokens || 2000,
    });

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
    const OpenAI = require('openai');
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    const fs = require('fs');
    const path = require('path');
    const os = require('os');

    // Write buffer to temp file (Whisper API requires a file)
    const tmpPath = path.join(os.tmpdir(), `tebrazi_audio_${Date.now()}.webm`);
    fs.writeFileSync(tmpPath, audio);

    try {
        const transcription = await client.audio.transcriptions.create({
            model: 'whisper-1',
            file: fs.createReadStream(tmpPath),
            language: language || 'en',
            response_format: 'verbose_json',
        });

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
    const { GoogleGenerativeAI } = require('@google/generative-ai');
    const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
    const mdl = model || process.env.GEMINI_MODEL || 'gemini-2.0-flash';

    const genModel = genAI.getGenerativeModel({
        model: mdl,
        systemInstruction: system,
    });

    const result = await genModel.generateContent({
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: {
            temperature: temperature ?? 0.3,
            maxOutputTokens: maxTokens || 2000,
        },
    });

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
    const response = await fetch(url, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${process.env.AI_API_KEY}`,
        },
        body: JSON.stringify({ question: `${system}\n\n${user}` }),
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
}

// ══════════════════════════════════════════════════════════════
// OPENFDA — Drug Interaction Lookup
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

async function checkDrugsViaFDA(drugs) {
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
                        source: 'openfda',
                    });
                }
            }
        } catch (e) {
            console.error(`[AI Gateway] OpenFDA error for ${drug1}+${drug2}:`, e.message);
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

        for (let attempt = 0; attempt < maxRetries; attempt++) {
            try {
                const result = await fn({ system, user, model, temperature, maxTokens });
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
                console.error(`[AI Gateway] ${providerName} attempt ${attempt + 1} failed:`, err.message);
            }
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
        const result = await transcribeOpenAI({ audio, language });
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
 * Two-stage drug interaction checking:
 *  Stage 1: OpenFDA adverse event lookup
 *  Stage 2: LLM contextual reasoning (severity, recommendation)
 */
async function checkDrugs(options) {
    const { drugs, patientAllergies = [], patientConditions = [], metadata = {} } = options;
    const start = Date.now();

    if (!drugs || drugs.length < 2) {
        return { interactions: [], drugsChecked: drugs, message: 'Need at least 2 drugs to check' };
    }

    // Stage 1: OpenFDA lookup
    const fdaResults = await checkDrugsViaFDA(drugs);

    // Stage 2: LLM reasoning for severity and recommendations
    let enrichedInteractions = [];

    if (fdaResults.length > 0) {
        try {
            const reasoningResult = await chat({
                system: `You are a clinical pharmacist AI. Analyze drug interactions and provide severity assessments.
For each interaction, respond with a JSON array of objects with these fields:
- drug1: first drug name
- drug2: second drug name
- severity: "HIGH", "MODERATE", or "LOW"
- description: Brief clinical description of the interaction
- recommendation: Actionable recommendation for the physician
- alternatives: Array of 1-2 alternative drugs if applicable, or empty array

Consider the patient's specific conditions and allergies when assessing severity.
Respond ONLY with the JSON array, no markdown or explanation.`,
                user: `FDA adverse event data:\n${JSON.stringify(fdaResults)}\n\nPatient allergies: ${patientAllergies.join(', ') || 'None'}\nPatient conditions: ${patientConditions.join(', ') || 'None'}\nAll drugs being checked: ${drugs.join(', ')}`,
                temperature: 0.1,
                maxTokens: 1500,
                useCache: true,
                metadata: { ...metadata, agent: 'drug_check' },
            });

            // Parse LLM response
            try {
                const cleaned = reasoningResult.text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
                enrichedInteractions = JSON.parse(cleaned);
            } catch {
                // Fallback: map FDA results without LLM enrichment
                enrichedInteractions = fdaResults.map(r => ({
                    drug1: r.drug1,
                    drug2: r.drug2,
                    severity: r.eventCount > 100 ? 'HIGH' : r.eventCount > 20 ? 'MODERATE' : 'LOW',
                    description: `FDA reports ${r.eventCount} adverse events. Reactions: ${r.reactions.join(', ')}`,
                    recommendation: 'Review patient history and monitor closely.',
                    alternatives: [],
                }));
            }
        } catch (err) {
            // LLM failed — use FDA data with basic severity mapping
            console.error('[AI Gateway] Drug reasoning LLM error:', err.message);
            enrichedInteractions = fdaResults.map(r => ({
                drug1: r.drug1,
                drug2: r.drug2,
                severity: r.eventCount > 100 ? 'HIGH' : r.eventCount > 20 ? 'MODERATE' : 'LOW',
                description: `FDA reports ${r.eventCount} adverse events. Reactions: ${r.reactions.join(', ')}`,
                recommendation: 'Review patient history and monitor closely.',
                alternatives: [],
            }));
        }
    }

    // Also run basic allergy check against drug names
    const allergyWarnings = [];
    for (const drug of drugs) {
        for (const allergy of patientAllergies) {
            if (drug.toLowerCase().includes(allergy.toLowerCase()) || allergy.toLowerCase().includes(drug.toLowerCase())) {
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

    const allInteractions = [...allergyWarnings, ...enrichedInteractions];
    const latencyMs = Date.now() - start;

    // Audit log
    if (metadata.userId) {
        logAudit({
            agent: 'drug_check',
            provider: fdaResults.length > 0 ? 'openfda+llm' : 'openfda',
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
