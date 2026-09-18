/**
 * Push Notification Service (FCM-Ready)
 *
 * Phase 2 infrastructure for browser/mobile push notifications.
 * Currently stores device tokens and queues pushes.
 * When FIREBASE_SERVICE_ACCOUNT is configured, sends actual FCM pushes.
 *
 * Usage:
 *   const push = require('./pushService');
 *   await push.send(userId, { title, body, data });
 */

const prisma = require('../lib/prisma');

// FCM admin SDK — loaded lazily when credentials are available
let firebaseAdmin = null;
let messaging = null;

function initFirebase() {
    if (firebaseAdmin) return true;
    try {
        const serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT;
        if (!serviceAccount) return false;

        firebaseAdmin = require('firebase-admin');
        const creds = JSON.parse(serviceAccount);
        firebaseAdmin.initializeApp({
            credential: firebaseAdmin.credential.cert(creds),
        });
        messaging = firebaseAdmin.messaging();
        console.log('🔔 Firebase Cloud Messaging initialized');
        return true;
    } catch (e) {
        console.warn('[PushService] Firebase not configured:', e.message);
        return false;
    }
}

/**
 * Register a device token for push notifications.
 * Called from client when user grants notification permission.
 */
async function registerToken(userId, token, platform = 'web') {
    if (!token || !userId) return null;

    // Upsert — same token should not be duplicated
    const existing = await prisma.deviceToken.findFirst({
        where: { token }
    });

    if (existing) {
        // Update ownership if different user
        if (existing.userId !== userId) {
            return prisma.deviceToken.update({
                where: { id: existing.id },
                data: { userId, platform, updatedAt: new Date() }
            });
        }
        return existing;
    }

    return prisma.deviceToken.create({
        data: { userId, token, platform }
    });
}

/**
 * Remove a device token (on logout or permission revoke).
 */
async function removeToken(token) {
    if (!token) return;
    await prisma.deviceToken.deleteMany({ where: { token } });
}

/**
 * Send push notification to a user.
 * Falls back to in-app notification if FCM is not configured.
 */
async function send(userId, { title, body, data = {}, imageUrl = null }) {
    // Get all device tokens for this user
    const tokens = await prisma.deviceToken.findMany({
        where: { userId },
        select: { token: true, platform: true }
    });

    if (tokens.length === 0) {
        // No push tokens — notification was already created in-app
        return { sent: 0, method: 'in-app-only' };
    }

    const hasFCM = initFirebase();
    if (!hasFCM || !messaging) {
        return { sent: 0, method: 'fcm-not-configured', tokenCount: tokens.length };
    }

    // Build FCM message
    const fcmTokens = tokens.map(t => t.token);
    const message = {
        notification: { title, body },
        data: Object.fromEntries(
            Object.entries(data).map(([k, v]) => [k, String(v)])
        ),
        tokens: fcmTokens,
    };

    if (imageUrl) {
        message.notification.imageUrl = imageUrl;
    }

    try {
        const response = await messaging.sendEachForMulticast(message);

        // Clean up invalid tokens
        if (response.failureCount > 0) {
            const invalidTokens = [];
            response.responses.forEach((resp, idx) => {
                if (!resp.success && resp.error?.code === 'messaging/registration-token-not-registered') {
                    invalidTokens.push(fcmTokens[idx]);
                }
            });
            if (invalidTokens.length > 0) {
                await prisma.deviceToken.deleteMany({
                    where: { token: { in: invalidTokens } }
                });
            }
        }

        return {
            sent: response.successCount,
            failed: response.failureCount,
            method: 'fcm'
        };
    } catch (error) {
        console.error('[PushService] FCM send error:', error.message);
        return { sent: 0, method: 'fcm-error', error: error.message };
    }
}

/**
 * Send push to multiple users at once.
 */
async function sendBulk(userIds, notification) {
    const results = await Promise.allSettled(
        userIds.map(uid => send(uid, notification))
    );
    return {
        total: userIds.length,
        succeeded: results.filter(r => r.status === 'fulfilled' && r.value?.sent > 0).length,
    };
}

module.exports = {
    registerToken,
    removeToken,
    send,
    sendBulk,
};
