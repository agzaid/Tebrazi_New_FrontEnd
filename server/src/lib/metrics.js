/**
 * Request Metrics Middleware
 * 
 * Collects per-route latency, status code distribution, and throughput metrics.
 * Exposes /api/metrics endpoint for monitoring dashboards (Grafana, Datadog, etc.)
 * 
 * Usage: app.use(metrics.middleware);
 *        app.get('/api/metrics', metrics.handler);
 */

const logger = require('./logger');

// ── In-memory metrics store ──────────────────────────────
const metrics = {
    startTime: Date.now(),
    requests: {
        total: 0,
        byMethod: {},
        byStatus: {},
        byRoute: {},
    },
    latency: {
        total: 0,
        count: 0,
        max: 0,
        p95: [],     // Rolling window for p95 calculation
    },
    errors: {
        total: 0,
        last5: [],   // Last 5 errors for quick debugging
    },
};

const MAX_P95_WINDOW = 1000; // Keep last 1000 latencies for p95

// ── Middleware ────────────────────────────────────────────
function middleware(req, res, next) {
    const start = process.hrtime.bigint();

    // Capture response finish
    res.on('finish', () => {
        const durationNs = Number(process.hrtime.bigint() - start);
        const durationMs = Math.round(durationNs / 1e6);
        const route = req.route?.path || req.path;
        const method = req.method;
        const status = res.statusCode;
        const statusGroup = `${Math.floor(status / 100)}xx`;

        // Update counters
        metrics.requests.total++;
        metrics.requests.byMethod[method] = (metrics.requests.byMethod[method] || 0) + 1;
        metrics.requests.byStatus[statusGroup] = (metrics.requests.byStatus[statusGroup] || 0) + 1;

        // Route-level metrics
        const routeKey = `${method} ${route}`;
        if (!metrics.requests.byRoute[routeKey]) {
            metrics.requests.byRoute[routeKey] = { count: 0, totalMs: 0, errors: 0 };
        }
        metrics.requests.byRoute[routeKey].count++;
        metrics.requests.byRoute[routeKey].totalMs += durationMs;
        if (status >= 500) metrics.requests.byRoute[routeKey].errors++;

        // Latency tracking
        metrics.latency.total += durationMs;
        metrics.latency.count++;
        if (durationMs > metrics.latency.max) metrics.latency.max = durationMs;

        // Rolling p95 window
        metrics.latency.p95.push(durationMs);
        if (metrics.latency.p95.length > MAX_P95_WINDOW) {
            metrics.latency.p95.shift();
        }

        // Error tracking
        if (status >= 500) {
            metrics.errors.total++;
            metrics.errors.last5.push({
                time: new Date().toISOString(),
                method, route, status,
                latencyMs: durationMs,
            });
            if (metrics.errors.last5.length > 5) metrics.errors.last5.shift();
        }

        // Log slow requests (> 2s)
        if (durationMs > 2000) {
            logger.warn({ method, route, durationMs, status }, 'Slow request detected');
        }
    });

    next();
}

// ── Calculate p95 ────────────────────────────────────────
function calculateP95(values) {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const idx = Math.ceil(sorted.length * 0.95) - 1;
    return sorted[idx];
}

// ── Metrics endpoint handler ─────────────────────────────
function handler(req, res) {
    const uptimeSeconds = Math.floor((Date.now() - metrics.startTime) / 1000);
    const avgLatency = metrics.latency.count > 0
        ? Math.round(metrics.latency.total / metrics.latency.count)
        : 0;

    // Top 10 slowest routes
    const slowRoutes = Object.entries(metrics.requests.byRoute)
        .map(([route, data]) => ({
            route,
            count: data.count,
            avgMs: Math.round(data.totalMs / data.count),
            errors: data.errors,
        }))
        .sort((a, b) => b.avgMs - a.avgMs)
        .slice(0, 10);

    const mem = process.memoryUsage();

    res.json({
        service: 'Tebrazi API',
        uptime: `${Math.floor(uptimeSeconds / 3600)}h ${Math.floor((uptimeSeconds % 3600) / 60)}m`,
        uptimeSeconds,
        requests: {
            total: metrics.requests.total,
            rps: uptimeSeconds > 0 ? (metrics.requests.total / uptimeSeconds).toFixed(2) : 0,
            byMethod: metrics.requests.byMethod,
            byStatus: metrics.requests.byStatus,
        },
        latency: {
            avgMs: avgLatency,
            maxMs: metrics.latency.max,
            p95Ms: calculateP95(metrics.latency.p95),
        },
        errors: {
            total: metrics.errors.total,
            rate: metrics.requests.total > 0
                ? ((metrics.errors.total / metrics.requests.total) * 100).toFixed(2) + '%'
                : '0%',
            recent: metrics.errors.last5,
        },
        slowRoutes,
        memory: {
            rss: Math.round(mem.rss / 1048576) + 'MB',
            heapUsed: Math.round(mem.heapUsed / 1048576) + 'MB',
            heapTotal: Math.round(mem.heapTotal / 1048576) + 'MB',
            external: Math.round(mem.external / 1048576) + 'MB',
        },
        nodeVersion: process.version,
        pid: process.pid,
    });
}

// ── Reset metrics (useful for testing) ───────────────────
function reset() {
    metrics.startTime = Date.now();
    metrics.requests = { total: 0, byMethod: {}, byStatus: {}, byRoute: {} };
    metrics.latency = { total: 0, count: 0, max: 0, p95: [] };
    metrics.errors = { total: 0, last5: [] };
}

module.exports = { middleware, handler, reset };
