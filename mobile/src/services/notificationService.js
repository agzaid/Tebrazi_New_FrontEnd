import api from './api';

/**
 * Notification & Reminder Service
 *
 * In-app notification center + follow-up reminders
 * for physicians and patients.
 *
 * Server routes: /api/notifications + /api/reminders
 */

// ============================================================================
// NOTIFICATIONS
// ============================================================================

/**
 * List notifications for the current user.
 * @param {Object} [params] - Query parameters
 * @param {number} [params.limit=20] - Number of notifications to fetch
 * @param {number} [params.offset=0] - Offset for pagination
 * @param {boolean} [params.unreadOnly=false] - Only return unread notifications
 * @returns {Promise<Object>} Paginated notification result
 */
const getNotifications = async (params = {}) => {
  const response = await api.get('/notifications', { params });
  return response.data;
};

/**
 * Get unread notification count for the current user.
 * @returns {Promise<Object>} { count }
 */
const getUnreadCount = async () => {
  const response = await api.get('/notifications/unread-count');
  return response.data;
};

/**
 * Mark a single notification as read.
 * @param {string} notificationId - Notification ID
 * @returns {Promise<Object>} { success: true }
 */
const markAsRead = async (notificationId) => {
  const response = await api.put(`/notifications/${notificationId}/read`);
  return response.data;
};

/**
 * Mark all notifications as read for the current user.
 * @returns {Promise<Object>} { success: true }
 */
const markAllAsRead = async () => {
  const response = await api.put('/notifications/read-all');
  return response.data;
};

// ============================================================================
// REMINDERS
// ============================================================================

/**
 * List reminders for the current user.
 * Physicians also see reminders they created for patients.
 * @param {Object} [params] - Query parameters
 * @param {string} [params.status] - Filter by status: 'ACTIVE', 'COMPLETED', 'SNOOZED', 'DISMISSED'
 * @param {string} [params.type] - Filter by type: 'FOLLOW_UP', 'MEDICATION', 'APPOINTMENT', 'CUSTOM'
 * @returns {Promise<Array>} Enriched reminder objects with overdue flags
 */
const getReminders = async (params = {}) => {
  const response = await api.get('/reminders', { params });
  return response.data;
};

/**
 * Get upcoming reminders for the next 7 days.
 * @returns {Promise<Array>} List of active upcoming reminders
 */
const getUpcomingReminders = async () => {
  const response = await api.get('/reminders/upcoming');
  return response.data;
};

/**
 * Create a new reminder.
 * @param {Object} data - Reminder data
 * @param {string} data.title - Reminder title (required)
 * @param {string} data.remindAt - ISO datetime for the reminder (required)
 * @param {string} [data.description] - Description text
 * @param {string} [data.type='CUSTOM'] - Type: 'FOLLOW_UP', 'MEDICATION', 'APPOINTMENT', 'CUSTOM'
 * @param {string} [data.recurrence] - Recurrence: 'DAILY', 'WEEKLY', 'MONTHLY'
 * @param {string} [data.patientUserId] - Create reminder for a specific patient
 * @param {string} [data.appointmentId] - Linked appointment ID
 * @param {string} [data.visitId] - Linked visit ID
 * @param {string} [data.prescriptionId] - Linked prescription ID
 * @param {string} [data.notes] - Additional notes
 * @returns {Promise<Object>} Created reminder
 */
const createReminder = async (data) => {
  const response = await api.post('/reminders', data);
  return response.data;
};

/**
 * Create a medication schedule — auto-generates dose reminders from frequency.
 * Parses frequency strings like "3 times a day", "every 8 hours", "twice daily", etc.
 * @param {Object} data - Schedule data
 * @param {string} data.drugName - Drug name (required)
 * @param {string} [data.dosage] - Dosage info
 * @param {string} data.frequency - Frequency string (required)
 * @param {string} data.firstDoseTime - First dose time as "HH:mm" or ISO datetime (required)
 * @param {string} [data.medicationId] - Linked medication ID
 * @returns {Promise<Object>} { reminders, schedule: { drugName, dosage, dosesPerDay, intervalHours, doseTimes, recurrence } }
 */
const createMedicationSchedule = async (data) => {
  const response = await api.post('/reminders/medication-schedule', data);
  return response.data;
};

/**
 * Mark a reminder as completed. Creates next instance if recurring.
 * @param {string} reminderId - Reminder ID
 * @returns {Promise<Object>} Updated reminder
 */
const completeReminder = async (reminderId) => {
  const response = await api.put(`/reminders/${reminderId}/complete`);
  return response.data;
};

/**
 * Snooze a reminder for a specified number of hours.
 * @param {string} reminderId - Reminder ID
 * @param {number} [hours=24] - Hours to snooze
 * @returns {Promise<Object>} Updated reminder with snoozedUntil
 */
const snoozeReminder = async (reminderId, hours = 24) => {
  const response = await api.put(`/reminders/${reminderId}/snooze`, { hours });
  return response.data;
};

/**
 * Dismiss a reminder.
 * @param {string} reminderId - Reminder ID
 * @returns {Promise<Object>} Updated reminder with DISMISSED status
 */
const dismissReminder = async (reminderId) => {
  const response = await api.put(`/reminders/${reminderId}/dismiss`);
  return response.data;
};

/**
 * Delete a reminder. Only the owner or creator can delete.
 * @param {string} reminderId - Reminder ID
 * @returns {Promise<Object>} { message: 'Deleted' }
 */
const deleteReminder = async (reminderId) => {
  const response = await api.delete(`/reminders/${reminderId}`);
  return response.data;
};

export default {
  // Notifications
  getNotifications,
  getUnreadCount,
  markAsRead,
  markAllAsRead,
  // Reminders
  getReminders,
  getUpcomingReminders,
  createReminder,
  createMedicationSchedule,
  completeReminder,
  snoozeReminder,
  dismissReminder,
  deleteReminder,
};
