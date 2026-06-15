/**
 * requireUserType Middleware Tests
 */

const requireUserType = require('../src/middleware/requireUserType');

describe('requireUserType', () => {
    let res, next;

    beforeEach(() => {
        res = { status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() };
        next = jest.fn();
    });

    it('should call next() for allowed user type', () => {
        const req = { user: { id: '1', userType: 'PHYSICIAN' } };
        requireUserType('PHYSICIAN')(req, res, next);
        expect(next).toHaveBeenCalled();
    });

    it('should return 403 for disallowed user type', () => {
        const req = { user: { id: '1', userType: 'PATIENT' } };
        requireUserType('PHYSICIAN')(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(next).not.toHaveBeenCalled();
    });

    it('should return 401 when no user', () => {
        const req = {};
        requireUserType('PHYSICIAN')(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
    });

    it('should return 401 when user has no userType', () => {
        const req = { user: { id: '1' } };
        requireUserType('PHYSICIAN')(req, res, next);
        expect(res.status).toHaveBeenCalledWith(401);
    });

    it('should accept multiple types', () => {
        const req = { user: { id: '1', userType: 'PATIENT' } };
        requireUserType('PHYSICIAN', 'PATIENT')(req, res, next);
        expect(next).toHaveBeenCalled();
    });

    it('should handle ADMIN type', () => {
        const req = { user: { id: '1', userType: 'ADMIN' } };
        requireUserType('ADMIN')(req, res, next);
        expect(next).toHaveBeenCalled();
    });

    it('should reject type not in allowed list', () => {
        const req = { user: { id: '1', userType: 'ADMIN' } };
        requireUserType('PHYSICIAN', 'PATIENT')(req, res, next);
        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith(
            expect.objectContaining({ error: expect.stringContaining('PHYSICIAN, PATIENT') })
        );
    });
});
