/**
 * Sentry Error Monitoring
 * 
 * Production error tracking with source maps.
 * Set SENTRY_DSN environment variable to activate.
 *
 * Usage:
 *   // At the very top of server entry (index.js):
 *   require('./lib/sentry');
 *
 *   // In error handlers:
 *   const Sentry = require('@sentry/node');
 *   Sentry.captureException(error);
 */

const Sentry = require('@sentry/node');

const DSN = process.env.SENTRY_DSN;

if (DSN) {
    Sentry.init({
        dsn: DSN,
        environment: process.env.NODE_ENV || 'development',
        release: process.env.npm_package_version || '1.0.0',

        // Performance monitoring
        tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 1.0,

        // Filter out noisy errors
        ignoreErrors: [
            'ECONNRESET',
            'EPIPE',
            'ECONNREFUSED',
            'socket hang up',
        ],

        // Don't send in test
        enabled: process.env.NODE_ENV !== 'test',

        // Scrub sensitive data
        beforeSend(event) {
            // Remove auth tokens from headers
            if (event.request?.headers) {
                delete event.request.headers.authorization;
                delete event.request.headers.cookie;
            }
            return event;
        },
    });

    console.log('🛡️  Sentry error monitoring active');
} else {
    // No-op when DSN not configured
    if (process.env.NODE_ENV === 'production') {
        console.warn('⚠️  SENTRY_DSN not set — error monitoring disabled');
    }
}

module.exports = Sentry;
