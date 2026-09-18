require('dotenv').config();
// ── Sentry must be initialized FIRST ────────────────────
const Sentry = require('./lib/sentry');
const express = require('express');
const cors = require('cors');

// Polyfill File/Blob for Node < 20 (required by multer v2 & openai SDK v6)
if (typeof globalThis.File === 'undefined') {
    try {
        const { File } = require('node:buffer');
        globalThis.File = File;
    } catch {
        // Fallback: create a minimal File shim from Blob
        globalThis.File = class File extends (globalThis.Blob || class {}) {
            constructor(bits, name, options = {}) { super(bits, options); this.name = name; this.lastModified = options.lastModified || Date.now(); }
        };
    }
}
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const prisma = require('./lib/prisma');
const redis = require('./lib/redis');



const app = express();
const PORT = process.env.PORT || 3000;

// ── Security Middleware ──────────────────────────────────────

// Helmet — sets 15+ security HTTP headers (X-Frame-Options, CSP, HSTS, etc.)
app.use(helmet());

// Compression — gzip all responses > 1KB (~70% smaller API payloads)
app.use(compression());

// ETag — enables 304 Not Modified responses for unchanged data
app.set('etag', 'strong');

// CORS — restrict to configured frontend origin(s)
const corsOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map(o => o.trim());
app.use(cors({
    origin: corsOrigins.length === 1 ? corsOrigins[0] : corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Clinic-Id']
}));

// Body parsing with size limit (prevents payload abuse)
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// XSS protection — strip dangerous HTML patterns from string inputs
function sanitizeValue(val) {
    if (typeof val === 'string') {
        return val
            // Remove all HTML tags except safe formatting ones
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
            .replace(/<\/?(?:script|iframe|embed|object|applet|form|input|textarea|select|button|link|meta|base|style)[^>]*>/gi, '')
            // Remove event handlers (on*=)
            .replace(/\bon\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]*)/gi, '')
            // Remove javascript: and data: URIs in attributes
            .replace(/(?:javascript|data|vbscript)\s*:/gi, '')
            // Remove style expressions
            .replace(/expression\s*\(/gi, '')
            .replace(/url\s*\(/gi, 'url\\(');
    }
    if (Array.isArray(val)) return val.map(sanitizeValue);
    if (val && typeof val === 'object') {
        const clean = {};
        for (const [k, v] of Object.entries(val)) clean[k] = sanitizeValue(v);
        return clean;
    }
    return val;
}
app.use((req, res, next) => {
    if (req.body && typeof req.body === 'object') req.body = sanitizeValue(req.body);
    next();
});

// Serve uploaded files (health vault documents, etc.)
const path = require('path');
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Also serve uploads through /api/files/* for Netlify proxy compatibility
app.use('/api/files', express.static(path.join(__dirname, '../uploads')));

// Global rate limiter — 100 requests per minute per IP
const rateLimitConfig = {
    windowMs: 60 * 1000,
    max: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later' }
};

// Use Redis store in production for PM2 cluster mode
if (redis) {
    try {
        const { RedisStore } = require('rate-limit-redis');
        rateLimitConfig.store = new RedisStore({ sendCommand: (...args) => redis.call(...args) });
    } catch (e) {
        // rate-limit-redis not installed — use memory store
    }
}

const globalLimiter = rateLimit(rateLimitConfig);
app.use('/api', globalLimiter);

// Auth rate limiter — 10 attempts per 15 minutes (brute-force protection)
const authLimiterConfig = {
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many login attempts, try again in 15 minutes' }
};
// Use Redis store in production for PM2 cluster mode
if (redis) {
    try {
        const { RedisStore } = require('rate-limit-redis');
        authLimiterConfig.store = new RedisStore({ sendCommand: (...args) => redis.call(...args) });
    } catch (e) { /* rate-limit-redis not installed */ }
}
const authLimiter = rateLimit(authLimiterConfig);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

