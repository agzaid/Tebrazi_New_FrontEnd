/**
 * Notification Service
 * Centralized notification lifecycle: create → list → mark-read.
 * Dispatches to email and push services when configured.
 */

const prisma = require('../lib/prisma');

// Valid notification types
const NOTIFICATION_TYPES = [
  'CONNECTION_REQUEST',
  'CONNECTION_ACCEPTED',
  'LAB_RESULT_UPLOADED',
  'DRUG_INTERACTION_ALERT',
  'FAMILY_HEALTH_ALERT',
  'APPOINTMENT_BOOKED',
  'APPOINTMENT_CONFIRMED',
  'APPOINTMENT_CANCELLED',
  'APPOINTMENT_REMINDER',
  'VISIT_COMPLETED',
  'PRESCRIPTION_SENT',
  'FOLLOW_UP_REMINDER',
  'MESSAGE_RECEIVED',
  'NEWSFEED_MENTION',
  // Assistant role notifications
  'PATIENT_ARRIVED',
  'INTAKE_NOTE_READY',
  'STAFF_INVITED',
  'STAFF_JOINED',
  'SYSTEM'
];

/**
 * Create a notification and optionally dispatch to email/push.
 */
async function createNotification({ userId, type, title, message, data = null, sendEmail = false, sendPush = false }) {
  const notification = await prisma.notification.create({
    data: { userId, type, title, message, data }
  });

  // Email dispatch (Phase 9 will wire triggers)
  if (sendEmail) {
    try {
      const { sendEmail: emailSend } = require('./emailService');
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, displayName: true } });
      if (user?.email) {
        await emailSend({
          to: user.email,
          subject: title,
          html: `<h2>${title}</h2><p>${message}</p>`,
          text: `${title}\n\n${message}`
        });
      }
    } catch (err) {
      console.error('[Notification] Email dispatch failed:', err.message);
    }
  }

  // Push dispatch — always attempt when push tokens exist
  // Non-blocking: don't fail the notification if push fails
  try {
    const pushService = require('./pushService');
    await pushService.send(userId, { title, body: message, data: data || {} });
  } catch (err) {
    // Silent — push is best-effort
    if (err.message && !err.message.includes('findMany')) {
      console.error('[Notification] Push dispatch failed:', err.message);
    }
  }

  return notification;
}

/**
 * List notifications for a user.
 */
async function listNotifications(userId, { limit = 20, offset = 0, unreadOnly = false } = {}) {
  const where = { userId };
  if (unreadOnly) where.isRead = false;

  const [notifications, total] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit,
      skip: offset
    }),
    prisma.notification.count({ where })
  ]);

  return { notifications, total };
}

/**
 * Mark a single notification as read.
 */
async function markAsRead(notificationId, userId) {
  return prisma.notification.updateMany({
    where: { id: notificationId, userId },
    data: { isRead: true, readAt: new Date() }
  });
}

/**
 * Mark all notifications as read for a user.
 */
async function markAllAsRead(userId) {
  return prisma.notification.updateMany({
    where: { userId, isRead: false },
    data: { isRead: true, readAt: new Date() }
  });
}

/**
 * Get unread notification count.
 */
async function getUnreadCount(userId) {
  return prisma.notification.count({
    where: { userId, isRead: false }
  });
}

module.exports = {
  NOTIFICATION_TYPES,
  createNotification,
  listNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCount
};
