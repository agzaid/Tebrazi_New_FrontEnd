/**
 * Clinic Inventory Management
 *
 * Physicians track medical supplies and medications per-clinic.
 * Integrates with prescriptions (auto-deduct) and visits (consumables).
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

// ============================================================================
// AUTH MIDDLEWARE
// ============================================================================

const authCheck = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'No token provided' });
        }
        const token = authHeader.substring(7);
        req.user = jwt.verify(token, process.env.JWT_SECRET);
        next();
    } catch (error) {
        return res.status(401).json({ error: 'Invalid token' });
    }
};

router.use(authCheck);

// Physician-only middleware
const physicianOnly = (req, res, next) => {
    if (req.user.userType !== 'PHYSICIAN') {
        return res.status(403).json({ error: 'Only physicians can manage inventory' });
    }
    next();
};

router.use(physicianOnly);

// Helper: verify clinic ownership
const verifyClinicOwnership = async (userId, clinicId) => {
    const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
    if (!physician) return null;
    const clinic = await prisma.clinic.findFirst({
        where: { id: clinicId, physicianId: physician.id }
    });
    return clinic ? physician : null;
};

// ============================================================================
// LIST ITEMS
// ============================================================================

/**
 * GET /api/inventory?clinicId=&category=&search=&stockStatus=
 * List inventory items for a clinic with optional filters.
 */
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, category, search, stockStatus, limit } = req.query;

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        const where = { clinic: { physicianId: physician.id }, isActive: true };
        if (clinicId) where.clinicId = clinicId;
        if (category) where.category = category;
        if (search) {
            where.OR = [
                { name: { contains: search, mode: 'insensitive' } },
                { sku: { contains: search, mode: 'insensitive' } },
                { supplier: { contains: search, mode: 'insensitive' } }
            ];
        }
        if (stockStatus === 'low') {
            where.currentStock = { lte: prisma.inventoryItem.fields?.reorderLevel || 10 };
            // Use raw condition for comparing two fields
            where.AND = [{ currentStock: { gt: 0 } }];
        } else if (stockStatus === 'out') {
            where.currentStock = { lte: 0 };
        }

        const items = await prisma.inventoryItem.findMany({
            where,
            include: {
                clinic: { select: { id: true, name: true } },
                _count: { select: { transactions: true } }
            },
            orderBy: { name: 'asc' },
            take: parseInt(limit) || 100
        });

        // Mark low stock items
        const enriched = items.map(item => ({
            ...item,
            isLowStock: item.currentStock > 0 && item.currentStock <= item.reorderLevel,
            isOutOfStock: item.currentStock <= 0,
            totalValue: item.currentStock * (item.unitCost || 0)
        }));

        return res.json(enriched);
    } catch (error) {
        console.error('[Inventory] List error:', error);
        return res.status(500).json({ error: 'Failed to list inventory' });
    }
});

// ============================================================================
// DASHBOARD SUMMARY
// ============================================================================

/**
 * GET /api/inventory/summary?clinicId=
 * Dashboard widget data: total items, low stock, expiring soon, total value.
 */
router.get('/summary', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId } = req.query;

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json({ totalItems: 0, lowStock: 0, expiringSoon: 0, outOfStock: 0, totalValue: 0 });

        const clinicWhere = { physicianId: physician.id };
        if (clinicId) clinicWhere.id = clinicId;

        const clinics = await prisma.clinic.findMany({
            where: clinicWhere,
            select: { id: true }
        });
        const clinicIds = clinics.map(c => c.id);

        const baseWhere = { clinicId: { in: clinicIds }, isActive: true };

        const [totalItems, allItems] = await Promise.all([
            prisma.inventoryItem.count({ where: baseWhere }),
            prisma.inventoryItem.findMany({
                where: baseWhere,
                select: { currentStock: true, reorderLevel: true, unitCost: true, expiryDate: true }
            })
        ]);

        const thirtyDaysFromNow = new Date();
        thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

        const lowStock = allItems.filter(i => i.currentStock > 0 && i.currentStock <= i.reorderLevel).length;
        const outOfStock = allItems.filter(i => i.currentStock <= 0).length;
        const expiringSoon = allItems.filter(i => i.expiryDate && new Date(i.expiryDate) <= thirtyDaysFromNow).length;
        const totalValue = allItems.reduce((sum, i) => sum + (i.currentStock * (i.unitCost || 0)), 0);

        return res.json({ totalItems, lowStock, outOfStock, expiringSoon, totalValue });
    } catch (error) {
        console.error('[Inventory] Summary error:', error);
        return res.status(500).json({ error: 'Failed to get inventory summary' });
    }
});

// ============================================================================
// LOW STOCK ITEMS
// ============================================================================

/**
 * GET /api/inventory/low-stock?clinicId=
 * Items at or below reorder level.
 */
