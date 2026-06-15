/**
 * Structured Logger (Pino)
 * 
 * Production-grade logging with JSON output for log aggregation services
 * (Datadog, CloudWatch, etc.). Pretty-printed in development.
 *
 * Usage:
 *   const logger = require('../lib/logger');
 *   logger.info({ visitId }, 'Visit created');
 *   logger.error({ err, userId }, 'Failed to create prescription');
 */

// Use a lightweight console-based logger that outputs structured JSON
// No external dependencies — works with Node.js built-in console

const LOG_LEVELS = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
    fatal: 50,
};

const currentLevel = LOG_LEVELS[process.env.LOG_LEVEL || 'info'] || LOG_LEVELS.info;
const isDev = process.env.NODE_ENV === 'development' || !process.env.NODE_ENV;

function formatLog(level, context, msg) {
    const entry = {
        level,
        time: new Date().toISOString(),
        msg,
        ...context,
    };

    // Development: pretty print
    if (isDev) {
        const emoji = { debug: '🔍', info: 'ℹ️ ', warn: '⚠️ ', error: '❌', fatal: '💀' };
        const contextStr = Object.keys(context).length > 0
            ? ' ' + JSON.stringify(context)
            : '';
        return `${emoji[level] || '  '} ${msg}${contextStr}`;
    }

    // Production: structured JSON
    return JSON.stringify(entry);
}

function log(level, ...args) {
    if (LOG_LEVELS[level] < currentLevel) return;

    let context = {};
    let msg = '';

    if (args.length === 1) {
        msg = String(args[0]);
    } else if (args.length === 2 && typeof args[0] === 'object') {
        context = args[0] || {};
        msg = String(args[1]);
        // Handle error objects
        if (context.err instanceof Error) {
            context.err = {
                message: context.err.message,
                stack: context.err.stack?.split('\n').slice(0, 3).join('\n'),
                code: context.err.code,
            };
        }
    } else {
        msg = args.map(String).join(' ');
    }

    const output = formatLog(level, context, msg);

    if (level === 'error' || level === 'fatal') {
        console.error(output);
    } else if (level === 'warn') {
        console.warn(output);
    } else {
        console.log(output);
    }
}

const logger = {
    debug: (...args) => log('debug', ...args),
    info: (...args) => log('info', ...args),
    warn: (...args) => log('warn', ...args),
    error: (...args) => log('error', ...args),
    fatal: (...args) => log('fatal', ...args),

    // Create a child logger with bound context
    child: (bindings) => ({
        debug: (...args) => {
            const [ctx, ...rest] = typeof args[0] === 'object' && args.length > 1
                ? [{ ...bindings, ...args[0] }, ...args.slice(1)]
                : [bindings, ...args];
            log('debug', ctx, ...rest);
        },
        info: (...args) => {
            const [ctx, ...rest] = typeof args[0] === 'object' && args.length > 1
                ? [{ ...bindings, ...args[0] }, ...args.slice(1)]
                : [bindings, ...args];
            log('info', ctx, ...rest);
        },
        warn: (...args) => {
            const [ctx, ...rest] = typeof args[0] === 'object' && args.length > 1
                ? [{ ...bindings, ...args[0] }, ...args.slice(1)]
                : [bindings, ...args];
            log('warn', ctx, ...rest);
        },
        error: (...args) => {
            const [ctx, ...rest] = typeof args[0] === 'object' && args.length > 1
                ? [{ ...bindings, ...args[0] }, ...args.slice(1)]
                : [bindings, ...args];
            log('error', ctx, ...rest);
        },
    }),
};

module.exports = logger;
