const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const { aiUsageCheck } = require('../services/aiUsageLimiter');

/**
 * AI Routes — Phase 2: RAG Health Assistant + Smart Reply
 * 
 * Upgraded from MicroMind-only proxy to:
 *  - RAG-powered health assistant with patient context injection
 *  - Conversation history persistence
 *  - Smart Reply for physician messages
 *  - Medical guardrails and action triggers
 */

const AI_API_URL = process.env.AI_API_URL || 'https://dev.aimicromind.com';
const AI_API_KEY = process.env.AI_API_KEY;
const DEFAULT_CHATFLOW_ID = process.env.AI_CHATFLOW_ID;

// Auth middleware
const authCheck = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
        next();
    } catch { return res.status(401).json({ error: 'Invalid token' }); }
};

// ============================================================================
// PHASE 2A: RAG HEALTH ASSISTANT
// ============================================================================

/**
 * POST /api/v1/ai/health-chat
 * RAG-powered health assistant. Loads patient's full health context,
 * injects into system prompt, maintains conversation history.
 * 
 * Body: { question: string, sessionId?: string }
 * Returns: { text, source, sessionId, action? }
 */
router.post('/health-chat', authCheck, aiUsageCheck('health_chat'), async (req, res) => {
    const { question, sessionId } = req.body;
    const userId = req.user.id;

    if (!question?.trim()) return res.status(400).json({ error: 'Question is required' });

    try {
        // 1. Load patient health context (RAG retrieval)
        const profile = await prisma.patientProfile.findUnique({
            where: { userId },
            include: {
                user: { select: { displayName: true, email: true } },
                subprofiles: {
                    where: { isActive: true },
                    include: {
                        allergies: true,
                        conditions: { where: { isActive: true } },
                        medications: { where: { isActive: true } },
                    }
                }
            }
        });

        const selfSub = profile?.subprofiles?.find(s => s.relation === 'SELF');
        const familyMembers = profile?.subprofiles?.filter(s => s.relation !== 'SELF') || [];

        // Fallback to profile-level data when no SELF subprofile exists
        const myAllergies = selfSub?.allergies?.length ? selfSub.allergies : [];
        const myConditions = selfSub?.conditions?.length ? selfSub.conditions : [];
        const mySelfMeds = selfSub?.medications?.length ? selfSub.medications : [];

        // Also check profile-level allergies/conditions (legacy data)
        let profileAllergies = [];
        let profileConditions = [];
        if (myAllergies.length === 0 && profile?.id) {
            profileAllergies = await prisma.allergy.findMany({ where: { patientProfileId: profile.id } }).catch(() => []);
        }
        if (myConditions.length === 0 && profile?.id) {
            profileConditions = await prisma.chronicCondition.findMany({ where: { patientProfileId: profile.id, isActive: true } }).catch(() => []);
        }
        const allAllergies = myAllergies.length > 0 ? myAllergies : profileAllergies;
        const allConditions = myConditions.length > 0 ? myConditions : profileConditions;

        // Recent visits (last 5)
        const recentVisits = await prisma.visit.findMany({
            where: { patientUserId: userId, status: { in: ['COMPLETED', 'IN_PROGRESS'] } },
            include: {
                physician: { select: { specialty: true, user: { select: { displayName: true } } } },
            },
            orderBy: { visitDate: 'desc' },
            take: 5
        });

        // Upcoming appointments
        const upcomingAppts = await prisma.appointment.findMany({
            where: { patientUserId: userId, date: { gte: new Date() }, status: { in: ['SCHEDULED', 'CONFIRMED'] } },
            include: { physician: { select: { user: { select: { displayName: true } } } } },
            orderBy: { date: 'asc' },
            take: 3
        }).catch(() => []);

        // Active prescriptions (broader status filter)
        const prescriptions = await prisma.prescription.findMany({
            where: { visit: { patientUserId: userId }, status: { in: ['SIGNED', 'CONFIRMED', 'SENT', 'DISPENSED'] } },
            include: { physician: { select: { user: { select: { displayName: true } } } } },
            orderBy: { createdAt: 'desc' },
            take: 10
        });

        // External visits — self-logged medications
        const externalVisits = await prisma.externalVisit.findMany({
            where: { patientUserId: userId },
            orderBy: { visitDate: 'desc' },
            take: 5
        }).catch(() => []);

        // Helper: strip "Dr" prefix to avoid "Dr. Dr X"
        const stripDr = (name) => name ? name.replace(/^Dr\.?\s*/i, '') : 'Unknown';

        // Build structured context
        const patientName = profile?.user?.displayName || 'Patient';
        const contextLines = [
            `Patient: ${patientName}`,
            profile?.dateOfBirth ? `Age: ${Math.floor((Date.now() - new Date(profile.dateOfBirth)) / 31557600000)} years` : '',
            profile?.gender ? `Gender: ${profile.gender}` : '',
            profile?.bloodType ? `Blood Type: ${profile.bloodType}` : '',
            '',
            '--- ALLERGIES ---',
            ...(allAllergies.length ? allAllergies.map(a => `• ${a.allergen} (${a.severity || 'unspecified'})${a.reaction ? ` — ${a.reaction}` : ''}`) : ['• No known allergies']),
            '',
            '--- CHRONIC CONDITIONS ---',
            ...(allConditions.length ? allConditions.map(c => `• ${c.condition || c.name}${c.diagnosedDate ? ` (since ${new Date(c.diagnosedDate).getFullYear()})` : ''}`) : ['• None documented']),
            '',
            '--- CURRENT MEDICATIONS (Self-Reported) ---',
            ...(mySelfMeds.length ? mySelfMeds.map(m => `• ${m.drugName} ${m.dosage || ''} ${m.frequency || ''}`) : ['• None']),
            ...(prescriptions.length ? ['', '--- PRESCRIBED MEDICATIONS (From Doctors) ---', ...prescriptions.flatMap(rx => {
                const meds = Array.isArray(rx.medications) ? rx.medications : [];
                return meds.filter(m => m.drugName && !m.stoppedAt).map(m => `• ${m.drugName} ${m.dosage || ''} — prescribed by Dr. ${rx.physician?.user?.displayName || 'Unknown'}`);
            })] : []),
            ...(externalVisits.length ? ['', '--- MEDICATIONS FROM EXTERNAL VISITS (Self-Logged) ---', ...externalVisits.flatMap(ev => {
                const meds = Array.isArray(ev.medications) ? ev.medications : [];
                return meds.filter(m => m.drugName).map(m => `• ${m.drugName} ${m.dosage || ''} ${m.frequency || ''} — from Dr. ${stripDr(ev.doctorName)} (${new Date(ev.visitDate).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })})`);
            })] : []),
            '',
            '--- RECENT VISITS ---',
            ...(recentVisits.length ? recentVisits.map(v => {
                const date = new Date(v.visitDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                return `• ${date} — Dr. ${v.physician?.user?.displayName || '?'} (${v.physician?.specialty || 'General'}): ${v.chiefComplaint || 'Checkup'}${v.assessment ? ` → ${v.assessment.substring(0, 100)}` : ''}`;
            }) : ['• No recent visits']),
            ...(externalVisits.length ? ['', '--- EXTERNAL VISITS (Self-Logged) ---', ...externalVisits.map(ev => {
                const date = new Date(ev.visitDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                return `• ${date} — Dr. ${stripDr(ev.doctorName)} (${ev.specialty || 'General'})${ev.chiefComplaint ? `: ${ev.chiefComplaint}` : ''}${ev.diagnosis ? ` → ${ev.diagnosis}` : ''}`;
            })] : []),
            '',
            '--- UPCOMING APPOINTMENTS ---',
            ...(upcomingAppts.length ? upcomingAppts.map(a => `• ${new Date(a.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} with Dr. ${a.physician?.user?.displayName || '?'}`) : ['• No upcoming appointments']),
            '',
            '--- FAMILY MEMBERS ---',
            ...(familyMembers.length ? familyMembers.map(f => `• ${f.name} (${f.relation}): ${f.allergies?.length || 0} allergies, ${f.conditions?.length || 0} conditions, ${f.medications?.length || 0} medications`) : ['• No family members registered']),
        ].filter(l => l !== '').join('\n');

        // 2. Load conversation history (last 6 messages for context)
        let conversationHistory = [];
        if (sessionId) {
            const history = await prisma.chatHistory.findMany({
                where: { userId, agentType: 'health_assistant' },
                orderBy: { createdAt: 'desc' },
                take: 6,
            });
            conversationHistory = history.reverse().flatMap(h => [
                `Patient: ${h.message}`,
                `Assistant: ${h.response.substring(0, 500)}`
            ]);
        }

        const historyBlock = conversationHistory.length > 0
            ? `\n\n--- CONVERSATION HISTORY ---\n${conversationHistory.join('\n')}`
            : '';

        // 3. Call AI Gateway
        const ai = require('../services/aiGateway');

        const systemPrompt = `You are Tebrazi Health Assistant, a helpful and empathetic AI assistant for patients on the Tebrazi healthcare platform. You have access to the patient's complete health records.

PATIENT HEALTH RECORDS:
${contextLines}
${historyBlock}

RULES:
1. Answer health questions based on the patient's actual records
2. Be warm, clear, and use simple language (avoid excessive medical jargon)
3. NEVER diagnose conditions or prescribe medications
4. For symptoms, recommend consulting their doctor and suggest booking an appointment
5. Always cite which record you're referencing (e.g., "According to your visit on May 3...")
6. If asked about something not in their records, say so honestly
7. End every response with a brief medical disclaimer

ACTION TRIGGERS — If the patient's question matches these intents, include a JSON action at the very end of your response on a new line starting with "ACTION:":
- Wants to book an appointment → ACTION:{"type":"BOOK_APPOINTMENT"}
- Wants to message their doctor → ACTION:{"type":"SEND_MESSAGE"}
- Wants to see their medications → ACTION:{"type":"VIEW_MEDICATIONS"}
- Wants to see their visits → ACTION:{"type":"VIEW_VISITS"}

Only include ONE action if clearly applicable. Do not force an action.`;

        const result = await ai.chat({
            system: systemPrompt,
            user: question,
            temperature: 0.4,
            maxTokens: 1000,
            metadata: { agent: 'health_chat', userId },
        });

        // 4. Parse action trigger if present
        let responseText = result.text;
        let action = null;
        const actionMatch = responseText.match(/\nACTION:\s*(\{[^}]+\})\s*$/);
        if (actionMatch) {
            try {
                action = JSON.parse(actionMatch[1]);
                responseText = responseText.replace(actionMatch[0], '').trim();
            } catch { /* ignore parse error */ }
        }

        // 5. Save to conversation history
        const orgId = req.user.currentOrganizationId;
        if (orgId) {
            await prisma.chatHistory.create({
                data: {
                    organizationId: orgId,
                    userId,
                    agentType: 'health_assistant',
                    message: question,
                    response: responseText,
                    metadata: { provider: result.provider, model: result.model, action }
                }
            }).catch(e => console.error('[AI] Chat history save error:', e.message));
        }

        return res.json({
            text: responseText,
            source: 'ai',
            provider: result.provider,
            action,
            sessionId: sessionId || userId,
        });
    } catch (aiError) {
        console.error('[AI] Health chat error:', aiError.message);

        // Fallback to MicroMind proxy
        try {
            const targetUrl = `${AI_API_URL}/api/v1/prediction/${DEFAULT_CHATFLOW_ID}`;
            const mmRes = await fetch(targetUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${AI_API_KEY}` },
                body: JSON.stringify({ question }),
            });
            if (mmRes.ok) {
                const data = await mmRes.json();
                return res.json({ text: data.text || '', source: 'micromind' });
            }
        } catch { /* both failed */ }

        return res.status(502).json({ error: 'AI service unavailable. Please try again later.' });
    }
});

// ============================================================================
// PHASE 2B: SMART REPLY FOR PHYSICIANS
// ============================================================================

/**
 * POST /api/v1/ai/suggest-reply
 * Generates 3 contextual reply suggestions for physician-patient messages.
 * 
 * Body: { otherUserId: string }
 * Returns: { suggestions: string[] }
 */
router.post('/suggest-reply', authCheck, aiUsageCheck('smart_reply'), async (req, res) => {
    const { otherUserId } = req.body;
    const userId = req.user.id;

    if (!otherUserId) return res.status(400).json({ error: 'otherUserId is required' });

    try {
        // 1. Load last 10 messages in this conversation
        const conversationKey = [userId, otherUserId].sort().join(':');
        const recentMessages = await prisma.message.findMany({
            where: { conversationKey },
            orderBy: { createdAt: 'desc' },
            take: 10,
            select: { content: true, senderUserId: true, createdAt: true }
        });

        if (recentMessages.length === 0) {
            return res.json({ suggestions: [
                'Hello! How are you feeling today?',
                'I wanted to check in regarding your recent visit.',
                'Please let me know if you have any questions about your treatment plan.'
            ]});
        }

        const msgHistory = recentMessages.reverse().map(m => {
            const role = m.senderUserId === userId ? 'Doctor' : 'Patient';
            return `${role}: ${m.content}`;
        }).join('\n');

        // 2. Load patient context (brief)
        let patientContext = '';
        try {
            const lastVisit = await prisma.visit.findFirst({
                where: { patientUserId: otherUserId, physicianId: (await prisma.physicianProfile.findUnique({ where: { userId } }))?.id },
                orderBy: { visitDate: 'desc' },
                select: { chiefComplaint: true, assessment: true, plan: true, visitDate: true }
            });
            if (lastVisit) {
                patientContext = `Last visit (${new Date(lastVisit.visitDate).toLocaleDateString()}): ${lastVisit.chiefComplaint || 'N/A'}. Assessment: ${(lastVisit.assessment || '').substring(0, 150)}. Plan: ${(lastVisit.plan || '').substring(0, 150)}`;
            }
        } catch { /* continue without visit context */ }

        // 3. Generate suggestions via AI Gateway
        const ai = require('../services/aiGateway');

        const result = await ai.chat({
            system: `You are helping a physician compose replies to patient messages on a healthcare platform.

Given the conversation history and patient context, suggest exactly 3 short, professional reply options.
Each reply should be 1-2 sentences, warm but clinical in tone.
Return ONLY a JSON array of 3 strings. No markdown, no explanation.

${patientContext ? `Patient context: ${patientContext}` : ''}`,
            user: `Conversation:\n${msgHistory}\n\nGenerate 3 reply suggestions for the Doctor:`,
            temperature: 0.6,
            maxTokens: 400,
            useCache: false,
            metadata: { agent: 'smart_reply', userId },
        });

        // Parse suggestions
        let suggestions = [];
        try {
            const cleaned = result.text.replace(/```json\n?/g, '').replace(/```\n?/g, '').trim();
            suggestions = JSON.parse(cleaned);
            if (!Array.isArray(suggestions)) suggestions = [];
        } catch {
            // Fallback: split by numbered lines
            suggestions = result.text.split(/\n/).filter(l => l.trim()).slice(0, 3).map(l => l.replace(/^\d+[\.\)]\s*/, '').replace(/^["']|["']$/g, '').trim());
        }

        // Ensure we have at least 3 suggestions
        while (suggestions.length < 3) {
            suggestions.push(['Thank you for reaching out. Let me review and get back to you.', 'Please continue taking your medication as prescribed.', 'Feel free to contact us if symptoms persist.'][suggestions.length]);
        }

        return res.json({ suggestions: suggestions.slice(0, 3) });
    } catch (error) {
        console.error('[AI] Smart reply error:', error.message);
        return res.json({
            suggestions: [
                'Thank you for your message. I\'ll review and respond shortly.',
                'Please continue with your prescribed treatment plan.',
                'If symptoms worsen, please visit the clinic or call immediately.'
            ]
        });
    }
});

// ============================================================================
// CHAT HISTORY
// ============================================================================

/**
 * GET /api/v1/ai/chat-history
 * Returns the user's last 20 health assistant conversations.
 */
router.get('/chat-history', authCheck, async (req, res) => {
    try {
        const history = await prisma.chatHistory.findMany({
            where: { userId: req.user.id, agentType: 'health_assistant' },
            orderBy: { createdAt: 'asc' },
            take: 20,
            select: { id: true, message: true, response: true, createdAt: true, metadata: true }
        });
        return res.json(history);
    } catch (error) {
        console.error('[AI] Chat history fetch error:', error.message);
        return res.json([]);
    }
});

// ============================================================================
// LEGACY: MicroMind Proxy (kept as fallback)
// ============================================================================

// POST /api/v1/ai/chat/:chatflowId - Proxy chat to MicroMind AI
router.post('/chat/:chatflowId', async (req, res) => {
    const { question, chatflowId: bodyChatflowId, chatId } = req.body;
    const chatflowId = bodyChatflowId || req.params.chatflowId || DEFAULT_CHATFLOW_ID;

    // Use default chatflow if none provided or if placeholder path used
    const targetChatflowId = (!chatflowId || chatflowId === 'micromind' || chatflowId === 'e2b' || chatflowId === 'null')
        ? DEFAULT_CHATFLOW_ID
        : chatflowId;

    const targetUrl = `${AI_API_URL}/api/v1/prediction/${targetChatflowId}`;

    console.log(`🤖 AI Proxy: ${targetUrl}`);

    try {
        const payload = { question };
        if (chatId) payload.chatId = chatId;

        const response = await fetch(targetUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${AI_API_KEY}`
            },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error(`❌ AI API error ${response.status}:`, errorText);
            return res.status(response.status).json({
                error: `AI service returned ${response.status}`,
                message: errorText
            });
        }

        const data = await response.json();
        res.json(data);
    } catch (error) {
        console.error('❌ AI proxy error:', error.message);
        res.status(502).json({
            error: 'AI service unavailable',
            message: 'Could not connect to MicroMind AI backend. Please try again later.'
        });
    }
});

// GET /api/v1/ai/chatflows - List available chatflows
router.get('/chatflows', (req, res) => {
    res.json([
        { id: DEFAULT_CHATFLOW_ID, name: 'Co-Pilot Assistant' },
        { id: 'health-assistant', name: 'Health Assistant (AI)' }
    ]);
});

// GET /api/v1/ai/sessions - List chat sessions
router.get('/sessions', (req, res) => {
    res.json([]);
});

module.exports = router;

