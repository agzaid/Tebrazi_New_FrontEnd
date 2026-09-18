/**
 * Payments & Invoices Routes
 *
 * Physicians create payments for consultations.
 * Patients view payment history and receipts.
 * Supports: Card, Cash, Bank Transfer, Mobile Wallet.
 * Stripe integration ready (stripePaymentId / stripeReceiptUrl fields).
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const prisma = require('../lib/prisma');
const logger = require('../lib/logger');



router.use(authCheck);

// Helper: generate invoice number (accepts prisma client for transaction safety)
// Uses findFirst(orderBy desc) instead of count() to prevent duplicate numbers
const generateInvoiceNumber = async (prismaClient = prisma) => {
    const latest = await prismaClient.invoice.findFirst({
        orderBy: { createdAt: 'desc' },
        select: { invoiceNumber: true },
    });
    let nextNum = 1;
    if (latest?.invoiceNumber) {
        const match = latest.invoiceNumber.match(/(\d+)$/);
        if (match) nextNum = parseInt(match[1], 10) + 1;
    }
    return `TBR-INV-${nextNum.toString().padStart(6, '0')}`;
};

// ============================================================================
// LIST PAYMENTS
// ============================================================================

/**
 * GET /api/payments
 * Physician: payments they've created. Patient: their payment history.
 * Query: ?status=COMPLETED&clinicId=xxx
 */
router.get('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const userType = req.user.userType;
        const { status, clinicId } = req.query;

        let where = {};
        if (userType === 'PHYSICIAN') {
            const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
            if (!physician) return res.json([]);
            where.physicianId = physician.id;
        } else {
            where.patientUserId = userId;
        }
        if (status) where.status = status;
        if (clinicId) where.clinicId = clinicId;

        const payments = await prisma.payment.findMany({
            where,
            include: {
                clinic: { select: { name: true } },
                physician: { select: { specialty: true, user: { select: { displayName: true } } } },
                invoice: true
            },
            orderBy: { createdAt: 'desc' }
        });

        // Batch-fetch patient names (avoid N+1)
        const cpIds = [...new Set(payments.filter(p => p.patientUserId?.startsWith('cp_')).map(p => p.patientUserId.replace('cp_', '')))];
        const userIds = [...new Set(payments.filter(p => p.patientUserId && !p.patientUserId.startsWith('cp_')).map(p => p.patientUserId))];

        const [clinicPatients, users] = await Promise.all([
            cpIds.length > 0
                ? prisma.clinicPatient.findMany({ where: { id: { in: cpIds } }, select: { id: true, name: true } })
                : [],
            userIds.length > 0
                ? prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, displayName: true } })
                : []
        ]);

        const cpMap = Object.fromEntries(clinicPatients.map(cp => [`cp_${cp.id}`, cp.name || 'Patient File']));
        const userMap = Object.fromEntries(users.map(u => [u.id, u.displayName]));
        const patientMap = { ...cpMap, ...userMap };

        const enriched = payments.map(p => ({
            ...p,
            patientName: patientMap[p.patientUserId] || 'Unknown Patient',
        }));

        return res.json(enriched);
    } catch (error) {
        logger.error({ err: error }, '[Payments] List error');
        return res.status(500).json({ error: 'Failed to list payments' });
    }
});

// ============================================================================
// PATIENTS LIST (for payment dropdown — merges connections + clinic files)
// ============================================================================

/**
 * GET /api/payments/patients-list
 * Returns deduplicated list of all patients the physician can create payments for.
 * Merges connected patients (DoctorPatientConnection) + clinic patient files (ClinicPatient).
 */
