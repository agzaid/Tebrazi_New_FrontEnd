/**
 * Subscription Plans Configuration
 * 
 * Defines plan tiers, limits, and usage calculation utilities.
 * Used by organization routes for quota enforcement and usage display.
 */

const SUBSCRIPTION_PLANS = {
    FREE: {
        name: 'Free',
        price: 0,
        currency: 'USD',
        interval: 'month',
        limits: {
            members: 3,
            dashboards: 5,
            reports: 10,        // per month
            storage: 100 * 1024 * 1024,  // 100MB in bytes
            chatMessages: 50    // per month
        },
        features: [
            'Up to 3 team members',
            'Basic dashboards',
            'Standard reports',
            '100MB file storage',
            'Email support'
        ]
    },
    STARTER: {
        name: 'Starter',
        price: 29,
        currency: 'USD',
        interval: 'month',
        limits: {
            members: 10,
            dashboards: 25,
            reports: 100,
            storage: 10 * 1024 * 1024 * 1024,  // 10GB
            chatMessages: 500
        },
        features: [
            'Up to 10 team members',
            'Advanced dashboards',
            'Unlimited reports',
            '10GB file storage',
            'Priority email support',
            'API access'
        ]
    },
    PRO: {
        name: 'Pro',
        price: 99,
        currency: 'USD',
        interval: 'month',
        limits: {
            members: 50,
            dashboards: -1,     // -1 = unlimited
            reports: -1,
            storage: 100 * 1024 * 1024 * 1024,  // 100GB
            chatMessages: -1
        },
        features: [
            'Up to 50 team members',
            'Unlimited dashboards',
            'Unlimited reports',
            '100GB file storage',
            'Priority support',
            'API access',
            'Custom integrations',
            'Advanced analytics'
        ]
    },
    ENTERPRISE: {
        name: 'Enterprise',
        price: null,  // Custom pricing
        currency: 'USD',
        interval: 'month',
        limits: {
            members: -1,
            dashboards: -1,
            reports: -1,
            storage: -1,
            chatMessages: -1
        },
        features: [
            'Unlimited team members',
            'Unlimited dashboards',
            'Unlimited reports',
            'Unlimited storage',
            'Dedicated support',
            'Custom integrations',
            'SLA guarantee',
            'On-premise option',
            'Custom branding'
        ]
    }
};

/**
 * Get usage statistics for an organization.
 * Counts current resource usage and compares against plan limits.
 * 
 * @param {PrismaClient} prisma - Prisma client instance
 * @param {string} organizationId - Organization ID
 * @returns {Object} Usage stats with current counts, limits, and percentages
 */
async function getUsageStats(prisma, organizationId) {
    // Get the subscription for this org
    const subscription = await prisma.subscription.findUnique({
        where: { organizationId }
    });

    const plan = subscription?.plan || 'FREE';
    const planConfig = SUBSCRIPTION_PLANS[plan] || SUBSCRIPTION_PLANS.FREE;

    // Count resources in parallel
    const [memberCount, dashboardCount, reportCount, documentCount, chatCount] = await Promise.all([
        prisma.organizationMember.count({ where: { organizationId } }),
        prisma.dashboard.count({ where: { organizationId } }),
        prisma.report.count({ where: { organizationId } }),
        prisma.document.count({ where: { organizationId } }),
        prisma.chatHistory.count({ where: { organizationId } })
    ]);

    // Calculate storage (sum of document sizes)
    const storageResult = await prisma.document.aggregate({
        where: { organizationId },
        _sum: { size: true }
    });
    const storageUsed = storageResult._sum.size || 0;

    // Build usage stats
    const buildStat = (current, limitKey) => {
        const limit = planConfig.limits[limitKey];
        const unlimited = limit === -1;
        return {
            current,
            limit: unlimited ? -1 : limit,
            percentage: unlimited ? 0 : (limit > 0 ? Math.round((current / limit) * 100) : 0),
            unlimited
        };
    };

    return {
        plan,
        planName: planConfig.name,
        price: planConfig.price,
        features: planConfig.features,
        stats: {
            members: buildStat(memberCount, 'members'),
            dashboards: buildStat(dashboardCount, 'dashboards'),
            reports: buildStat(reportCount, 'reports'),
            storage: buildStat(storageUsed, 'storage'),
            chatMessages: buildStat(chatCount, 'chatMessages')
        }
    };
}

/**
 * Check if a resource quota would be exceeded.
 * 
 * @param {PrismaClient} prisma - Prisma client instance
 * @param {string} organizationId - Organization ID
 * @param {string} resource - Resource type (members, dashboards, etc.)
 * @returns {Object} { allowed: boolean, current: number, limit: number }
 */
async function checkQuota(prisma, organizationId, resource) {
    const usage = await getUsageStats(prisma, organizationId);
    const stat = usage.stats[resource];

    if (!stat) {
        return { allowed: true, current: 0, limit: -1 };
    }

    if (stat.unlimited) {
        return { allowed: true, current: stat.current, limit: -1 };
    }

    return {
        allowed: stat.current < stat.limit,
        current: stat.current,
        limit: stat.limit
    };
}

module.exports = {
    SUBSCRIPTION_PLANS,
    getUsageStats,
    checkQuota
};
