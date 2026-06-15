/**
 * Auth Routes Tests
 * Tests for authentication endpoints: login, register, profile.
 */

const request = require('supertest');

// Mock Prisma before importing app
jest.mock('../src/lib/prisma', () => ({
    user: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
    },
    session: {
        create: jest.fn(),
        findFirst: jest.fn(),
        findMany: jest.fn(),
        delete: jest.fn(),
        deleteMany: jest.fn(),
    },
    physicianProfile: {
        create: jest.fn(),
    },
    patientProfile: {
        create: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $disconnect: jest.fn(),
}));

// Mock Sentry
jest.mock('../src/lib/sentry', () => ({
    captureException: jest.fn(),
    init: jest.fn(),
}));

// Mock Logger
jest.mock('../src/lib/logger', () => ({
    info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn(),
    child: jest.fn().mockReturnThis(),
}));

// Mock bcrypt
jest.mock('bcrypt', () => ({
    hash: jest.fn().mockResolvedValue('$2b$10$hashedpassword'),
    compare: jest.fn(),
}));

// Mock jwt
jest.mock('jsonwebtoken', () => ({
    sign: jest.fn().mockReturnValue('mock.jwt.token'),
    verify: jest.fn(),
}));

const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../src/lib/prisma');

// Create a minimal express app for testing
const express = require('express');
const app = express();
app.use(express.json());

// Mount auth routes
const authRoutes = require('../src/routes/auth');
app.use('/api/auth', authRoutes);

describe('Auth Routes', () => {
    afterEach(() => {
        jest.clearAllMocks();
    });

    describe('POST /api/auth/login', () => {
        it('should return 400 for missing credentials', async () => {
            const res = await request(app)
                .post('/api/auth/login')
                .send({});

            expect(res.statusCode).toBe(400);
            expect(res.body.error).toBeDefined();
        });

        it('should return 401 for invalid email', async () => {
            prisma.user.findFirst.mockResolvedValue(null);

            const res = await request(app)
                .post('/api/auth/login')
                .send({ email: 'test@test.com', password: 'password123' });

            expect(res.statusCode).toBe(401);
        });

        it('should return 401 for wrong password', async () => {
            prisma.user.findFirst.mockResolvedValue({
                id: 'user-1',
                email: 'test@test.com',
                passwordHash: '$2b$10$hashed',
                userType: 'PATIENT',
                role: 'USER',
                active: true,
                memberships: [],
            });
            bcrypt.compare.mockResolvedValue(false);

            const res = await request(app)
                .post('/api/auth/login')
                .send({ email: 'test@test.com', password: 'wrong' });

            expect(res.statusCode).toBe(401);
        });

        it('should login successfully with valid credentials', async () => {
            const mockUser = {
                id: 'user-1',
                email: 'test@test.com',
                passwordHash: '$2b$10$hashed',
                displayName: 'Test User',
                userType: 'PATIENT',
                role: 'USER',
                language: 'en',
                active: true,
                memberships: [],
            };
            prisma.user.findFirst.mockResolvedValue(mockUser);
            bcrypt.compare.mockResolvedValue(true);
            prisma.session.create.mockResolvedValue({ id: 'sess-1', token: 'mock.jwt.token' });
            prisma.user.update.mockResolvedValue(mockUser);

            const res = await request(app)
                .post('/api/auth/login')
                .send({ email: 'test@test.com', password: 'password123' });

            expect(res.statusCode).toBe(200);
            expect(res.body.token).toBeDefined();
            expect(res.body.user).toBeDefined();
            expect(res.body.user.email).toBe('test@test.com');
        });
    });

    describe('POST /api/auth/register', () => {
        it('should return 400 for missing fields', async () => {
            const res = await request(app)
                .post('/api/auth/register')
                .send({ email: 'test@test.com' });

            expect(res.statusCode).toBe(400);
        });

        it.skip('should return 409 for duplicate email (needs planConfig mock)', async () => {
            prisma.user.findFirst.mockResolvedValue({ id: 'existing-user' });

            const res = await request(app)
                .post('/api/auth/register')
                .send({
                    email: 'existing@test.com',
                    password: 'Password123',
                    displayName: 'Test User',
                    userType: 'PATIENT',
                });

            expect(res.statusCode).toBe(409);
        });
    });
});