router.get('/low-stock', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId } = req.query;

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        const clinicWhere = { physicianId: physician.id };
        if (clinicId) clinicWhere.id = clinicId;

        const clinics = await prisma.clinic.findMany({ where: clinicWhere, select: { id: true } });
        const clinicIds = clinics.map(c => c.id);

        // Use raw query to compare currentStock <= reorderLevel
        const items = await prisma.inventoryItem.findMany({
            where: {
                clinicId: { in: clinicIds },
                isActive: true,
            },
            include: {
                clinic: { select: { name: true } }
            },
            orderBy: { currentStock: 'asc' }
        });

        const lowStockItems = items
            .filter(i => i.currentStock <= i.reorderLevel)
            .map(i => ({
                ...i,
                isOutOfStock: i.currentStock <= 0,
                deficit: i.reorderLevel - i.currentStock
            }));

        return res.json(lowStockItems);
    } catch (error) {
        console.error('[Inventory] Low stock error:', error);
        return res.status(500).json({ error: 'Failed to get low stock items' });
    }
});

// ============================================================================
// EXPIRING SOON
// ============================================================================

/**
 * GET /api/inventory/expiring-soon?clinicId=&days=30
 * Items expiring within specified days.
 */
router.get('/expiring-soon', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, days } = req.query;

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        const clinicWhere = { physicianId: physician.id };
        if (clinicId) clinicWhere.id = clinicId;

        const clinics = await prisma.clinic.findMany({ where: clinicWhere, select: { id: true } });
        const clinicIds = clinics.map(c => c.id);

        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() + (parseInt(days) || 30));

        const items = await prisma.inventoryItem.findMany({
            where: {
                clinicId: { in: clinicIds },
                isActive: true,
                expiryDate: { lte: cutoff },
                currentStock: { gt: 0 }
            },
            include: {
                clinic: { select: { name: true } }
            },
            orderBy: { expiryDate: 'asc' }
        });

        const enriched = items.map(i => ({
            ...i,
            daysUntilExpiry: Math.ceil((new Date(i.expiryDate) - new Date()) / (1000 * 60 * 60 * 24)),
            isExpired: new Date(i.expiryDate) < new Date()
        }));

        return res.json(enriched);
    } catch (error) {
        console.error('[Inventory] Expiring soon error:', error);
        return res.status(500).json({ error: 'Failed to get expiring items' });
    }
});

// ============================================================================
// CREATE ITEM
// ============================================================================

/**
 * POST /api/inventory
 * Create a new inventory item.
 */
router.post('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, name, category, sku, unit, unitCost, sellingPrice, currentStock, reorderLevel, expiryDate, supplier, notes } = req.body;

        if (!clinicId || !name) {
            return res.status(400).json({ error: 'clinicId and name are required' });
        }

        const physician = await verifyClinicOwnership(userId, clinicId);
        if (!physician) return res.status(403).json({ error: 'Not your clinic' });

        const item = await prisma.inventoryItem.create({
            data: {
                clinicId,
                name: name.trim(),
                category: category || 'MEDICATION',
                sku: sku || null,
                unit: unit || 'tablet',
                unitCost: unitCost ? parseFloat(unitCost) : null,
                sellingPrice: sellingPrice ? parseFloat(sellingPrice) : null,
                currentStock: parseInt(currentStock) || 0,
                reorderLevel: parseInt(reorderLevel) || 10,
                expiryDate: expiryDate ? new Date(expiryDate) : null,
                supplier: supplier || null,
                notes: notes || null
            },
            include: { clinic: { select: { name: true } } }
        });

        // If initial stock > 0, create a STOCK_IN transaction
        if (item.currentStock > 0) {
            await prisma.inventoryTransaction.create({
                data: {
                    itemId: item.id,
                    type: 'STOCK_IN',
                    quantity: item.currentStock,
                    previousStock: 0,
                    newStock: item.currentStock,
                    notes: 'Initial stock',
                    performedById: userId
                }
            });
        }

        return res.status(201).json(item);
    } catch (error) {
        console.error('[Inventory] Create error:', error);
        return res.status(500).json({ error: 'Failed to create inventory item' });
    }
});

// ============================================================================
// UPDATE ITEM
// ============================================================================

/**
 * PUT /api/inventory/:id
 * Update item details (not stock — use stock-in/out/adjust for that).
 */
