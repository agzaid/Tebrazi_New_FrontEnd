/**
 * Global test setup for Tebrazi server tests.
 * Common mocks and utilities used across all test files.
 */

// Silence console during tests
global.console = {
    ...console,
    log: jest.fn(),
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    // Keep error for debugging failed tests
    error: console.error,
};

// Common mock factories
global.createMockReq = (overrides = {}) => ({
    user: { id: 'user-1', userType: 'PHYSICIAN', role: 'USER' },
    userId: 'user-1',
    params: {},
    query: {},
    body: {},
    headers: {},
    ip: '127.0.0.1',
    get: jest.fn(),
    ...overrides,
});

global.createMockRes = () => {
    const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn().mockReturnThis(),
        send: jest.fn().mockReturnThis(),
        statusCode: 200,
    };
    return res;
};

global.createMockNext = () => jest.fn();
