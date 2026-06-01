/**
 * Push Notification Service
 * Scaffold for Firebase Cloud Messaging (FCM).
 * Full implementation in Phase 9. Currently logs to console.
 */

/**
 * Send push notification to a user.
 * (Stub — will be implemented with FCM in Phase 9)
 */
async function sendPushNotification(userId, { title, body, data }) {
  // TODO: Phase 9 — implement FCM integration
  // 1. Look up user's FCM device token(s) from DB
  // 2. Send via firebase-admin SDK
  console.log(`[Push] 📱 Would send push to user ${userId}: "${title}" — ${body}`);
  return { success: true, transport: 'console' };
}

module.exports = { sendPushNotification };
