/**
 * Auth Middleware Tests
 * Tests for authenticateJWT and optionalAuth.
 */

jest.mock('jsonwebtoken', () => ({
    verify: jest.fn(),
}));

jest.mock('../src/sdk/responses/error', () => ({
    unauthorized: jest.fn((res, msg) => res.status(401).json({ error: msg })),
}));

const jwt = require('jsonwebtoken');
const { authenticateJWT, optionalAuth } = require('../src/sdk/middleware/auth');

describe('authenticateJWT', () => {
    let req, res, next;

    beforeEach(() => {
        req = { headers: {} };
        res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
        next = jest.fn();
        jest.clearAllMocks();
    });

    it('should return 401 for missing authorization header', () => {
        authenticateJWT(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 for header without Bearer prefix', () => {
        req.headers.authorization = 'Basic some-token';
        authenticateJWT(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('should set req.user on valid token', () => {
        const decoded = { id: 'user-1', userType: 'PHYSICIAN', role: 'USER' };
        jwt.verify.mockReturnValue(decoded);
        req.headers.authorization = 'Bearer valid.jwt.token';

        authenticateJWT(req, res, next);

        expect(req.user).toEqual(decoded);
        expect(req.userId).toBe('user-1');
        expect(next).toHaveBeenCalled();
    });

    it('should return 401 for expired token', () => {
        jwt.verify.mockImplementation(() => { throw Object.assign(new Error(), { name: 'TokenExpiredError' }); });
        req.headers.authorization = 'Bearer expired.jwt.token';

        authenticateJWT(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
        expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 for invalid token', () => {
        jwt.verify.mockImplementation(() => { throw Object.assign(new Error(), { name: 'JsonWebTokenError' }); });
        req.headers.authorization = 'Bearer invalid.jwt.token';

        authenticateJWT(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
    });
});

describe('optionalAuth', () => {
    let req, res, next;

    beforeEach(() => {
        req = { headers: {} };
        res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
        next = jest.fn();
        jest.clearAllMocks();
    });

    it('should set req.user to null when no token', () => {
        optionalAuth(req, res, next);
        expect(req.user).toBeNull();
        expect(req.userId).toBeNull();
        expect(next).toHaveBeenCalled();
    });

    it('should set req.user on valid token', () => {
        const decoded = { id: 'user-2', userType: 'PATIENT' };
        jwt.verify.mockReturnValue(decoded);
        req.headers.authorization = 'Bearer valid.jwt.token';

        optionalAuth(req, res, next);
        expect(req.user).toEqual(decoded);
        expect(next).toHaveBeenCalled();
    });

    it('should set req.user to null on invalid token without error', () => {
        jwt.verify.mockImplementation(() => { throw new Error('Bad token'); });
        req.headers.authorization = 'Bearer bad.token';

        optionalAuth(req, res, next);
        expect(req.user).toBeNull();
        expect(next).toHaveBeenCalled();
        expect(res.status).not.toHaveBeenCalled(); // No error response
    });
});
