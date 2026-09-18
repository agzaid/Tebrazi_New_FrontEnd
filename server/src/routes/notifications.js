/**
 * Notification Routes
 * In-app notification center for physicians and patients.
 */

const express = require('express');
const router = express.Router();
const { authCheck } = require('../middleware/auth');
const { listNotifications, markAsRead, markAllAsRead, getUnreadCount } = require('../services/notificationService');
const logger = require('../lib/logger');

router.use(authCheck);

// GET /api/notifications — list notifications
router.get('/', async (req, res) => {
  try {
    const { limit, offset, unreadOnly } = req.query;
    const result = await listNotifications(req.user.id, {
      limit: parseInt(limit) || 20,
      offset: parseInt(offset) || 0,
      unreadOnly: unreadOnly === 'true'
    });
    return res.json(result);
  } catch (error) {
    logger.error({ err: error }, '[Notifications] List error');
    return res.status(500).json({ error: 'Failed to list notifications' });
  }
});

// GET /api/notifications/unread-count
router.get('/unread-count', async (req, res) => {
  try {
    const count = await getUnreadCount(req.user.id);
    return res.json({ count });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to get unread count' });
  }
});

// PUT /api/notifications/:id/read
router.put('/:id/read', async (req, res) => {
  try {
    await markAsRead(req.params.id, req.user.id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to mark as read' });
  }
});

// PUT /api/notifications/read-all
router.put('/read-all', async (req, res) => {
  try {
    await markAllAsRead(req.user.id);
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to mark all as read' });
  }
});

// ============================================================================
// PUSH NOTIFICATION TOKENS (FCM)
// ============================================================================

/**
 * POST /api/notifications/push-token
 * Register a device token for push notifications.
 * Body: { token: string, platform?: 'web' | 'ios' | 'android' }
 */
router.post('/push-token', async (req, res) => {
  try {
    const { token, platform } = req.body;
    if (!token) return res.status(400).json({ error: 'Token is required' });

    const pushService = require('../services/pushService');
    const result = await pushService.registerToken(req.user.id, token, platform || 'web');
    return res.json({ registered: true, id: result?.id });
  } catch (error) {
    logger.error({ err: error }, '[Push] Register token error');
    return res.status(500).json({ error: 'Failed to register push token' });
  }
});

/**
 * DELETE /api/notifications/push-token
 * Remove a device token (on logout or permission revoke).
 * Body: { token: string }
 */
router.delete('/push-token', async (req, res) => {
  try {
    const { token } = req.body;
    if (!token) return res.status(400).json({ error: 'Token is required' });

    const pushService = require('../services/pushService');
    await pushService.removeToken(token);
    return res.json({ removed: true });
  } catch (error) {
    logger.error({ err: error }, '[Push] Remove token error');
    return res.status(500).json({ error: 'Failed to remove push token' });
  }
});

module.exports = router;
