/**
 * Reminder Scheduler
 * 
 * Background job that runs every 5 minutes to check for due reminders
 * and send notifications (in-app + email) to patients.
 * 
 * Covers: medication dose times, follow-up reminders, appointment reminders.
 */

const prisma = require('../lib/prisma');

const CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes
const NOTIFY_WINDOW_MS = 10 * 60 * 1000; // Notify for reminders due within 10 minutes

let isRunning = false;

async function checkDueReminders() {
    if (isRunning) return; // Prevent overlapping runs
    isRunning = true;

    try {
        const now = new Date();
        const windowEnd = new Date(now.getTime() + NOTIFY_WINDOW_MS);

        // Reactivate SNOOZED reminders whose snooze period has elapsed
        try {
            const reactivated = await prisma.reminder.updateMany({
                where: {
                    status: 'SNOOZED',
                    snoozedUntil: { lte: now }
                },
                data: {
                    status: 'ACTIVE',
                    snoozedUntil: null
                }
            });
            if (reactivated.count > 0) {
                console.log(`[ReminderScheduler] Reactivated ${reactivated.count} snoozed reminders`);
            }
        } catch (e) {
            console.error('[ReminderScheduler] Snooze reactivation error:', e.message);
        }

        // Find ACTIVE reminders that are due (remindAt <= now + 10 min)
        // and haven't been notified yet.
        // Medication reminders use a 1-hour dedup window (they fire multiple times/day).
        // All other reminder types use the original 12-hour window.
        const twelveHoursAgo = new Date(now.getTime() - 12 * 60 * 60 * 1000);
        const oneHourAgo = new Date(now.getTime() - 1 * 60 * 60 * 1000);

        const dueReminders = await prisma.reminder.findMany({
            where: {
                status: 'ACTIVE',
                remindAt: { lte: windowEnd },
                OR: [
                    // Never notified
                    { lastNotifiedAt: null },
                    // Medication reminders: 1-hour dedup window
                    {
                        type: 'MEDICATION',
                        lastNotifiedAt: { lt: oneHourAgo }
                    },
                    // All other types: 12-hour dedup window
                    {
                        type: { not: 'MEDICATION' },
                        lastNotifiedAt: { lt: twelveHoursAgo }
                    }
                ]
            },
            take: 50 // Process in batches
        });

        if (dueReminders.length === 0) {
            isRunning = false;
            return;
        }

        console.log(`[ReminderScheduler] Processing ${dueReminders.length} due reminders`);

        const { createNotification } = require('./notificationService');

        for (const reminder of dueReminders) {
            try {
                // Determine notification type and icon based on reminder type
                const typeLabels = {
                    MEDICATION: { emoji: '💊', notifType: 'MEDICATION_DUE' },
                    FOLLOW_UP: { emoji: '📋', notifType: 'FOLLOW_UP_DUE' },
                    APPOINTMENT: { emoji: '📅', notifType: 'APPOINTMENT_REMINDER' },
                    CUSTOM: { emoji: '🔔', notifType: 'REMINDER_DUE' }
                };

                const typeInfo = typeLabels[reminder.type] || typeLabels.CUSTOM;
                const isOverdue = new Date(reminder.remindAt) < now;
                const urgencyPrefix = isOverdue ? '⚠ Overdue: ' : '';

                await createNotification({
                    userId: reminder.userId,
                    type: typeInfo.notifType,
                    title: `${typeInfo.emoji} ${urgencyPrefix}${reminder.title}`,
                    message: reminder.description || `Reminder is ${isOverdue ? 'overdue' : 'due now'}`,
                    data: { reminderId: reminder.id, type: reminder.type },
                    sendEmail: reminder.type === 'MEDICATION' || isOverdue // Email for meds and overdue items
                });

                // Mark as notified to prevent re-sending
                await prisma.reminder.update({
                    where: { id: reminder.id },
                    data: { lastNotifiedAt: now }
                });

            } catch (e) {
                console.error(`[ReminderScheduler] Failed to notify for reminder ${reminder.id}:`, e.message);
            }
        }

        console.log(`[ReminderScheduler] ✅ Sent ${dueReminders.length} notifications`);
    } catch (error) {
        console.error('[ReminderScheduler] Error:', error.message);
    } finally {
        isRunning = false;
    }
}

/**
 * Start the reminder scheduler background loop.
 * Call once at server startup.
 */
function startReminderScheduler() {
    console.log(`⏰ Reminder scheduler started (every ${CHECK_INTERVAL_MS / 60000} min)`);

    // Run immediately on startup
    setTimeout(() => checkDueReminders(), 5000);

    // Then run every 5 minutes
    setInterval(() => checkDueReminders(), CHECK_INTERVAL_MS);
}

module.exports = { startReminderScheduler, checkDueReminders };
