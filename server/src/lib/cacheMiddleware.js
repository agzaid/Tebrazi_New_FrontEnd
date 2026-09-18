/**
 * Express middleware for route-level response caching.
 * Caches successful GET responses in memory for a configurable TTL.
 * Cache keys are per-user + per-URL to prevent data leaking between users.
 * 
 * Usage:
 *   const { cacheMiddleware } = require('../lib/cacheMiddleware');
 *   
 *   router.get('/overview', cacheMiddleware(30), async (req, res) => { ... });
 *   //                                     ^ TTL in seconds
 */

const cache = require('./cache');

/**
 * Creates a caching middleware for GET routes.
 * @param {number} ttlSeconds - How long to cache (default: 30s)
 * @returns Express middleware
 */
function cacheMiddleware(ttlSeconds = 30) {
    return (req, res, next) => {
        // Only cache GET requests
        if (req.method !== 'GET') return next();

        const userId = req.user?.id || 'anon';
        const cacheKey = `route:${userId}:${req.originalUrl}`;
        
        const cached = cache.get(cacheKey);
        if (cached) {
            return res.json(cached);
        }

        // Override res.json to intercept and cache the response
        const originalJson = res.json.bind(res);
        res.json = (data) => {
            // Only cache successful responses
            if (res.statusCode >= 200 && res.statusCode < 300) {
                cache.set(cacheKey, data, ttlSeconds);
            }
            return originalJson(data);
        };

        next();
    };
}

module.exports = { cacheMiddleware };