router.get('/patients-list', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json([]);

        // 1. Connected patients (deduplicated)
        const connections = await prisma.doctorPatientConnection.findMany({
            where: { physicianUserId: userId, status: 'ACCEPTED' },
            include: { patientUser: { select: { id: true, displayName: true } } }
        });
        const seen = new Set();
        const patients = [];
        connections.forEach(c => {
            const uid = c.patientUser?.id;
            if (uid && !seen.has(uid)) {
                seen.add(uid);
                patients.push({ id: uid, name: c.patientUser.displayName, source: 'connected' });
            }
        });

        // 2. Clinic patient files (may or may not be linked to a user account)
        const clinicPatients = await prisma.clinicPatient.findMany({
            where: { physicianUserId: userId },
            select: { id: true, name: true, linkedUserId: true }
        });
        clinicPatients.forEach(cp => {
            if (cp.linkedUserId && seen.has(cp.linkedUserId)) return; // already in list
            if (cp.linkedUserId) seen.add(cp.linkedUserId);
            patients.push({
                id: cp.linkedUserId || `cp_${cp.id}`,
                name: cp.name,
                source: 'file',
                clinicPatientId: cp.id,
                linkedUserId: cp.linkedUserId || null
            });
        });

        return res.json(patients);
    } catch (error) {
        logger.error({ err: error }, '[Payments] Patients list error');
        return res.status(500).json({ error: 'Failed to get patients list' });
    }
});

// ============================================================================
// FEE TEMPLATES (I1)
// ============================================================================

/**
 * GET /api/payments/fee-templates
 * Returns default consultation fee presets.
 */
router.get('/fee-templates', async (req, res) => {
    try {
        // Static defaults — customizable in Phase 12 (Settings)
        const templates = [
            { label: 'Initial Consultation', amount: 500, description: 'Initial consultation fee' },
            { label: 'Follow-up Visit', amount: 300, description: 'Follow-up visit fee' },
            { label: 'Specialist Consultation', amount: 800, description: 'Specialist consultation fee' },
            { label: 'Telemedicine Session', amount: 250, description: 'Telemedicine session fee' },
            { label: 'Lab / Investigation', amount: 150, description: 'Laboratory investigation fee' },
            { label: 'Procedure', amount: 1200, description: 'Medical procedure fee' },
        ];
        return res.json(templates);
    } catch (error) {
        logger.error({ err: error }, '[Payments] Fee templates error');
        return res.status(500).json({ error: 'Failed to get fee templates' });
    }
});

// ============================================================================
// REVENUE ANALYTICS (I5)
// ============================================================================

/**
 * GET /api/payments/revenue
 * Physician: 12-month revenue, per-clinic breakdown, method distribution.
 */
router.get('/revenue', async (req, res) => {
    try {
        const userId = req.user.id;
        const { period, clinicId } = req.query;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json({ monthly: [], byClinic: [], byMethod: {} });

        // Determine date window from period param
        const rangeStart = new Date();
        if (period === '30d') rangeStart.setDate(rangeStart.getDate() - 30);
        else if (period === '90d') rangeStart.setDate(rangeStart.getDate() - 90);
        else if (period === '6m') rangeStart.setMonth(rangeStart.getMonth() - 6);
        else if (period === '1y') rangeStart.setFullYear(rangeStart.getFullYear() - 1);
        else rangeStart.setMonth(rangeStart.getMonth() - 11); // default 12 months
        rangeStart.setDate(1);
        rangeStart.setHours(0, 0, 0, 0);

        const payments = await prisma.payment.findMany({
            where: {
                physicianId: physician.id,
                status: 'COMPLETED',
                paidAt: { gte: rangeStart },
                ...(clinicId ? { clinicId } : {})
            },
            include: { clinic: { select: { name: true } } }
        });

        // Monthly aggregation
        const monthlyMap = {};
        for (let i = 0; i < 12; i++) {
            const d = new Date();
            d.setMonth(d.getMonth() - (11 - i));
            const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
            const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
            monthlyMap[key] = { month: key, label, revenue: 0, count: 0 };
        }
        payments.forEach(p => {
            if (p.paidAt) {
                const key = `${p.paidAt.getFullYear()}-${String(p.paidAt.getMonth() + 1).padStart(2, '0')}`;
                if (monthlyMap[key]) {
                    monthlyMap[key].revenue += p.amount;
                    monthlyMap[key].count++;
                }
            }
        });
        const monthly = Object.values(monthlyMap);

        // Per-clinic breakdown
        const clinicMap = {};
        payments.forEach(p => {
            const name = p.clinic?.name || 'Unknown';
            if (!clinicMap[name]) clinicMap[name] = { clinic: name, total: 0, count: 0 };
            clinicMap[name].total += p.amount;
            clinicMap[name].count++;
        });
        const byClinic = Object.values(clinicMap).sort((a, b) => b.total - a.total);

        // Method distribution
        const byMethod = {};
        payments.forEach(p => {
            const m = p.method || 'UNKNOWN';
            byMethod[m] = (byMethod[m] || 0) + p.amount;
        });

        // Unique patients
        const uniquePatients = new Set(payments.map(p => p.patientUserId)).size;

        return res.json({ monthly, byClinic, byMethod, totalPatients: uniquePatients });
    } catch (error) {
        logger.error({ err: error }, '[Payments] Revenue error');
        return res.status(500).json({ error: 'Failed to get revenue data' });
    }
});

