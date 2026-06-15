/**
 * Standardized API Response Helpers
 * 
 * Usage:
 *   const { success, error, paginated } = require('../lib/response');
 *   return success(res, data, 'Visit created', 201);
 *   return error(res, 'Not found', 404);
 *   return paginated(res, visits, total, { page, limit });
 */

const success = (res, data, message = 'Success', statusCode = 200) =>
    res.status(statusCode).json({ success: true, data, message });

const error = (res, message = 'Internal server error', statusCode = 500, details = null) => {
    const payload = { success: false, error: message };
    if (details) payload.details = details;
    return res.status(statusCode).json(payload);
};

const paginated = (res, data, total, { page, limit }) =>
    res.json({
        success: true,
        data,
        pagination: {
            total,
            page,
            limit,
            pages: Math.ceil(total / limit),
            hasMore: page * limit < total
        }
    });

module.exports = { success, error, paginated };