router.put('/:id', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { name, category, sku, unit, unitCost, sellingPrice, reorderLevel, expiryDate, supplier, notes } = req.body;

        const item = await prisma.inventoryItem.findUnique({ where: { id } });
        if (!item) return res.status(404).json({ error: 'Item not found' });

        const physician = await verifyClinicOwnership(userId, item.clinicId);
        if (!physician) return res.status(403).json({ error: 'Not your clinic' });

        const updateData = {};
        if (name !== undefined) updateData.name = name.trim();
        if (category !== undefined) updateData.category = category;
        if (sku !== undefined) updateData.sku = sku;
        if (unit !== undefined) updateData.unit = unit;
        if (unitCost !== undefined) updateData.unitCost = unitCost ? parseFloat(unitCost) : null;
        if (sellingPrice !== undefined) updateData.sellingPrice = sellingPrice ? parseFloat(sellingPrice) : null;
        if (reorderLevel !== undefined) updateData.reorderLevel = parseInt(reorderLevel);
        if (expiryDate !== undefined) updateData.expiryDate = expiryDate ? new Date(expiryDate) : null;
        if (supplier !== undefined) updateData.supplier = supplier;
        if (notes !== undefined) updateData.notes = notes;

        const updated = await prisma.inventoryItem.update({
            where: { id },
            data: updateData,
            include: { clinic: { select: { name: true } } }
        });

        return res.json(updated);
    } catch (error) {
        console.error('[Inventory] Update error:', error);
        return res.status(500).json({ error: 'Failed to update item' });
    }
});

// ============================================================================
// DELETE ITEM (soft)
// ============================================================================

/**
 * DELETE /api/inventory/:id
 * Soft-delete — sets isActive to false.
 */
router.delete('/:id', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;

        const item = await prisma.inventoryItem.findUnique({ where: { id } });
        if (!item) return res.status(404).json({ error: 'Item not found' });

        const physician = await verifyClinicOwnership(userId, item.clinicId);
        if (!physician) return res.status(403).json({ error: 'Not your clinic' });

        await prisma.inventoryItem.update({
            where: { id },
            data: { isActive: false }
        });

        return res.json({ message: 'Item deactivated' });
    } catch (error) {
        console.error('[Inventory] Delete error:', error);
        return res.status(500).json({ error: 'Failed to delete item' });
    }
});

// ============================================================================
// STOCK OPERATIONS
// ============================================================================

/**
 * POST /api/inventory/:id/stock-in
 * Add stock. Body: { quantity, batchNumber?, expiryDate?, notes? }
 */
router.post('/:id/stock-in', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { quantity, batchNumber, expiryDate, notes } = req.body;

        if (!quantity || quantity <= 0) {
            return res.status(400).json({ error: 'quantity must be a positive number' });
        }

        const item = await prisma.inventoryItem.findUnique({ where: { id } });
        if (!item || !item.isActive) return res.status(404).json({ error: 'Item not found' });

        const physician = await verifyClinicOwnership(userId, item.clinicId);
        if (!physician) return res.status(403).json({ error: 'Not your clinic' });

        const previousStock = item.currentStock;
        const newStock = previousStock + parseInt(quantity);

        // Update stock and create transaction in a transaction
        const [updatedItem, transaction] = await prisma.$transaction([
            prisma.inventoryItem.update({
                where: { id },
                data: {
                    currentStock: newStock,
                    expiryDate: expiryDate ? new Date(expiryDate) : item.expiryDate
                }
            }),
            prisma.inventoryTransaction.create({
                data: {
                    itemId: id,
                    type: 'STOCK_IN',
                    quantity: parseInt(quantity),
                    previousStock,
                    newStock,
                    batchNumber: batchNumber || null,
                    expiryDate: expiryDate ? new Date(expiryDate) : null,
                    notes: notes || null,
                    performedById: userId
                }
            })
        ]);

        return res.json({ item: updatedItem, transaction });
    } catch (error) {
        console.error('[Inventory] Stock-in error:', error);
        return res.status(500).json({ error: 'Failed to stock in' });
    }
});

/**
 * POST /api/inventory/:id/stock-out
 * Manually deduct stock. Body: { quantity, notes?, visitId? }
 */
router.post('/:id/stock-out', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { quantity, notes, visitId } = req.body;

        if (!quantity || quantity <= 0) {
            return res.status(400).json({ error: 'quantity must be a positive number' });
        }

        const item = await prisma.inventoryItem.findUnique({ where: { id } });
        if (!item || !item.isActive) return res.status(404).json({ error: 'Item not found' });

        const physician = await verifyClinicOwnership(userId, item.clinicId);
        if (!physician) return res.status(403).json({ error: 'Not your clinic' });

        const previousStock = item.currentStock;
        const newStock = Math.max(0, previousStock - parseInt(quantity));

        const [updatedItem, transaction] = await prisma.$transaction([
            prisma.inventoryItem.update({
                where: { id },
                data: { currentStock: newStock }
            }),
            prisma.inventoryTransaction.create({
                data: {
                    itemId: id,
                    type: 'STOCK_OUT',
                    quantity: -parseInt(quantity),
                    previousStock,
                    newStock,
                    notes: notes || null,
                    visitId: visitId || null,
                    performedById: userId
                }
            })
        ]);

        return res.json({ item: updatedItem, transaction });
    } catch (error) {
        console.error('[Inventory] Stock-out error:', error);
        return res.status(500).json({ error: 'Failed to stock out' });
    }
});

