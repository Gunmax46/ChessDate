const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const createRateLimit = require('../middleware/rateLimit');
const { abuse } = require('../config/appConfig');
const {
  getInbox,
  getUnreadCount,
  markConversationRead,
} = require('../controllers/messageController');

const inboxReadRateLimit = createRateLimit({
  namespace: 'message:inbox-read',
  windowMs: abuse.rateLimits.messageInboxReads.windowMs,
  max: abuse.rateLimits.messageInboxReads.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many inbox refreshes. Please slow down.',
});

const markReadRateLimit = createRateLimit({
  namespace: 'message:mark-read',
  windowMs: abuse.rateLimits.messageReadMarks.windowMs,
  max: abuse.rateLimits.messageReadMarks.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many read updates. Please slow down.',
});

router.get('/inbox', protect, inboxReadRateLimit, getInbox);
router.get('/unread-count', protect, inboxReadRateLimit, getUnreadCount);
router.post('/mark-read', protect, markReadRateLimit, markConversationRead);

module.exports = router;
