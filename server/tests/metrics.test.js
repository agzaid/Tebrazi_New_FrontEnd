/**
 * Metrics Middleware Tests
 */

const { middleware, handler, reset } = require('../src/lib/metrics');

describe('Metrics Middleware', () => {
    let req, res, next;

    beforeEach(() => {
        reset();
        req = { method: 'GET', path: '/api/test', route: { path: '/test' } };
        res = {
            statusCode: 200,
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
            on: jest.fn(),
        };
        next = jest.fn();
    });

    it('should call next()', () => {
        middleware(req, res, next);
        expect(next).toHaveBeenCalled();
    });

    it('should register a finish listener', () => {
        middleware(req, res, next);
        expect(res.on).toHaveBeenCalledWith('finish', expect.any(Function));
    });

    it('should track request on finish', () => {
        middleware(req, res, next);
        // Simulate response finish
        const finishHandler = res.on.mock.calls[0][1];
        finishHandler();
    });

    it('handler should return metrics JSON', () => {
        const metricsReq = {};
        const metricsRes = {
            json: jest.fn(),
        };
        handler(metricsReq, metricsRes);
        expect(metricsRes.json).toHaveBeenCalledWith(
            expect.objectContaining({
                service: 'Tebrazi API',
                requests: expect.objectContaining({ total: expect.any(Number) }),
                latency: expect.objectContaining({ avgMs: expect.any(Number) }),
                errors: expect.objectContaining({ total: expect.any(Number) }),
                memory: expect.objectContaining({ rss: expect.any(String) }),
            })
        );
    });

    it('reset should clear all metrics', () => {
        const metricsRes = { json: jest.fn() };
        // Add some data first
        middleware(req, res, next);
        const finishHandler = res.on.mock.calls[0][1];
        finishHandler();

        // Reset
        reset();

        // Verify clean state
        handler({}, metricsRes);
        const result = metricsRes.json.mock.calls[0][0];
        expect(result.requests.total).toBe(0);
        expect(result.errors.total).toBe(0);
    });
});
