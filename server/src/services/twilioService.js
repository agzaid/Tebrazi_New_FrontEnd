/**
 * Twilio Messaging Service
 * Handles SMS and WhatsApp messaging via Twilio API.
 * Per-clinic phone numbers for branded messaging.
 * 
 * SETUP REQUIRED:
 * 1. Create a Twilio account at https://twilio.com
 * 2. Get Account SID and Auth Token from console
 * 3. Buy a phone number (for SMS) or set up WhatsApp Sandbox
 * 4. Set env vars: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN
 * 5. Add twilioPhoneNumber / twilioWhatsAppNumber to each Clinic
 */

let twilioClient = null;

function getClient() {
    if (twilioClient) return twilioClient;

    const sid = process.env.TWILIO_ACCOUNT_SID;
    const token = process.env.TWILIO_AUTH_TOKEN;

    if (!sid || !token) {
        console.warn('[Twilio] Not configured — set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN');
        return null;
    }

    try {
        const twilio = require('twilio');
        twilioClient = twilio(sid, token);
        console.log('[Twilio] Client initialized ✓');
        return twilioClient;
    } catch (err) {
        console.warn('[Twilio] SDK not installed — run: npm install twilio');
        return null;
    }
}

/**
 * Send an SMS message.
 * @param {string} to - Recipient phone number (E.164 format: +1234567890)
 * @param {string} body - Message content
 * @param {string} from - Clinic's Twilio phone number
 * @returns {{ success: boolean, sid?: string, error?: string }}
 */
async function sendSMS(to, body, from) {
    const client = getClient();
    if (!client) {
        console.warn(`[Twilio] SMS not sent (not configured) → ${to}: ${body.substring(0, 50)}`);
        return { success: false, error: 'Twilio not configured', simulated: true, sid: `SIM_SMS_${Date.now()}` };
    }

    try {
        const message = await client.messages.create({
            body,
            from,
            to,
            statusCallback: process.env.TWILIO_WEBHOOK_URL
                ? `${process.env.TWILIO_WEBHOOK_URL}/status`
                : undefined,
        });

        console.log(`[Twilio] SMS sent → ${to} (SID: ${message.sid})`);
        return { success: true, sid: message.sid, status: message.status };
    } catch (err) {
        console.error(`[Twilio] SMS failed → ${to}:`, err.message);
        return { success: false, error: err.message };
    }
}

/**
 * Send a WhatsApp message.
 * @param {string} to - Recipient phone number (E.164 format)
 * @param {string} body - Message content
 * @param {string} from - Clinic's WhatsApp number
 * @returns {{ success: boolean, sid?: string, error?: string }}
 */
async function sendWhatsApp(to, body, from) {
    const client = getClient();
    if (!client) {
        console.warn(`[Twilio] WhatsApp not sent (not configured) → ${to}: ${body.substring(0, 50)}`);
        return { success: false, error: 'Twilio not configured', simulated: true, sid: `SIM_WA_${Date.now()}` };
    }

    try {
        const message = await client.messages.create({
            body,
            from: `whatsapp:${from}`,
            to: `whatsapp:${to}`,
            statusCallback: process.env.TWILIO_WEBHOOK_URL
                ? `${process.env.TWILIO_WEBHOOK_URL}/status`
                : undefined,
        });

        console.log(`[Twilio] WhatsApp sent → ${to} (SID: ${message.sid})`);
        return { success: true, sid: message.sid, status: message.status };
    } catch (err) {
        console.error(`[Twilio] WhatsApp failed → ${to}:`, err.message);
        return { success: false, error: err.message };
    }
}

/**
 * Send a message via the appropriate channel.
 * @param {'sms'|'whatsapp'} channel
 * @param {string} to - Recipient phone number
 * @param {string} body - Message content
 * @param {{ smsNumber?: string, whatsAppNumber?: string }} clinicNumbers
 */
async function sendMessage(channel, to, body, clinicNumbers = {}) {
    if (channel === 'whatsapp') {
        const from = clinicNumbers.whatsAppNumber || process.env.TWILIO_WHATSAPP_NUMBER;
        if (!from) return { success: false, error: 'No WhatsApp number configured for this clinic' };
        return sendWhatsApp(to, body, from);
    } else {
        const from = clinicNumbers.smsNumber || process.env.TWILIO_PHONE_NUMBER;
        if (!from) return { success: false, error: 'No SMS number configured for this clinic' };
        return sendSMS(to, body, from);
    }
}

/**
 * Check if Twilio is configured and ready.
 */
function isConfigured() {
    return !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN);
}

module.exports = {
    sendSMS,
    sendWhatsApp,
    sendMessage,
    isConfigured,
    getClient,
};
