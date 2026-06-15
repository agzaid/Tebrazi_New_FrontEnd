/**
 * Middleware Tests
 * Tests for upload validation and audit middleware.
 */

// Mock Prisma for audit middleware
jest.mock('../src/lib/prisma', () => ({
    activityLog: {
        create: jest.fn().mockResolvedValue({ id: 'log-1' }),
    },
}));

const { validateUpload } = require('../src/middleware/uploadValidation');
const { auditLog, logAudit } = require('../src/middleware/audit');
const prisma = require('../src/lib/prisma');

describe('Upload Validation Middleware', () => {
    let req, res, next;

    beforeEach(() => {
        req = { file: null };
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
        };
        next = jest.fn();
    });

    it('should pass when no file is uploaded', () => {
        validateUpload(req, res, next);
        expect(next).toHaveBeenCalled();
    });

    it('should block executable files', () => {
        req.file = {
            originalname: 'virus.exe',
            mimetype: 'application/x-msdownload',
            size: 1024,
        };

        validateUpload(req, res, next);

        expect(res.status).toHaveBeenCalledWith(415);
        expect(next).not.toHaveBeenCalled();
    });

    it('should block double-extension attacks', () => {
        req.file = {
            originalname: 'document.exe.pdf',
            mimetype: 'application/pdf',
            size: 1024,
        };

        validateUpload(req, res, next);

        expect(res.status).toHaveBeenCalledWith(415);
        expect(next).not.toHaveBeenCalled();
    });

    it('should allow valid image files', () => {
        req.file = {
            originalname: 'photo.jpg',
            mimetype: 'image/jpeg',
            size: 2 * 1024 * 1024, // 2MB
        };

        validateUpload(req, res, next);

        expect(next).toHaveBeenCalled();
    });

    it('should allow PDF files', () => {
        req.file = {
            originalname: 'report.pdf',
            mimetype: 'application/pdf',
            size: 5 * 1024 * 1024, // 5MB
        };

        validateUpload(req, res, next);

        expect(next).toHaveBeenCalled();
    });

    it('should block files over 25MB', () => {
        req.file = {
            originalname: 'large-video.mp4',
            mimetype: 'video/mp4',
            size: 30 * 1024 * 1024, // 30MB
        };

        validateUpload(req, res, next);

        expect(res.status).toHaveBeenCalledWith(413);
        expect(next).not.toHaveBeenCalled();
    });
});

describe('Audit Middleware', () => {
    let req, res, next;

    beforeEach(() => {
        req = {
            user: { id: 'user-1' },
            method: 'POST',
            originalUrl: '/api/visits',
            params: {},
            body: {},
            ip: '127.0.0.1',
            get: jest.fn().mockReturnValue('Mozilla/5.0'),
            connection: { remoteAddress: '127.0.0.1' },
        };
        res = {
            statusCode: 200,
            json: jest.fn(),
        };
        next = jest.fn();
        jest.clearAllMocks();
    });

    it('should intercept res.json and log the action', () => {
        const middleware = auditLog('CREATE', 'visit');
        middleware(req, res, next);

        expect(next).toHaveBeenCalled();

        // Call the wrapped json function
        res.json({ id: 'visit-123', status: 'DRAFT' });

        // Audit log should have been called
        expect(prisma.activityLog.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    userId: 'user-1',
                    action: 'CREATE',
                    resource: 'visit',
                }),
            })
        );
    });

    it('should not log when status >= 400', () => {
        const middleware = auditLog('CREATE', 'visit');
        middleware(req, res, next);
        res.statusCode = 400;
        res.json({ error: 'Bad request' });

        expect(prisma.activityLog.create).not.toHaveBeenCalled();
    });

    it('logAudit should write directly to DB', async () => {
        await logAudit('user-1', 'DELETE', 'prescription', 'rx-123', { reason: 'duplicate' });

        expect(prisma.activityLog.create).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    userId: 'user-1',
                    action: 'DELETE',
                    resource: 'prescription',
                    resourceId: 'rx-123',
                }),
            })
        );
    });
});