// ============================================================================
// CREATE PAYMENT
// ============================================================================

/**
 * POST /api/payments
 * Physician creates a payment record for a consultation.
 * Body: { clinicId, patientUserId, amount, currency?, method?, description?, appointmentId?, visitId? }
 */
router.post('/', async (req, res) => {
    try {
        const userId = req.user.id;
        const { clinicId, patientUserId, clinicPatientId, amount, currency, method, description, appointmentId, visitId } = req.body;

        if (!clinicId || (!patientUserId && !clinicPatientId) || !amount) {
            return res.status(400).json({ error: 'clinicId, patientUserId (or clinicPatientId), and amount are required' });
        }

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.status(400).json({ error: 'Physician profile required' });

        // Resolve patient: either from userId or from clinic patient file
        let resolvedPatientUserId = patientUserId;
        let patientName = null;
        if (!resolvedPatientUserId && clinicPatientId) {
            const cp = await prisma.clinicPatient.findUnique({ where: { id: clinicPatientId } });
            if (!cp) return res.status(404).json({ error: 'Clinic patient not found' });
            resolvedPatientUserId = cp.linkedUserId || `cp_${clinicPatientId}`;
            patientName = cp.name;
        }

        const payment = await prisma.payment.create({
            data: {
                clinicId,
                physicianId: physician.id,
                patientUserId: resolvedPatientUserId,
                amount: parseFloat(amount),
                currency: currency || 'EGP',
                method: method || null,
                description: description || 'Consultation fee',
                appointmentId: appointmentId || null,
                visitId: visitId || null,
                status: 'PENDING'
            },
            include: {
                clinic: { select: { name: true } },
                physician: { select: { user: { select: { displayName: true } } } }
            }
        });

        return res.status(201).json({ ...payment, patientName });
    } catch (error) {
        logger.error({ err: error }, '[Payments] Create error');
        return res.status(500).json({ error: 'Failed to create payment' });
    }
});

// ============================================================================
// MARK AS PAID
// ============================================================================

/**
 * PUT /api/payments/:id/pay
 * Collect payment (supports partial). Creates invoice only when fully paid.
 * Body: { method?, stripePaymentId?, payAmount? }
 */
