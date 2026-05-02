const express = require('express');
const router = express.Router();
const createRateLimit = require('../middleware/rateLimit');
const { abuse } = require('../config/appConfig');
const { protect } = require('../middleware/authMiddleware');
const {
  sendLike,
  getInboundLikes,
  getSentLikes,
  getUnreadInboundLikeCount,
  markInboundLikesSeen,
} = require('../controllers/likeController');

const likeRateLimit = createRateLimit({
  namespace: 'likes:send',
  windowMs: abuse.rateLimits.likes.windowMs,
  max: abuse.rateLimits.likes.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many likes sent in a short time. Please slow down.',
});

router.use(protect);

router.get('/incoming', getInboundLikes);
router.get('/sent', getSentLikes);
router.get('/unread-count', getUnreadInboundLikeCount);
router.post('/', likeRateLimit, sendLike);
router.post('/incoming/seen', markInboundLikesSeen);

module.exports = router;