// Request logging middleware
const logger = require('./lib/logger');
app.use((req, res, next) => {
    logger.info({ method: req.method, path: req.path, ip: req.ip }, 'request');
    next();
});

// Request metrics middleware
const metrics = require('./lib/metrics');
app.use(metrics.middleware);

// Health check endpoint (enhanced)
app.get('/api/health', async (req, res) => {
    const start = Date.now();
    let dbStatus = 'unknown';
    let redisStatus = 'not configured';
    try {
        await prisma.$queryRaw`SELECT 1`;
        dbStatus = 'connected';
    } catch (e) {
        dbStatus = 'error: ' + e.message;
    }
    // Check Redis
    if (redis) {
        try {
            await redis.ping();
            redisStatus = 'connected';
        } catch (e) {
            redisStatus = 'error: ' + e.message;
        }
    }
    const mem = process.memoryUsage();
    const isHealthy = dbStatus === 'connected';
    res.status(isHealthy ? 200 : 503).json({
        status: isHealthy ? 'ok' : 'degraded',
        timestamp: new Date().toISOString(),
        service: 'Tebrazi API',
        version: '1.0.4',
        uptime: Math.floor(process.uptime()) + 's',
        db: dbStatus,
        redis: redisStatus,
        latencyMs: Date.now() - start,
        memory: {
            rss: Math.round(mem.rss / 1048576) + 'MB',
            heap: Math.round(mem.heapUsed / 1048576) + 'MB'
        }
    });
});

// Metrics endpoint (protected in production)
app.get('/api/metrics', (req, res, next) => {
    // In production, require auth token
    if (process.env.NODE_ENV === 'production') {
        const token = req.headers['x-metrics-token'];
        if (token !== process.env.METRICS_TOKEN) {
            return res.status(403).json({ error: 'Forbidden' });
        }
    }
    metrics.handler(req, res);
});

// API Routes
const authRoutes = require('./routes/auth');
const managerRoutes = require('./routes/manager');
const organizationRoutes = require('./routes/organization');
const clinicRoutes = require('./routes/clinics');
const patientRoutes = require('./routes/patients');
const connectionRoutes = require('./routes/connections');
const visitRoutes = require('./routes/visits');
const prescriptionRoutes = require('./routes/prescriptions');
const healthVaultRoutes = require('./routes/healthVault');
const analyticsRoutes = require('./routes/analytics');
const appointmentRoutes = require('./routes/appointments');
const telemedicineRoutes = require('./routes/telemedicine');
const paymentRoutes = require('./routes/payments');
const womensHealthRoutes = require('./routes/womensHealth');
const newsfeedRoutes = require('./routes/newsfeed');
const reminderRoutes = require('./routes/reminders');
app.use('/api/auth', authRoutes);
app.use('/api/manager', managerRoutes);
app.use('/api/organization', organizationRoutes);
app.use('/api/clinics', clinicRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/connections', connectionRoutes);
app.use('/api/visits', visitRoutes);
app.use('/api/prescriptions', prescriptionRoutes);
app.use('/api/health-vault', healthVaultRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/telemedicine', telemedicineRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/womens-health', womensHealthRoutes);
app.use('/api/newsfeed', newsfeedRoutes);
app.use('/api/reminders', reminderRoutes);
const waitingRoomRoutes = require('./routes/waitingRoom');
app.use('/api/waiting-room', waitingRoomRoutes);
const intakeFormRoutes = require('./routes/intakeForm');
app.use('/api/intake-form', intakeFormRoutes);

// Phase V1 — Physician Enhancement Routes
const notificationRoutes = require('./routes/notifications');
const messageRoutes = require('./routes/messages');
const patientNoteRoutes = require('./routes/patientNotes');
const templateRoutes = require('./routes/templates');
const researchRoutes = require('./routes/research');
const clubRoutes = require('./routes/clubs');
app.use('/api/notifications', notificationRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/patient-notes', patientNoteRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/research', researchRoutes);
app.use('/api/clubs', clubRoutes);

// Phase V2 — Inventory & CRM
const inventoryRoutes = require('./routes/inventory');
app.use('/api/inventory', inventoryRoutes);
const crmRoutes = require('./routes/crm');
app.use('/api/crm', crmRoutes);

const dashboardRoutes = require('./routes/dashboards');
app.use('/api/dashboards', dashboardRoutes);
const aiRoutes = require('./routes/ai');
app.use('/api/v1/ai', aiRoutes);
const clinicalSupportRoutes = require('./routes/clinicalSupport');
app.use('/api/clinical-support', clinicalSupportRoutes);
const clinicalReferenceRoutes = require('./routes/clinicalReference');
app.use('/api/clinical-reference', clinicalReferenceRoutes);
const clinicAiRoutes = require('./routes/clinicAi');
app.use('/api/clinic-ai', clinicAiRoutes);

// AI Usage Metering
const jwt = require('jsonwebtoken');
const { getMyUsage } = require('./services/aiUsageLimiter');
app.get('/api/ai-usage/my-usage', (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token' });
        req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
        next();
    } catch { return res.status(401).json({ error: 'Invalid token' }); }
}, getMyUsage);

