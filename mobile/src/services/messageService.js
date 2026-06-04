import api from './api';

/**
 * Message Service
 *
 * Multi-channel messaging: In-App, SMS, WhatsApp via Twilio.
 * Supports both app users and clinic-only patients.
 *
 * Server routes: /api/messages
 */

/**
 * List all conversations for the current user.
 * Returns conversation list with other user info, last message, unread counts.
 * @returns {Promise<Array>} conversations
 */
const getConversations = async () => {
  const response = await api.get('/messages/conversations');
  return response.data;
};

/**
 * Check available messaging channels (in-app, SMS, WhatsApp).
 * Returns channel availability and Twilio configuration status.
 * @returns {Promise<Object>} { inApp, sms, whatsapp, twilioConfigured, clinicSmsNumber, clinicWhatsAppNumber }
 */
const getChannels = async () => {
  const response = await api.get('/messages/channels');
  return response.data;
};

/**
 * Get total unread message count for the current user.
 * Lightweight endpoint for dashboard badge.
 * @returns {Promise<Object>} { count }
 */
const getUnreadCount = async () => {
  const response = await api.get('/messages/unread-count');
  return response.data;
};

/**
 * Get messages with a specific user.
 * Supports pagination via limit/offset.
 * @param {string} otherUserId - The ID of the other user in the conversation
 * @param {Object} [params] - Query parameters
 * @param {number} [params.limit=50] - Number of messages to fetch
 * @param {number} [params.offset=0] - Offset for pagination
 * @returns {Promise<Object>} { messages, totalCount, hasMore }
 */
const getMessages = async (otherUserId, params = {}) => {
  const response = await api.get(`/messages/${otherUserId}`, { params });
  return response.data;
};

/**
 * Send a message (in-app, SMS, or WhatsApp).
 * @param {Object} data - Message data
 * @param {string} [data.receiverUserId] - Receiver's user ID (app user)
 * @param {string} [data.clinicPatientId] - Clinic patient ID (off-platform patient)
 * @param {string} data.content - Message content text
 * @param {string} [data.channel='IN_APP'] - Channel: 'IN_APP', 'SMS', or 'WHATSAPP'
 * @returns {Promise<Object>} Created message with optional externalResult
 */
const sendMessage = async (data) => {
  const response = await api.post('/messages', data);
  return response.data;
};

/**
 * Mark all messages in a conversation as read.
 * @param {string} otherUserId - The other user's ID in the conversation
 * @returns {Promise<Object>} { success: true }
 */
const markConversationAsRead = async (otherUserId) => {
  const response = await api.put(`/messages/${otherUserId}/read`);
  return response.data;
};

/**
 * Soft-delete a message (sender only, within 10 minutes of sending).
 * @param {string} messageId - The message ID to delete
 * @returns {Promise<Object>} { success: true }
 */
const deleteMessage = async (messageId) => {
  const response = await api.delete(`/messages/${messageId}`);
  return response.data;
};

export default {
  getConversations,
  getChannels,
  getUnreadCount,
  getMessages,
  sendMessage,
  markConversationAsRead,
  deleteMessage,
};
