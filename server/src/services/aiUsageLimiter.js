/**
 * AI Usage Limiter — Tebrazi SaaS Metering
 *
 * Tracks and enforces per-user AI call limits based on subscription tier.
 * Uses the existing AiAuditLog table for counting — no new tables needed.
 *
 * Tier Limits:
 *  - FREE:   50 AI calls/month (enough to taste the value)
 *  - PRO:    500 AI calls/month ($9.99/mo physician, $3/mo patient family)
 *  - CLINIC: Unlimited
 *
 * Usage: Add as middleware before any AI agent route.
 */

const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// ── Tier definitions ──
const TIER_LIMITS = {
    FREE: {
        monthlyAiCalls: 50,
        allowedAgents: ['soap', 'icd10', 'scribe', 'cds', 'drug_check', 'clinic_ai', 'clinical_reference'],  // Core AI access
        maxTokensPerCall: 1500,
    },
    PRO: {
        monthlyAiCalls: 500,
        allowedAgents: ['soap', 'icd10', 'drug_check', 'scribe', 'health_chat', 'smart_reply', 'cds', 'scheduler', 'clinical_reference', 'clinic_ai'],
        maxTokensPerCall: 3000,
    },
    CLINIC: {
        monthlyAiCalls: Infinity,
        allowedAgents: ['soap', 'icd10', 'drug_check', 'scribe', 'health_chat', 'smart_reply', 'cds', 'scheduler', 'clinical_reference', 'clinic_ai'],
        maxTokensPerCall: 4000,
    },
    // Patient tiers
    PATIENT_FREE: {
        monthlyAiCalls: 20,      // Limited AI access for free patients (health assistant only)
        allowedAgents: ['health_chat'],
        maxTokensPerCall: 1000,
    },
    PATIENT_FAMILY: {
        monthlyAiCalls: 100,     // Health Assistant access
        allowedAgents: ['health_chat'],
        maxTokensPerCall: 2000,
    },
};

// ── Get user's current tier ──
function getUserTier(user) {
    // Patients always use patient-specific tiers (never physician tiers)
    if (user.userType === 'PATIENT') {
        if (user.subscriptionTier === 'PATIENT_FAMILY') return 'PATIENT_FAMILY';
        return 'PATIENT_FREE';  // Default for all patients
    }
    // Physician/staff tiers
    if (user.subscriptionTier) return user.subscriptionTier;
    return 'FREE';
}

// ── Count AI calls this month for a user ──
async function getMonthlyUsage(userId) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const result = await prisma.aiAuditLog.aggregate({
        where: {
            userId,
            createdAt: { gte: monthStart },
            success: true,
            cached: false,  // Cached calls are free — don't count them
        },
        _count: { id: true },
        _sum: {
            tokensUsed: true,
            costUsd: true,
        },
    });

    return {
        callCount: result._count.id || 0,
        totalTokens: result._sum.tokensUsed || 0,
        totalCost: result._sum.costUsd || 0,
    };
}

// ── Get detailed usage breakdown by agent ──
async function getUsageBreakdown(userId) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const byAgent = await prisma.aiAuditLog.groupBy({
        by: ['agent'],
        where: {
            userId,
            createdAt: { gte: monthStart },
            success: true,
            cached: false,
        },
        _count: { id: true },
        _sum: { tokensUsed: true, costUsd: true },
    });

    return byAgent.map(a => ({
        agent: a.agent,
        calls: a._count.id,
        tokens: a._sum.tokensUsed || 0,
        cost: a._sum.costUsd || 0,
    }));
}

// ══════════════════════════════════════════════════════════════
// MIDDLEWARE: Check AI usage before processing
// ══════════════════════════════════════════════════════════════

/**
 * Express middleware to enforce AI usage limits.
 *
 * Usage:
 *   router.post('/generate-soap', aiUsageCheck('soap'), async (req, res) => { ... });
 *
 * @param {string} agentName - The agent being invoked ('soap', 'drug_check', etc.)
 * @returns Express middleware
 */
