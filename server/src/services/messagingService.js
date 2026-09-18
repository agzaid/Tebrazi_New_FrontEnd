/**
 * Messaging Service — Unified patient communication
 *
 * Sends messages to patients via the best available channel:
 *   1. WhatsApp (if WHATSAPP_PROVIDER is configured — Pro feature)
 *   2. SMS (if SMS_PROVIDER is configured)
 *   3. In-app notification (always available)
 *
 * This service is the single entry point for all patient-facing messages:
 *   - Intake form requests
 *   - Appointment reminders
 *   - Queue notifications
 *   - Prescription ready alerts
 *   - General communication
 */

const logger = require('../lib/logger');
const { sendSMS, IS_MOCK: SMS_IS_MOCK } = require('./smsService');
const { createNotification } = require('./notificationService');

const WHATSAPP_PROVIDER = process.env.WHATSAPP_PROVIDER || ''; // 'meta' | 'twilio' | ''
const APP_URL = process.env.APP_URL || 'http://localhost:5173';

/**
 * Send a message to a patient through the best available channel.
 *
 * @param {Object} options
 * @param {string} options.phone - Patient's phone number
 * @param {string} [options.userId] - Patient's user ID (for in-app notification)
 * @param {string} options.message - Message body
 * @param {string} [options.templateName] - WhatsApp template name (for template messages)
 * @param {Object} [options.templateParams] - WhatsApp template parameters
 * @param {Object} [options.notification] - In-app notification data { type, title, message, data }
 * @returns {Promise<{ channel: string, success: boolean, messageId?: string }>}
 */
async function sendPatientMessage({ phone, userId, message, templateName, templateParams, notification }) {
    const results = [];

    // 1. Try WhatsApp first (Pro feature)
    if (WHATSAPP_PROVIDER) {
        try {
            const waResult = await sendWhatsApp(phone, message, templateName, templateParams);
            results.push({ channel: 'whatsapp', ...waResult });
        } catch (e) {
            logger.warn({ err: e, phone }, '[Messaging] WhatsApp failed, falling back to SMS');
        }
    }

    // 2. Fallback to SMS if WhatsApp not available or failed
    if (results.length === 0 && phone) {
        try {
            const smsResult = await sendSMS(phone, message);
            results.push({ channel: 'sms', ...smsResult });
        } catch (e) {
            logger.warn({ err: e, phone }, '[Messaging] SMS failed');
        }
    }

    // 3. Always send in-app notification if userId provided
    if (userId && notification) {
        try {
            await createNotification({
                userId,
                type: notification.type || 'GENERAL',
                title: notification.title || 'Tebrazi',
                message: notification.message || message,
                data: notification.data || null,
            });
            results.push({ channel: 'in_app', success: true });
        } catch (e) {
            logger.warn({ err: e, userId }, '[Messaging] In-app notification failed');
        }
    }

    const success = results.some(r => r.success);
    const primaryChannel = results[0]?.channel || 'none';

    if (!success) {
        logger.error({ phone, userId }, '[Messaging] All channels failed');
    }

    return { channel: primaryChannel, success, results };
}

/**
 * Send a WhatsApp message.
 * Currently a placeholder — implement when WhatsApp Business API is configured.
 *
 * Supported providers:
 *   - "meta"   → Meta Cloud API (requires WHATSAPP_TOKEN, WHATSAPP_PHONE_ID)
 *   - "twilio" → Twilio WhatsApp (requires SMS_ACCOUNT_SID, SMS_AUTH_TOKEN)
 */
async function sendWhatsApp(phone, message, templateName, templateParams) {
    switch (WHATSAPP_PROVIDER.toLowerCase()) {
        case 'meta': {
            const token = process.env.WHATSAPP_TOKEN;
            const phoneNumberId = process.env.WHATSAPP_PHONE_ID;
            if (!token || !phoneNumberId) {
                throw new Error('Meta WhatsApp credentials missing: WHATSAPP_TOKEN, WHATSAPP_PHONE_ID');
            }

            // Template message (for first contact — required by WhatsApp policy)
            if (templateName) {
                const response = await fetch(
                    `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
                    {
                        method: 'POST',
                        headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            messaging_product: 'whatsapp',
                            to: phone.replace(/[^0-9]/g, ''),
                            type: 'template',
                            template: {
                                name: templateName,
                                language: { code: 'en' },
                                components: templateParams ? [{ type: 'body', parameters: templateParams }] : [],
                            },
                        }),
                    }
                );
                const data = await response.json();
                if (!response.ok) throw new Error(data.error?.message || 'WhatsApp API error');
                return { success: true, messageId: data.messages?.[0]?.id };
            }

            // Free-form text message (only within 24h conversation window)
            const response = await fetch(
                `https://graph.facebook.com/v18.0/${phoneNumberId}/messages`,
                {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        messaging_product: 'whatsapp',
                        to: phone.replace(/[^0-9]/g, ''),
                        type: 'text',
                        text: { body: message },
                    }),
                }
            );
            const data = await response.json();
            if (!response.ok) throw new Error(data.error?.message || 'WhatsApp API error');
            return { success: true, messageId: data.messages?.[0]?.id };
        }

        case 'twilio': {
            const accountSid = process.env.SMS_ACCOUNT_SID;
            const authToken = process.env.SMS_AUTH_TOKEN;
            const from = process.env.WHATSAPP_FROM_NUMBER || 'whatsapp:+14155238886'; // Twilio sandbox default
            if (!accountSid || !authToken) {
                throw new Error('Twilio credentials missing for WhatsApp');
            }
            const twilio = require('twilio')(accountSid, authToken);
            const result = await twilio.messages.create({
                body: message,
                from: from.startsWith('whatsapp:') ? from : `whatsapp:${from}`,
                to: `whatsapp:${phone}`,
            });
            return { success: true, messageId: result.sid };
        }

        default:
            throw new Error(`Unknown WhatsApp provider: ${WHATSAPP_PROVIDER}`);
    }
}

/**
 * Build the intake form URL for a given token.
 */
function buildIntakeFormUrl(token) {
    return `${APP_URL}/intake/${token}`;
}

module.exports = {
    sendPatientMessage,
    sendWhatsApp,
    buildIntakeFormUrl,
    WHATSAPP_PROVIDER,
    APP_URL,
};
