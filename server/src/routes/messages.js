/**
 * Messaging Routes
 * Multi-channel: In-App + SMS + WhatsApp via Twilio.
 * Supports both app users and clinic-only patients.
 */

const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const twilioService = require('../services/twilioService');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

// File upload config for message attachments
const msgStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../../uploads/messages', req.user.id);
    fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${Date.now()}-${Math.random().toString(36).substring(2, 8)}${ext}`);
  }
});

const msgUpload = multer({
  storage: msgStorage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = /pdf|jpeg|jpg|png|webp|gif|doc|docx|txt|dicom|dcm/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase().replace('.', ''));
    const mime = allowed.test(file.mimetype) || file.mimetype.startsWith('image/') || file.mimetype === 'application/pdf' || file.mimetype.includes('word') || file.mimetype === 'text/plain';
    cb(null, ext || mime);
  }
});

const authCheck = (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return res.status(401).json({ error: 'No token provided' });
    req.user = jwt.verify(authHeader.substring(7), process.env.JWT_SECRET);
    next();
  } catch { return res.status(401).json({ error: 'Invalid token' }); }
};

router.use(authCheck);

// Helper: generate conversation key
function conversationKey(id1, id2) {
  return [id1, id2].sort().join(':');
}

// GET /api/messages/conversations — list all conversations (optimized batch queries)
router.get('/conversations', async (req, res) => {
  try {
    const userId = req.user.id;
    const messages = await prisma.message.findMany({
      where: { OR: [{ senderUserId: userId }, { receiverUserId: userId }] },
      orderBy: { createdAt: 'desc' },
      distinct: ['conversationKey']
    });

    // P1: Batch collect all IDs we need to look up
    const userIds = new Set();
    const clinicPatientIds = new Set();
    const conversationKeys = [];

    messages.forEach(msg => {
      const otherId = msg.senderUserId === userId ? msg.receiverUserId : msg.senderUserId;
      if (otherId) userIds.add(otherId);
      if (msg.clinicPatientId) clinicPatientIds.add(msg.clinicPatientId);
      conversationKeys.push(msg.conversationKey);
    });

    // P1: Single batch user lookup
    const usersArr = userIds.size > 0
      ? await prisma.user.findMany({ where: { id: { in: [...userIds] } }, select: { id: true, displayName: true, userType: true, updatedAt: true } })
      : [];
    const userMap = Object.fromEntries(usersArr.map(u => [u.id, u]));

    // P1: Single batch clinic patient lookup
    const cpArr = clinicPatientIds.size > 0
      ? await prisma.clinicPatient.findMany({ where: { id: { in: [...clinicPatientIds] } }, select: { id: true, name: true, phone: true } })
      : [];
    const cpMap = Object.fromEntries(cpArr.map(cp => [cp.id, cp]));

    // P1: Single grouped unread count query
    const unreadCounts = conversationKeys.length > 0
      ? await prisma.message.groupBy({ by: ['conversationKey'], where: { receiverUserId: userId, isRead: false, conversationKey: { in: conversationKeys } }, _count: true })
      : [];
    const unreadMap = Object.fromEntries(unreadCounts.map(g => [g.conversationKey, g._count]));

    // Build response using lookup maps (no per-item queries)
    const conversations = messages.map(msg => {
      const otherUserId = msg.senderUserId === userId ? msg.receiverUserId : msg.senderUserId;
      let otherUser = null;
      let otherName = 'Unknown';

      if (otherUserId && userMap[otherUserId]) {
        otherUser = userMap[otherUserId];
        otherName = otherUser.displayName;
      } else if (msg.clinicPatientId && cpMap[msg.clinicPatientId]) {
        const cp = cpMap[msg.clinicPatientId];
        otherUser = { id: cp.id, displayName: cp.name, userType: 'CLINIC_PATIENT' };
        otherName = cp.name;
      } else if (msg.externalPhone) {
        otherUser = { id: msg.externalPhone, displayName: msg.externalPhone, userType: 'EXTERNAL' };
        otherName = msg.externalPhone;
      }

      return {
        conversationKey: msg.conversationKey,
        otherUser,
        otherName,
        lastMessage: msg.attachmentName ? `📎 ${msg.attachmentName}` : msg.content.substring(0, 100),
        lastMessageAt: msg.createdAt,
        lastChannel: msg.channel,
        unreadCount: unreadMap[msg.conversationKey] || 0,
        clinicPatientId: msg.clinicPatientId,
        // P6: Read receipt info for conversation list
        lastMessageIsMine: msg.senderUserId === userId,
        lastMessageRead: msg.senderUserId === userId ? msg.isRead : null,
      };
    });

    return res.json(conversations);
  } catch (error) {
    console.error('[Messages] List conversations error:', error);
    return res.status(500).json({ error: 'Failed to list conversations' });
  }
});

// GET /api/messages/channels — check available channels
router.get('/channels', async (req, res) => {
  try {
    const userId = req.user.id;
    const physician = await prisma.physicianProfile.findUnique({
      where: { userId },
      include: { clinics: { take: 1, select: { id: true, twilioPhoneNumber: true, twilioWhatsAppNumber: true } } }
    });

    const clinic = physician?.clinics?.[0];
    return res.json({
      inApp: true,
      sms: twilioService.isConfigured() && !!(clinic?.twilioPhoneNumber || process.env.TWILIO_PHONE_NUMBER),
      whatsapp: twilioService.isConfigured() && !!(clinic?.twilioWhatsAppNumber || process.env.TWILIO_WHATSAPP_NUMBER),
      twilioConfigured: twilioService.isConfigured(),
      clinicSmsNumber: clinic?.twilioPhoneNumber || process.env.TWILIO_PHONE_NUMBER || null,
      clinicWhatsAppNumber: clinic?.twilioWhatsAppNumber || process.env.TWILIO_WHATSAPP_NUMBER || null,
    });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to check channels' });
  }
});

// GET /api/messages/unread-count — lightweight total unread badge for dashboard
router.get('/unread-count', async (req, res) => {
  try {
    const count = await prisma.message.count({
      where: { receiverUserId: req.user.id, isRead: false }
    });
    return res.json({ count });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to get unread count' });
  }
});

// GET /api/messages/:otherUserId — get messages with a specific user
router.get('/:otherUserId', async (req, res) => {

  try {
    const key = conversationKey(req.user.id, req.params.otherUserId);
    const { limit, offset } = req.query;
    const take = parseInt(limit) || 50;
    const skip = parseInt(offset) || 0;

    const [messages, totalCount] = await Promise.all([
      prisma.message.findMany({
        where: { conversationKey: key },
        orderBy: { createdAt: 'asc' },
        take,
        skip
      }),
      prisma.message.count({ where: { conversationKey: key } })
    ]);

    return res.json({ messages, totalCount, hasMore: skip + take < totalCount });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to load messages' });
  }
});

// POST /api/messages — send a message (in-app, SMS, or WhatsApp)
router.post('/', msgUpload.single('file'), async (req, res) => {
  try {
    const userId = req.user.id;
    const { receiverUserId, clinicPatientId, content, channel = 'IN_APP' } = req.body;

    if (!content && !req.file) return res.status(400).json({ error: 'Message content or file attachment is required' });
    if (!receiverUserId && !clinicPatientId) return res.status(400).json({ error: 'receiverUserId or clinicPatientId required' });

    // Resolve target phone for external channels
    let targetPhone = null;
    let resolvedReceiver = receiverUserId;
    let resolvedClinicPatientId = clinicPatientId;

    if (clinicPatientId && !receiverUserId) {
      // Off-platform patient — get phone from ClinicPatient
      const cp = await prisma.clinicPatient.findUnique({ where: { id: clinicPatientId } });
      if (!cp) return res.status(404).json({ error: 'Clinic patient not found' });
      targetPhone = cp.phone;
      resolvedReceiver = cp.linkedUserId || null;

      if ((channel === 'SMS' || channel === 'WHATSAPP') && !targetPhone) {
        return res.status(400).json({ error: 'Patient has no phone number for SMS/WhatsApp' });
      }
    } else if (receiverUserId && (channel === 'SMS' || channel === 'WHATSAPP')) {
      // On-platform patient — get phone from User
      const user = await prisma.user.findUnique({ where: { id: receiverUserId }, select: { phone: true } });
      targetPhone = user?.phone;
      if (!targetPhone) return res.status(400).json({ error: 'Patient has no phone number on file' });
    }

    // ── Connection check: only allow messaging between connected users ──
    if (resolvedReceiver && channel === 'IN_APP') {
      const connection = await prisma.doctorPatientConnection.findFirst({
        where: {
          status: 'ACCEPTED',
          OR: [
            { physicianUserId: userId, patientUserId: resolvedReceiver },
            { physicianUserId: resolvedReceiver, patientUserId: userId }
          ]
        }
      });
      if (!connection) {
        return res.status(403).json({ error: 'You can only message patients/doctors you are connected with' });
      }
    }

    // Generate conversation key
    const convKey = clinicPatientId && !resolvedReceiver
      ? `clinic:${userId}:${clinicPatientId}`
      : conversationKey(userId, resolvedReceiver);

    // Send via external channel if needed
    let externalResult = null;
    if (channel === 'SMS' || channel === 'WHATSAPP') {
      // Get clinic's Twilio numbers
      const physician = await prisma.physicianProfile.findUnique({
        where: { userId },
        include: { clinics: { take: 1, select: { twilioPhoneNumber: true, twilioWhatsAppNumber: true } } }
      });
      const clinic = physician?.clinics?.[0];
      const sender = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });

      // Prefix message with doctor name
      const fullBody = `Dr. ${sender?.displayName || 'Your Doctor'}: ${content}`;

      externalResult = await twilioService.sendMessage(
        channel.toLowerCase(),
        targetPhone,
        fullBody,
        {
          smsNumber: clinic?.twilioPhoneNumber,
          whatsAppNumber: clinic?.twilioWhatsAppNumber
        }
      );
    }

    // Store message in database
    const message = await prisma.message.create({
      data: {
        conversationKey: convKey,
        senderUserId: userId,
        receiverUserId: resolvedReceiver || null,
        clinicPatientId: resolvedClinicPatientId || null,
        content,
        channel,
        externalId: externalResult?.sid || null,
        externalPhone: targetPhone || null,
        deliveryStatus: externalResult ? (externalResult.success ? 'sent' : 'failed') : null,
        attachmentUrl: req.file ? `/uploads/messages/${userId}/${req.file.filename}` : null,
        attachmentName: req.file ? req.file.originalname : null,
        attachmentType: req.file ? req.file.mimetype : null,
        attachmentSize: req.file ? req.file.size : null,
      }
    });

    // Create in-app notification for app users
    if (resolvedReceiver && channel === 'IN_APP') {
      const { createNotification } = require('../services/notificationService');
      const sender = await prisma.user.findUnique({ where: { id: userId }, select: { displayName: true } });
      await createNotification({
        userId: resolvedReceiver,
        type: 'MESSAGE_RECEIVED',
        title: 'New message',
        message: `${sender?.displayName || 'Someone'}: ${req.file ? `📎 ${req.file.originalname}` : content.substring(0, 80)}`,
        data: { senderUserId: userId }
      });
    }

    return res.status(201).json({
      ...message,
      externalResult: externalResult ? { success: externalResult.success, error: externalResult.error, simulated: externalResult.simulated } : null,
    });
  } catch (error) {
    console.error('[Messages] Send error:', error);
    return res.status(500).json({ error: 'Failed to send message' });
  }
});

// PUT /api/messages/:otherUserId/read — mark conversation as read
router.put('/:otherUserId/read', async (req, res) => {
  try {
    const key = conversationKey(req.user.id, req.params.otherUserId);
    await prisma.message.updateMany({
      where: { conversationKey: key, receiverUserId: req.user.id, isRead: false },
      data: { isRead: true, readAt: new Date() }
    });
    return res.json({ success: true });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to mark as read' });
  }
});

// P4: DELETE /api/messages/:id — soft-delete a message (sender only, within 10 min)
router.delete('/:id', async (req, res) => {
  try {
    const msg = await prisma.message.findUnique({ where: { id: req.params.id } });
    if (!msg) return res.status(404).json({ error: 'Message not found' });
    if (msg.senderUserId !== req.user.id) return res.status(403).json({ error: 'Only the sender can delete a message' });

    const ageMs = Date.now() - new Date(msg.createdAt).getTime();
    if (ageMs > 10 * 60 * 1000) return res.status(400).json({ error: 'Messages can only be deleted within 10 minutes of sending' });

    await prisma.message.update({
      where: { id: req.params.id },
      data: { content: 'This message was deleted', deliveryStatus: 'deleted' }
    });

    return res.json({ success: true });
  } catch (error) {
    console.error('[Messages] Delete error:', error);
    return res.status(500).json({ error: 'Failed to delete message' });
  }
});

// ── Download message attachment ────────────────────────────
router.get('/:id/attachment', async (req, res) => {
  try {
    const msg = await prisma.message.findUnique({ where: { id: req.params.id } });
    if (!msg || !msg.attachmentUrl) return res.status(404).json({ error: 'Attachment not found' });

    // Verify the user is part of the conversation
    const userId = req.user.id;
    if (msg.senderUserId !== userId && msg.recipientUserId !== userId) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const filePath = path.join(__dirname, '../..', msg.attachmentUrl);
    if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'File not found on server' });

    res.setHeader('Content-Disposition', `attachment; filename="${msg.attachmentName || 'download'}"`);
    if (msg.attachmentType) res.setHeader('Content-Type', msg.attachmentType);
    return res.sendFile(path.resolve(filePath));
  } catch (error) {
    console.error('[Messages] Attachment download error:', error);
    return res.status(500).json({ error: 'Failed to download attachment' });
  }
});

module.exports = router;

