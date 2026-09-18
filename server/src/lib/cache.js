/**
 * Simple in-memory cache for API responses.
 * Reduces DB roundtrips during development when using a remote database.
 * 
 * Usage:
 *   const cache = require('./cache');
 *   
 *   // In a route handler:
 *   const cached = cache.get('analytics:overview:userId');
 *   if (cached) return res.json(cached);
 *   
 *   const result = await prisma.someQuery();
 *   cache.set('analytics:overview:userId', result, 30); // 30 second TTL
 *   return res.json(result);
 */

const store = new Map();

module.exports = {
    /**
     * Get a cached value by key.
     * @param {string} key 
     * @returns {*} Cached value or null if expired/missing
     */
    get(key) {
        const entry = store.get(key);
        if (!entry) return null;
        if (Date.now() > entry.expiresAt) {
            store.delete(key);
            return null;
        }
        return entry.value;
    },

    /**
     * Set a cached value.
     * @param {string} key 
     * @param {*} value 
     * @param {number} ttlSeconds - Time to live in seconds (default: 30)
     */
    set(key, value, ttlSeconds = 30) {
        store.set(key, {
            value,
            expiresAt: Date.now() + (ttlSeconds * 1000)
        });
    },

    /**
     * Invalidate a specific key or keys matching a prefix.
     * @param {string} keyOrPrefix 
     */
    invalidate(keyOrPrefix) {
        for (const key of store.keys()) {
            if (key === keyOrPrefix || key.startsWith(keyOrPrefix + ':')) {
                store.delete(key);
            }
        }
    },

    /** Clear everything */
    clear() {
        store.clear();
    },

    /** Number of cached entries */
    get size() {
        return store.size;
    }
};
