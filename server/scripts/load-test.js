/**
 * Tebrazi API — Load Test Scenarios
 * 
 * Uses k6 (https://k6.io) for load testing.
 * Install: brew install k6
 * Run:     k6 run scripts/load-test.js
 *          k6 run --vus 50 --duration 60s scripts/load-test.js
 */

import http from 'k6/http';
import { check, sleep, group } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// ── Configuration ────────────────────────────────────────
const BASE_URL = __ENV.API_URL || 'http://localhost:3000/api';

// Custom metrics
const errorRate = new Rate('errors');
const loginDuration = new Trend('login_duration', true);
const healthDuration = new Trend('health_duration', true);

// ── Test Stages ──────────────────────────────────────────
export const options = {
    stages: [
        { duration: '30s', target: 10 },   // Ramp up to 10 users
        { duration: '1m',  target: 30 },   // Ramp to 30 users
        { duration: '2m',  target: 30 },   // Sustain 30 users
        { duration: '30s', target: 50 },   // Spike to 50 users
        { duration: '1m',  target: 50 },   // Sustain spike
        { duration: '30s', target: 0 },    // Ramp down
    ],
    thresholds: {
        http_req_duration: ['p(95)<2000'],  // 95% of requests < 2s
        http_req_failed: ['rate<0.05'],     // Error rate < 5%
        errors: ['rate<0.1'],               // Custom error rate < 10%
    },
};

// ── Test Scenarios ───────────────────────────────────────
export default function () {
    // 1. Health Check (every request)
    group('Health Check', () => {
        const res = http.get(`${BASE_URL}/health`);
        healthDuration.add(res.timings.duration);
        check(res, {
            'health returns 200': (r) => r.status === 200,
            'health returns ok': (r) => r.json('status') === 'ok',
            'health under 500ms': (r) => r.timings.duration < 500,
        }) || errorRate.add(1);
    });

    sleep(0.5);

    // 2. Auth Flow
    group('Login Flow', () => {
        const loginRes = http.post(
            `${BASE_URL}/auth/login`,
            JSON.stringify({
                email: `loadtest+${__VU}@tebrazi.com`,
                password: 'LoadTest123!',
            }),
            { headers: { 'Content-Type': 'application/json' } }
        );
        loginDuration.add(loginRes.timings.duration);
        check(loginRes, {
            'login returns 200 or 401': (r) => r.status === 200 || r.status === 401,
            'login under 1s': (r) => r.timings.duration < 1000,
        }) || errorRate.add(1);
    });

    sleep(1);

    // 3. API Root
    group('API Info', () => {
        const res = http.get(`${BASE_URL}`);
        check(res, {
            'api root returns 200': (r) => r.status === 200,
            'api root has version': (r) => r.json('version') !== undefined,
        }) || errorRate.add(1);
    });

    sleep(0.5);

    // 4. Rate Limiter Stress
    group('Rate Limiter', () => {
        // Rapid-fire 5 requests to test rate limiting
        for (let i = 0; i < 5; i++) {
            const res = http.get(`${BASE_URL}/health`);
            check(res, {
                'not rate limited on health': (r) => r.status !== 429,
            });
        }
    });

    sleep(1);
}

// ── Summary Handler ──────────────────────────────────────
export function handleSummary(data) {
    const summary = {
        timestamp: new Date().toISOString(),
        totalRequests: data.metrics.http_reqs?.values?.count || 0,
        avgDuration: Math.round(data.metrics.http_req_duration?.values?.avg || 0),
        p95Duration: Math.round(data.metrics.http_req_duration?.values?.['p(95)'] || 0),
        maxDuration: Math.round(data.metrics.http_req_duration?.values?.max || 0),
        errorRate: (data.metrics.http_req_failed?.values?.rate * 100 || 0).toFixed(2) + '%',
        thresholdsPassed: Object.entries(data.root_group?.thresholds || {})
            .every(([, v]) => v.ok),
    };

    console.log('\n═══════════════════════════════════════════');
    console.log('  Tebrazi Load Test Results');
    console.log('═══════════════════════════════════════════');
    console.log(`  Total Requests:  ${summary.totalRequests}`);
    console.log(`  Avg Latency:     ${summary.avgDuration}ms`);
    console.log(`  P95 Latency:     ${summary.p95Duration}ms`);
    console.log(`  Max Latency:     ${summary.maxDuration}ms`);
    console.log(`  Error Rate:      ${summary.errorRate}`);
    console.log(`  Thresholds:      ${summary.thresholdsPassed ? '✅ PASSED' : '❌ FAILED'}`);
    console.log('═══════════════════════════════════════════\n');

    return {
        stdout: JSON.stringify(summary, null, 2),
    };
}
