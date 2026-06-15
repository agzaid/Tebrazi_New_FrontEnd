/**
 * Lib Utilities Tests
 * Tests for queryHelpers and response helpers.
 */

describe('queryHelpers', () => {
    const { softDeleteFilter, parsePagination, paginatedResponse } = require('../src/lib/queryHelpers');

    describe('softDeleteFilter', () => {
        it('should return { deletedAt: null }', () => {
            expect(softDeleteFilter).toEqual({ deletedAt: null });
        });
    });

    describe('parsePagination', () => {
        it('should return defaults for empty query', () => {
            const result = parsePagination({});
            expect(result.page).toBe(1);
            expect(result.limit).toBe(20);
            expect(result.skip).toBe(0);
        });

        it('should parse page and limit', () => {
            const result = parsePagination({ page: '3', limit: '10' });
            expect(result.page).toBe(3);
            expect(result.limit).toBe(10);
            expect(result.skip).toBe(20);
        });

        it('should cap limit at 100', () => {
            const result = parsePagination({ limit: '500' });
            expect(result.limit).toBe(100);
        });

        it('should handle negative page', () => {
            const result = parsePagination({ page: '-1' });
            expect(result.page).toBe(1);
        });

        it('should handle non-numeric values', () => {
            const result = parsePagination({ page: 'abc', limit: 'xyz' });
            expect(result.page).toBe(1);
            expect(result.limit).toBe(20);
        });
    });
});

describe('response helpers', () => {
    const { success, error, paginated } = require('../src/lib/response');
    let res;

    beforeEach(() => {
        res = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
        };
    });

    describe('success', () => {
        it('should return 200 with data', () => {
            success(res, { id: '1' });
            expect(res.status).toHaveBeenCalledWith(200);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
                success: true,
                data: { id: '1' },
            }));
        });

        it('should accept custom status code', () => {
            success(res, null, 'Created', 201);
            expect(res.status).toHaveBeenCalledWith(201);
        });
    });

    describe('error', () => {
        it('should return 500 by default', () => {
            error(res);
            expect(res.status).toHaveBeenCalledWith(500);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
                success: false,
            }));
        });

        it('should accept custom status and message', () => {
            error(res, 'Not found', 404);
            expect(res.status).toHaveBeenCalledWith(404);
            expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
                error: 'Not found',
            }));
        });

        it('should include details when provided', () => {
            error(res, 'Validation failed', 400, { field: 'email' });
            const call = res.json.mock.calls[0][0];
            expect(call.details).toEqual({ field: 'email' });
        });
    });

    describe('paginated', () => {
        it('should include pagination metadata', () => {
            paginated(res, [1, 2, 3], 50, { page: 1, limit: 20 });
            const call = res.json.mock.calls[0][0];
            expect(call.success).toBe(true);
            expect(call.data).toEqual([1, 2, 3]);
            expect(call.pagination.total).toBe(50);
            expect(call.pagination.pages).toBe(3);
            expect(call.pagination.hasMore).toBe(true);
        });

        it('should set hasMore to false on last page', () => {
            paginated(res, [1], 5, { page: 3, limit: 2 });
            const call = res.json.mock.calls[0][0];
            expect(call.pagination.hasMore).toBe(false);
        });
    });
});