router.put('/:id/pay', async (req, res) => {
    try {
        const { id } = req.params;
        const { method, stripePaymentId, payAmount } = req.body;

        const payment = await prisma.payment.findUnique({ where: { id } });
        if (!payment) return res.status(404).json({ error: 'Payment not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId: req.user.id } });
        if (!physician || payment.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not authorized to modify this payment' });
        }

        const previouslyPaid = payment.amountPaid || 0;
        const remaining = payment.amount - previouslyPaid;
        const paying = payAmount != null ? Math.min(parseFloat(payAmount) || 0, remaining) : remaining;
        if (paying <= 0) return res.status(400).json({ error: 'Nothing to collect' });

        const newAmountPaid = previouslyPaid + paying;
        const isFullyPaid = newAmountPaid >= payment.amount;

        const updated = await prisma.payment.update({
            where: { id },
            data: {
                amountPaid: newAmountPaid,
                status: isFullyPaid ? 'COMPLETED' : 'PENDING',
                method: method || payment.method || 'CASH',
                paidAt: isFullyPaid ? new Date() : payment.paidAt,
                stripePaymentId: stripePaymentId || payment.stripePaymentId || null
            }
        });

        let invoice = null;
        if (isFullyPaid) {
            invoice = await prisma.$transaction(async (tx) => {
                const invoiceNumber = await generateInvoiceNumber(tx);
                return tx.invoice.create({
                    data: {
                        paymentId: id,
                        invoiceNumber,
                        lineItems: [{ description: payment.description || 'Consultation', quantity: 1, unitPrice: payment.amount, total: payment.amount }],
                        subtotal: payment.amount,
                        tax: 0,
                        total: payment.amount
                    }
                });
            }, { isolationLevel: 'Serializable' });

            try {
                const { createNotification } = require('../services/notificationService');
                await createNotification({
                    userId: payment.patientUserId,
                    type: 'PAYMENT_RECEIVED',
                    title: 'Payment Received',
                    message: `Payment of ${payment.currency} ${payment.amount} has been fully settled.`,
                    data: { paymentId: id, invoiceNumber: invoice.invoiceNumber },
                    sendEmail: true
                });
            } catch (e) { logger.error({ err: e }, '[Payments] Notification error'); }
        }

        return res.json({ ...updated, invoice, paying, remaining: payment.amount - newAmountPaid });
    } catch (error) {
        logger.error({ err: error }, '[Payments] Pay error');
        return res.status(500).json({ error: 'Failed to process payment' });
    }
});

// ============================================================================
// REFUND
// ============================================================================

/**
 * PUT /api/payments/:id/refund
 * Body: { reason? }
 */
router.put('/:id/refund', async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.user.id;
        const { reason } = req.body;

        const payment = await prisma.payment.findUnique({ where: { id } });
        if (!payment) return res.status(404).json({ error: 'Payment not found' });

        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician || payment.physicianId !== physician.id) {
            return res.status(403).json({ error: 'Not your payment' });
        }

        const updated = await prisma.payment.update({
            where: { id },
            data: {
                status: 'REFUNDED',
                refundedAt: new Date(),
                refundReason: reason || null
            }
        });

        // Notify patient about refund
        try {
            const { createNotification } = require('../services/notificationService');
            await createNotification({
                userId: payment.patientUserId,
                type: 'PAYMENT_REFUNDED',
                title: 'Payment Refunded',
                message: `Your payment of ${payment.currency} ${payment.amount} has been refunded.${reason ? ' Reason: ' + reason : ''}`,
                data: { paymentId: id },
                sendEmail: true
            });
        } catch (e) { logger.error({ err: e }, '[Payments] Refund notification error'); }

        return res.json({ ...updated, message: 'Payment refunded' });
    } catch (error) {
        logger.error({ err: error }, '[Payments] Refund error');
        return res.status(500).json({ error: 'Failed to refund' });
    }
});

// ============================================================================
// GET INVOICE
// ============================================================================

/**
 * GET /api/payments/:id/invoice
 * Returns invoice for a payment.
 */
router.get('/:id/invoice', async (req, res) => {
    try {
        const { id } = req.params;

        const invoice = await prisma.invoice.findUnique({
            where: { paymentId: id },
            include: {
                payment: {
                    include: {
                        clinic: { select: { name: true, address: true, phone: true } },
                        physician: { select: { specialty: true, licenseNumber: true, user: { select: { displayName: true } } } }
                    }
                }
            }
        });

        if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

        // Authorization: only physician or patient can view
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isOwner = (physician && invoice.payment.physicianId === physician.id) || invoice.payment.patientUserId === userId;
        if (!isOwner) return res.status(403).json({ error: 'Not authorized' });

        // Enrich with patient name
        const patient = await prisma.user.findUnique({
            where: { id: invoice.payment.patientUserId },
            select: { displayName: true, email: true, phone: true }
        });

        return res.json({ ...invoice, patient });
    } catch (error) {
        logger.error({ err: error }, '[Payments] Invoice error');
        return res.status(500).json({ error: 'Failed to get invoice' });
    }
});

