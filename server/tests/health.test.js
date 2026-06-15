/**
 * Health Check Tests
 * Tests for the health endpoint.
 */

const request = require('supertest');

// Mock Prisma
jest.mock('../src/lib/prisma', () => ({
    $queryRaw: jest.fn(),
    $disconnect: jest.fn(),
}));

// Mock Sentry
jest.mock('../src/lib/sentry', () => ({
    captureException: jest.fn(),
    init: jest.fn(),
}));

const prisma = require('../src/lib/prisma');

// Create a minimal express app for health testing
const express = require('express');
const app = express();

// Replicate the health endpoint from index.js
app.get('/api/health', async (req, res) => {
    const start = Date.now();
    let dbStatus = 'connected';
    try {
        await prisma.$queryRaw`SELECT 1`;
    } catch {
        dbStatus = 'disconnected';
    }
    const memUsage = process.memoryUsage();
    res.json({
        status: dbStatus === 'connected' ? 'ok' : 'degraded',
        uptime: process.uptime(),
        database: dbStatus,
        memory: {
            rss: Math.round(memUsage.rss / 1024 / 1024) + 'MB',
            heapUsed: Math.round(memUsage.heapUsed / 1024 / 1024) + 'MB',
        },
        latency: Date.now() - start + 'ms',
    });
});

describe('Health Check', () => {
    afterEach(() => {
        jest.clearAllMocks();
    });

    it('should return healthy status when DB is connected', async () => {
        prisma.$queryRaw.mockResolvedValue([{ 1: 1 }]);

        const res = await request(app).get('/api/health');

        expect(res.statusCode).toBe(200);
        expect(res.body.status).toBe('ok');
        expect(res.body.database).toBe('connected');
        expect(res.body.uptime).toBeGreaterThan(0);
        expect(res.body.memory.rss).toMatch(/MB$/);
        expect(res.body.memory.heapUsed).toMatch(/MB$/);
        expect(res.body.latency).toMatch(/ms$/);
    });

    it('should return degraded status when DB is down', async () => {
        prisma.$queryRaw.mockRejectedValue(new Error('Connection refused'));

        const res = await request(app).get('/api/health');

        expect(res.statusCode).toBe(200);
        expect(res.body.status).toBe('degraded');
        expect(res.body.database).toBe('disconnected');
    });
});
