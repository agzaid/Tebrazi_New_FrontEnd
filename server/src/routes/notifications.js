/**
 * Notification Routes
 * In-app notification center for physicians and patients.
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { listNotifications, markAsRead, markAllAsRead, getUnreadCount } = require('../services/notificationService');

// Auth middleware
const authCheck = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token provided' });
    req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
    next();
  } catch { return res.status(401).json({ error: 'Invalid token' }); }
};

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
    console.error('[Notifications] List error:', error);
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

module.exports = router;