// ============================================================================
// PAYMENT RECEIPT (I2)
// ============================================================================

/**
 * GET /api/payments/:id/receipt
 * Returns formatted receipt data for display/printing.
 */
router.get('/:id/receipt', async (req, res) => {
    try {
        const { id } = req.params;

        const payment = await prisma.payment.findUnique({
            where: { id },
            include: {
                clinic: { select: { name: true, address: true, phone: true } },
                physician: { select: { specialty: true, licenseNumber: true, user: { select: { displayName: true } } } },
                invoice: true
            }
        });

        if (!payment) return res.status(404).json({ error: 'Payment not found' });

        // Authorization: only physician or patient can view
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        const isOwner = (physician && payment.physicianId === physician.id) || payment.patientUserId === userId;
        if (!isOwner) return res.status(403).json({ error: 'Not authorized' });

        const patient = await prisma.user.findUnique({
            where: { id: payment.patientUserId },
            select: { displayName: true, phone: true, email: true }
        });

        return res.json({
            receiptNumber: payment.invoice?.invoiceNumber || `RCT-${id.substring(0, 8).toUpperCase()}`,
            date: payment.paidAt || payment.createdAt,
            amount: payment.amount,
            currency: payment.currency,
            method: payment.method,
            description: payment.description,
            status: payment.status,
            clinic: payment.clinic,
            physician: {
                name: payment.physician?.user?.displayName,
                specialty: payment.physician?.specialty,
                licenseNumber: payment.physician?.licenseNumber
            },
            patient: {
                name: patient?.displayName,
                phone: patient?.phone,
                email: patient?.email
            }
        });
    } catch (error) {
        logger.error({ err: error }, '[Payments] Receipt error');
        return res.status(500).json({ error: 'Failed to get receipt' });
    }
});

// ============================================================================
// REVENUE SUMMARY
// ============================================================================

/**
 * GET /api/payments/summary
 * Physician revenue summary: total earned, this month, pending, refunded.
 */
router.get('/summary', async (req, res) => {
    try {
        const userId = req.user.id;
        const physician = await prisma.physicianProfile.findUnique({ where: { userId } });
        if (!physician) return res.json({ total: 0, thisMonth: 0, pending: 0, refunded: 0 });

        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const [totalAgg, thisMonthAgg, pendingAgg, refundedAgg, methodGroups] = await Promise.all([
            prisma.payment.aggregate({
                where: { physicianId: physician.id, status: 'COMPLETED' },
                _sum: { amount: true },
                _count: { id: true },
            }),
            prisma.payment.aggregate({
                where: { physicianId: physician.id, status: 'COMPLETED', paidAt: { gte: startOfMonth } },
                _sum: { amount: true },
            }),
            prisma.payment.aggregate({
                where: { physicianId: physician.id, status: 'PENDING' },
                _sum: { amount: true },
            }),
            prisma.payment.aggregate({
                where: { physicianId: physician.id, status: 'REFUNDED' },
                _sum: { amount: true },
            }),
            prisma.payment.groupBy({
                by: ['method'],
                where: { physicianId: physician.id, status: 'COMPLETED' },
                _count: { id: true },
            }),
        ]);

        const total = totalAgg._sum.amount || 0;
        const totalTransactions = totalAgg._count.id || 0;
        const thisMonth = thisMonthAgg._sum.amount || 0;
        const pending = pendingAgg._sum.amount || 0;
        const refunded = refundedAgg._sum.amount || 0;
        const methodCounts = {};
        methodGroups.forEach(g => { methodCounts[g.method || 'CASH'] = g._count.id; });

        return res.json({
            total, thisMonth, pending, refunded, currency: 'EGP',
            totalTransactions,
            averageTransaction: totalTransactions ? Math.round(total / totalTransactions) : 0,
            topMethod: methodCounts
        });
    } catch (error) {
        logger.error({ err: error }, '[Payments] Summary error');
        return res.status(500).json({ error: 'Failed to get summary' });
    }
});

module.exports = router;