// Twilio Webhooks (public, no auth — Twilio POSTs here)
const webhookRoutes = require('./routes/webhooks');
app.use('/api/webhooks/twilio', webhookRoutes);

// Placeholder routes
app.get('/api', (req, res) => {
    res.json({
        message: 'Tebrazi API',
        version: '1.0.0',
        endpoints: {
            health: '/api/health',
            auth: '/api/auth/*',
            dashboards: '/api/dashboards/*',
            reports: '/api/reports/*',
            documents: '/api/documents/*'
        }
    });
});

// ── Production: Serve built client ────────────────────────
if (process.env.NODE_ENV === 'production') {
    const path = require('path');
    app.use(express.static(path.join(__dirname, '../public')));
    app.get(/^(?!\/api).*$/, (req, res) => {
        res.sendFile(path.join(__dirname, '../public', 'index.html'));
    });
}

// 404 handler (API routes only in production)
app.use((req, res) => {
    res.status(404).json({
        error: 'Not Found',
        message: `Route ${req.method} ${req.path} not found`
    });
});

// Error handler
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(err.status || 500).json({
        error: err.message || 'Internal Server Error',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
});

// Start server
const _server = app.listen(PORT, () => {
    console.log('');
    console.log('🚀 Tebrazi Server');
    console.log(`📡 Server running on port ${PORT}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`✅ Health check: http://localhost:${PORT}/api/health`);
    console.log(`📊 Metrics:      http://localhost:${PORT}/api/metrics`);

    // Start background reminder scheduler
    try {
        const { startReminderScheduler } = require('./services/reminderScheduler');
        startReminderScheduler();
    } catch (e) { console.error('⚠ Reminder scheduler failed to start:', e.message); }

    console.log('');
});
app._server = _server;

module.exports = app;

// ── Global error safety net ──────────────────────────────
process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Rejection:', reason);
    Sentry.captureException(reason);
});

process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
    Sentry.captureException(error);
});

// ── Graceful shutdown ────────────────────────────────────
let isShuttingDown = false;

function gracefulShutdown(signal) {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info({ signal }, 'Graceful shutdown initiated');

    // Stop accepting new connections
    const server = app._server;
    if (server) {
        server.close(async () => {
            logger.info('HTTP server closed');
            try {
                await prisma.$disconnect();
                logger.info('Database disconnected');
            } catch (e) {
                logger.error({ err: e }, 'Error disconnecting database');
            }
            if (redis) {
                try {
                    await redis.quit();
                    logger.info('Redis disconnected');
                } catch (e) {
                    // Redis may already be disconnected
                }
            }
            process.exit(0);
        });
    } else {
        process.exit(0);
    }

    // Force shutdown after 10s
    setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
    }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
