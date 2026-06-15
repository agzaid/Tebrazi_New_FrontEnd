/**
 * Soft delete filter for Prisma queries.
 * Add to WHERE clause for models with deletedAt field (Visit, Prescription, Appointment).
 */
const softDeleteFilter = { deletedAt: null };

/**
 * Parse pagination parameters from query string.
 */
const parsePagination = (query) => {
    const page = Math.max(1, parseInt(query.page) || 1);
    const limit = Math.min(Math.max(1, parseInt(query.limit) || 20), 100);
    return { page, limit, skip: (page - 1) * limit };
};

module.exports = { softDeleteFilter, parsePagination };
