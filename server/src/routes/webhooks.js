/**
 * Twilio Webhook Routes
 * Handles inbound SMS/WhatsApp replies and delivery status updates.
 * 
 * These routes are PUBLIC (no auth) — they receive POST requests from Twilio.
 * Security: Twilio request signature validation.
 * 
 * Mount at: /api/webhooks/twilio
 */

const express = require('express');
const router = express.Router();
const prisma = require('../lib/prisma');
const logger = require('../lib/logger');

// Parse URL-encoded body from Twilio
router.use(express.urlencoded({ extended: false }));

/**
 * Validate Twilio request signature (production security).
 * In development, skip validation.
 */
function validateTwilioRequest(req, res, next) {
    if (process.env.SKIP_TWILIO_VALIDATION === 'true') return next();

    try {
        const twilio = require('twilio');
        const authToken = process.env.TWILIO_AUTH_TOKEN;
        if (!authToken) {
            logger.warn('[Webhook] TWILIO_AUTH_TOKEN not configured');
            return res.status(500).json({ error: 'Webhook not configured' });
        }
        const url = `${process.env.TWILIO_WEBHOOK_URL}${req.originalUrl.replace('/api/webhooks/twilio', '')}`;
        const signature = req.headers['x-twilio-signature'];

        if (twilio.validateRequest(authToken, signature, url, req.body)) {
            return next();
        }
        logger.warn('[Webhook] Invalid Twilio signature');
        return res.status(403).send('Forbidden');
    } catch (err) {
        logger.error({ err: err }, '[Webhook] Signature validation error');
        return res.status(500).json({ error: 'Webhook validation failed' });
    }
}

router.use(validateTwilioRequest);

// ============================================================================
// INBOUND MESSAGE (Patient replies via SMS/WhatsApp)
// ============================================================================

/**
 * POST /api/webhooks/twilio/inbound
 * Receives SMS or WhatsApp messages from patients.
 * 
 * Twilio sends:
 * - From: "+1234567890" (SMS) or "whatsapp:+1234567890" (WhatsApp)
 * - Body: message content
 * - To: clinic's Twilio number
 * - MessageSid: Twilio message ID
 */
router.post('/inbound', async (req, res) => {
    try {
        const { From, Body, MessageSid, To } = req.body;

        if (!From || !Body) {
            logger.warn('[Webhook] Missing From or Body');
            return res.type('text/xml').send('<Response></Response>');
        }

        // Determine channel from "From" format
        const isWhatsApp = From.startsWith('whatsapp:');
        const channel = isWhatsApp ? 'WHATSAPP' : 'SMS';
        const cleanPhone = isWhatsApp ? From.replace('whatsapp:', '') : From;
        const cleanTo = To ? (To.startsWith('whatsapp:') ? To.replace('whatsapp:', '') : To) : null;

        logger.info({ channel, phone: cleanPhone }, '[Webhook] Inbound message received');

        // Step 1: Find the ClinicPatient by phone number
        const clinicPatient = await prisma.clinicPatient.findFirst({
            where: { phone: cleanPhone, isActive: true }
        });

        // Step 2: Find the User by phone number (for app users)
        let appUser = null;
        if (!clinicPatient) {
            appUser = await prisma.user.findFirst({
                where: { phone: cleanPhone, active: true }
            });
        }

        if (!clinicPatient && !appUser) {
            logger.warn({ phone: cleanPhone }, '[Webhook] Unknown phone number');
            // Return empty TwiML — don't auto-reply to unknown numbers
            return res.type('text/xml').send('<Response></Response>');
        }

        // Step 3: Find the physician this patient belongs to
        let physicianUserId = null;
        let clinicPatientId = null;
        let senderUserId = null;

        if (clinicPatient) {
            physicianUserId = clinicPatient.physicianUserId;
            clinicPatientId = clinicPatient.id;
        } else if (appUser) {
            // Find the doctor connected to this patient
            const connection = await prisma.doctorPatientConnection.findFirst({
                where: { patientUserId: appUser.id, status: 'ACCEPTED' },
                orderBy: { connectedAt: 'desc' }
            });
            if (connection) {
                physicianUserId = connection.physicianUserId;
                senderUserId = appUser.id;
            }
        }

        if (!physicianUserId) {
            logger.warn({ phone: cleanPhone }, '[Webhook] No physician found for phone');
            return res.type('text/xml').send('<Response></Response>');
        }

        // Step 4: Generate conversation key
        const convKey = clinicPatientId
            ? `clinic:${physicianUserId}:${clinicPatientId}`
            : [physicianUserId, senderUserId].sort().join(':');

        // Step 5: Store the inbound message
        await prisma.message.create({
            data: {
                conversationKey: convKey,
                senderUserId: senderUserId || null,
                receiverUserId: physicianUserId,
                clinicPatientId: clinicPatientId || null,
                content: Body,
                channel,
                externalId: MessageSid || null,
                externalPhone: cleanPhone,
                deliveryStatus: 'delivered',
            }
        });

        // Step 6: Create notification for the physician
        const { createNotification } = require('../services/notificationService');
        const patientName = clinicPatient?.name || appUser?.displayName || cleanPhone;
        await createNotification({
            userId: physicianUserId,
            type: 'MESSAGE_RECEIVED',
            title: `New ${channel === 'WHATSAPP' ? 'WhatsApp' : 'SMS'} reply`,
            message: `${patientName}: ${Body.substring(0, 80)}`,
            data: {
                senderPhone: cleanPhone,
                clinicPatientId: clinicPatientId,
                channel
            }
        });

        logger.info({ channel, patientName, physicianUserId }, '[Webhook] Stored inbound message');

        // Return empty TwiML (no auto-reply)
        return res.type('text/xml').send('<Response></Response>');
    } catch (error) {
        logger.error({ err: error }, '[Webhook] Inbound message error');
        return res.type('text/xml').send('<Response></Response>');
    }
});

// ============================================================================
// DELIVERY STATUS CALLBACK
// ============================================================================

/**
 * POST /api/webhooks/twilio/status
 * Updates delivery status of outbound messages.
 * 
 * Twilio sends:
 * - MessageSid: the message ID
 * - MessageStatus: "queued", "sent", "delivered", "read", "failed", "undelivered"
 * - ErrorCode: if failed
 */
router.post('/status', async (req, res) => {
    try {
        const { MessageSid, MessageStatus, ErrorCode } = req.body;

        if (!MessageSid || !MessageStatus) {
            return res.sendStatus(200);
        }

        logger.info({ messageSid: MessageSid, status: MessageStatus }, '[Webhook] Status update');

        // Update the message delivery status
        const updated = await prisma.message.updateMany({
            where: { externalId: MessageSid },
            data: {
                deliveryStatus: MessageStatus,
                // Mark as read if WhatsApp shows "read"
                ...(MessageStatus === 'read' ? { isRead: true, readAt: new Date() } : {}),
            }
        });

        if (updated.count === 0) {
            logger.warn({ messageSid: MessageSid }, '[Webhook] No message found for SID');
        }

        return res.sendStatus(200);
    } catch (error) {
        logger.error({ err: error }, '[Webhook] Status update error');
        return res.sendStatus(200);
    }
});

module.exports = router;