/**
 * POST /api/inventory/:id/adjust
 * Set stock to an exact number. Body: { newStock, notes? }
 */
router.post('/:id/adjust', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { newStock: targetStock, notes } = req.body;

        if (targetStock === undefined || targetStock < 0) {
            return res.status(400).json({ error: 'newStock must be a non-negative number' });
        }

        const item = await prisma.inventoryItem.findUnique({ where: { id } });
        if (!item || !item.isActive) return res.status(404).json({ error: 'Item not found' });

        const physician = await verifyClinicOwnership(userId, item.clinicId);
        if (!physician) return res.status(403).json({ error: 'Not your clinic' });

        const previousStock = item.currentStock;
        const delta = parseInt(targetStock) - previousStock;

        const [updatedItem, transaction] = await prisma.$transaction([
            prisma.inventoryItem.update({
                where: { id },
                data: { currentStock: parseInt(targetStock) }
            }),
            prisma.inventoryTransaction.create({
                data: {
                    itemId: id,
                    type: 'ADJUSTMENT',
                    quantity: delta,
                    previousStock,
                    newStock: parseInt(targetStock),
                    notes: notes || `Adjusted from ${previousStock} to ${targetStock}`,
                    performedById: userId
                }
            })
        ]);

        return res.json({ item: updatedItem, transaction });
    } catch (error) {
        console.error('[Inventory] Adjust error:', error);
        return res.status(500).json({ error: 'Failed to adjust stock' });
    }
});

// ============================================================================
// TRANSACTION HISTORY
// ============================================================================

/**
 * GET /api/inventory/:id/history
 * Full transaction log for a specific item.
 */
router.get('/:id/history', async (req, res) => {
    try {
        const userId = req.user.id;
        const { id } = req.params;
        const { limit } = req.query;

        const item = await prisma.inventoryItem.findUnique({ where: { id } });
        if (!item) return res.status(404).json({ error: 'Item not found' });

        const physician = await verifyClinicOwnership(userId, item.clinicId);
        if (!physician) return res.status(403).json({ error: 'Not your clinic' });

        const transactions = await prisma.inventoryTransaction.findMany({
            where: { itemId: id },
            orderBy: { createdAt: 'desc' },
            take: parseInt(limit) || 50
        });

        // Enrich with performer names
        const userIds = [...new Set(transactions.map(t => t.performedById))];
        const users = await prisma.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, displayName: true }
        });
        const userMap = Object.fromEntries(users.map(u => [u.id, u.displayName]));

        const enriched = transactions.map(t => ({
            ...t,
            performedByName: userMap[t.performedById] || 'Unknown'
        }));

        return res.json({ item, transactions: enriched });
    } catch (error) {
        console.error('[Inventory] History error:', error);
        return res.status(500).json({ error: 'Failed to get transaction history' });
    }
});

// ============================================================================
// DISPENSE (called by prescription flow)
// ============================================================================

/**
 * POST /api/inventory/dispense
 * Auto-deduct stock when a prescription is dispensed.
 * Body: { prescriptionId, items: [{ itemId, quantity }] }
 */
router.post('/dispense', async (req, res) => {
    try {
        const userId = req.user.id;
        const { prescriptionId, items } = req.body;

        if (!prescriptionId || !items?.length) {
            return res.status(400).json({ error: 'prescriptionId and items are required' });
        }

        const results = [];

        for (const { itemId, quantity } of items) {
            const item = await prisma.inventoryItem.findUnique({ where: { id: itemId } });
            if (!item || !item.isActive) continue;

            const previousStock = item.currentStock;
            const newStock = Math.max(0, previousStock - (parseInt(quantity) || 1));

            const [updatedItem, transaction] = await prisma.$transaction([
                prisma.inventoryItem.update({
                    where: { id: itemId },
                    data: { currentStock: newStock }
                }),
                prisma.inventoryTransaction.create({
                    data: {
                        itemId,
                        type: 'DISPENSED',
                        quantity: -(parseInt(quantity) || 1),
                        previousStock,
                        newStock,
                        prescriptionId,
                        notes: `Dispensed for prescription`,
                        performedById: userId
                    }
                })
            ]);

            results.push({ item: updatedItem, transaction });
        }

        return res.json({ dispensed: results.length, results });
    } catch (error) {
        console.error('[Inventory] Dispense error:', error);
        return res.status(500).json({ error: 'Failed to dispense items' });
    }
});

module.exports = router;
