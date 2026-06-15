/**
 * Redis Client Singleton
 * 
 * Shared Redis connection for rate limiting, caching, and session management.
 * Falls back gracefully if REDIS_URL is not configured.
 */
let Redis;
try {
    Redis = require('ioredis');
} catch {
    // ioredis not installed — Redis features will be disabled
}
const logger = require('./logger');

let redis = null;

if (process.env.REDIS_URL && Redis) {
    redis = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 3,
        retryStrategy(times) {
            if (times > 5) return null; // Stop retrying
            return Math.min(times * 200, 2000);
        },
        lazyConnect: true,
    });

    redis.on('connect', () => logger.info('Redis connected'));
    redis.on('error', (err) => logger.error({ err }, 'Redis error'));
    redis.connect().catch(() => logger.warn('Redis connection failed — falling back to in-memory'));
} else {
    logger.info('REDIS_URL not set or ioredis not installed — rate limiter will use in-memory store');
}

module.exports = redis;