function aiUsageCheck(agentName) {
    return async (req, res, next) => {
        try {
            const userId = req.user?.id;
            if (!userId) return res.status(401).json({ error: 'Authentication required' });

            // Get user tier
            const user = await prisma.user.findUnique({
                where: { id: userId },
                select: { id: true, userType: true, subscriptionTier: true },
            });

            if (!user) return res.status(401).json({ error: 'User not found' });

            const tierName = getUserTier(user);
            const tier = TIER_LIMITS[tierName];

            if (!tier) {
                // Unknown tier — allow but log warning
                console.warn(`[AI Usage] Unknown tier "${tierName}" for user ${userId}`);
                return next();
            }

            // Check if this agent is allowed on their tier
            if (tier.allowedAgents.length > 0 && !tier.allowedAgents.includes(agentName)) {
                return res.status(403).json({
                    error: 'Feature not available on your plan',
                    message: `The ${formatAgentName(agentName)} feature requires a Pro subscription.`,
                    upgradeRequired: true,
                    currentTier: tierName,
                });
            }

            // Check monthly call count
            if (tier.monthlyAiCalls !== Infinity) {
                const usage = await getMonthlyUsage(userId);

                if (usage.callCount >= tier.monthlyAiCalls) {
                    return res.status(429).json({
                        error: 'Monthly AI limit reached',
                        message: `You've used ${usage.callCount}/${tier.monthlyAiCalls} AI calls this month. Upgrade to Pro for more.`,
                        upgradeRequired: true,
                        currentTier: tierName,
                        usage: {
                            used: usage.callCount,
                            limit: tier.monthlyAiCalls,
                            totalTokens: usage.totalTokens,
                            totalCost: usage.totalCost,
                            resetsAt: getNextMonthStart().toISOString(),
                        },
                    });
                }

                // Attach usage info to request (so routes can include it in response)
                req.aiUsage = {
                    used: usage.callCount,
                    limit: tier.monthlyAiCalls,
                    remaining: tier.monthlyAiCalls - usage.callCount,
                    tier: tierName,
                };
            } else {
                req.aiUsage = { used: 0, limit: Infinity, remaining: Infinity, tier: tierName };
            }

            next();
        } catch (err) {
            console.error('[AI Usage] Check error:', err.message);
            // On error, allow the request (fail-open for clinical safety)
            next();
        }
    };
}

// ══════════════════════════════════════════════════════════════
// API: Usage dashboard endpoint
// ══════════════════════════════════════════════════════════════

/**
 * Returns the user's current AI usage stats.
 * Useful for showing a usage meter in the UI.
 *
 * GET /api/ai-usage/my-usage
 */
async function getMyUsage(req, res) {
    try {
        const userId = req.user.id;
        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, userType: true, subscriptionTier: true },
        });

        const tierName = getUserTier(user);
        const tier = TIER_LIMITS[tierName];
        const usage = await getMonthlyUsage(userId);
        const breakdown = await getUsageBreakdown(userId);

        return res.json({
            tier: tierName,
            limits: {
                monthlyAiCalls: tier.monthlyAiCalls === Infinity ? 'unlimited' : tier.monthlyAiCalls,
                allowedAgents: tier.allowedAgents,
            },
            usage: {
                callsUsed: usage.callCount,
                callsRemaining: tier.monthlyAiCalls === Infinity ? 'unlimited' : Math.max(0, tier.monthlyAiCalls - usage.callCount),
                totalTokens: usage.totalTokens,
                totalCost: parseFloat((usage.totalCost || 0).toFixed(4)),
                percentUsed: tier.monthlyAiCalls === Infinity ? 0 : Math.round((usage.callCount / tier.monthlyAiCalls) * 100),
            },
            breakdown,
            resetsAt: getNextMonthStart().toISOString(),
            billingPeriod: {
                start: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString(),
                end: getNextMonthStart().toISOString(),
            },
        });
    } catch (err) {
        console.error('[AI Usage] My usage error:', err.message);
        return res.status(500).json({ error: 'Failed to get usage data' });
    }
}

// ── Helpers ──
function getNextMonthStart() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + 1, 1);
}

function formatAgentName(agent) {
    const names = {
        soap: 'AI SOAP Generator',
        icd10: 'ICD-10 Auto-Coder',
        drug_check: 'Drug Interaction Checker',
        scribe: 'Medical Scribe',
        health_chat: 'Health Assistant',
        smart_reply: 'Smart Reply',
        cds: 'Clinical Decision Support',
        scheduler: 'Smart Scheduler',
        clinical_reference: 'Clinical Reference',
        clinic_ai: 'Clinic Intelligence',
    };
    return names[agent] || agent;
}

module.exports = {
    aiUsageCheck,
    getMyUsage,
    getMonthlyUsage,
    getUsageBreakdown,
    TIER_LIMITS,
};
