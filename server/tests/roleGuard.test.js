/**
 * Role Guard Tests
 * Tests for requireRole, requireOwner, requireAdmin, requirePermission.
 */

jest.mock('../src/sdk/responses/error', () => ({
    forbidden: jest.fn((res, msg) => res.status(403).json({ error: msg })),
}));

const { requireRole, requireOwner, requireAdmin, requirePermission } = require('../src/sdk/middleware/roleGuard');

describe('roleGuard', () => {
    let res, next;

    beforeEach(() => {
        res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
        next = jest.fn();
        jest.clearAllMocks();
    });

    describe('requireRole', () => {
        it('should call next() for allowed role', () => {
            const req = { orgRole: 'ADMIN' };
            requireRole(['ADMIN', 'OWNER'])(req, res, next);
            expect(next).toHaveBeenCalled();
        });

        it('should reject disallowed role', () => {
            const req = { orgRole: 'MEMBER' };
            requireRole(['ADMIN', 'OWNER'])(req, res, next);
            expect(res.status).toHaveBeenCalledWith(403);
            expect(next).not.toHaveBeenCalled();
        });

        it('should reject when no orgRole', () => {
            const req = {};
            requireRole(['ADMIN'])(req, res, next);
            expect(res.status).toHaveBeenCalledWith(403);
        });
    });

    describe('requireOwner', () => {
        it('should allow OWNER', () => {
            const req = { orgRole: 'OWNER' };
            requireOwner(req, res, next);
            expect(next).toHaveBeenCalled();
        });

        it('should reject non-OWNER', () => {
            const req = { orgRole: 'ADMIN' };
            requireOwner(req, res, next);
            expect(res.status).toHaveBeenCalledWith(403);
        });
    });

    describe('requireAdmin', () => {
        it('should allow ADMIN', () => {
            const req = { orgRole: 'ADMIN' };
            requireAdmin(req, res, next);
            expect(next).toHaveBeenCalled();
        });

        it('should allow OWNER', () => {
            const req = { orgRole: 'OWNER' };
            requireAdmin(req, res, next);
            expect(next).toHaveBeenCalled();
        });

        it('should reject MEMBER', () => {
            const req = { orgRole: 'MEMBER' };
            requireAdmin(req, res, next);
            expect(res.status).toHaveBeenCalledWith(403);
        });
    });

    describe('requirePermission', () => {
        it('should allow user with permission', () => {
            const req = { user: { permissions: ['manage_billing'] } };
            requirePermission('manage_billing')(req, res, next);
            expect(next).toHaveBeenCalled();
        });

        it('should deny user without permission', () => {
            const req = { user: { permissions: ['view_only'] } };
            requirePermission('manage_billing')(req, res, next);
            expect(res.status).toHaveBeenCalledWith(403);
        });

        it('should deny user with no permissions', () => {
            const req = { user: {} };
            requirePermission('manage_billing')(req, res, next);
            expect(res.status).toHaveBeenCalledWith(403);
        });
    });
});
