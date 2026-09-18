/**
 * SMS Service — Pluggable SMS provider
 *
 * In MOCK mode (default): logs OTP to console, returns code in response.
 * To use a real provider, set SMS_PROVIDER env var and implement the send().
 *
 * Supported providers (add as needed):
 *   - "twilio"   → requires SMS_ACCOUNT_SID, SMS_AUTH_TOKEN, SMS_FROM_NUMBER
 *   - "infobip"  → requires SMS_API_KEY, SMS_BASE_URL, SMS_FROM_NUMBER
 *   - ""         → mock mode (console log)
 */

const logger = require('../lib/logger');

const PROVIDER = process.env.SMS_PROVIDER || '';
const IS_MOCK = !PROVIDER;

/**
 * Send a raw SMS message.
 * @param {string} phone - Recipient phone number (E.164 format preferred)
 * @param {string} message - SMS body text
 * @returns {Promise<{ success: boolean, messageId?: string }>}
 */
async function sendSMS(phone, message) {
    if (IS_MOCK) {
        logger.info({ phone, message }, '[SMS] MOCK — message not actually sent');
        console.log(`\n📱 ═══════════════════════════════════════`);
        console.log(`   SMS to: ${phone}`);
        console.log(`   Message: ${message}`);
        console.log(`═══════════════════════════════════════════\n`);
        return { success: true, messageId: `mock_${Date.now()}`, mock: true };
    }

    // ── Real provider implementations ──────────────────────────────────
    switch (PROVIDER.toLowerCase()) {
        case 'twilio': {
            const accountSid = process.env.SMS_ACCOUNT_SID;
            const authToken = process.env.SMS_AUTH_TOKEN;
            const from = process.env.SMS_FROM_NUMBER;
            if (!accountSid || !authToken || !from) {
                throw new Error('Twilio credentials missing: SMS_ACCOUNT_SID, SMS_AUTH_TOKEN, SMS_FROM_NUMBER');
            }
            // Lazy-load twilio
            const twilio = require('twilio')(accountSid, authToken);
            const result = await twilio.messages.create({ body: message, from, to: phone });
            return { success: true, messageId: result.sid };
        }

        default:
            throw new Error(`Unknown SMS provider: ${PROVIDER}`);
    }
}

/**
 * Generate a 6-digit OTP code.
 * @returns {string} 6-digit numeric code
 */
function generateOTP() {
    return Math.floor(100000 + Math.random() * 900000).toString();
}

/**
 * Send an OTP code via SMS.
 * @param {string} phone - Recipient phone
 * @param {string} code - The OTP code
 * @returns {Promise<{ success: boolean, mock?: boolean, code?: string }>}
 */
async function sendOTP(phone, code) {
    const message = `Your Tebrazi verification code is: ${code}\nValid for 5 minutes. Do not share this code.`;
    const result = await sendSMS(phone, message);

    // In mock mode, include the code in the result for dev convenience
    if (IS_MOCK) {
        result.code = code;
    }

    return result;
}

module.exports = { sendSMS, sendOTP, generateOTP, IS_MOCK };
