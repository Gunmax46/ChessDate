const express = require('express');
const router = express.Router();
const createRateLimit = require('../middleware/rateLimit');
const { abuse } = require('../config/appConfig');
const { requestFollow, acceptFollow, listFollows } = require('../controllers/followController');
const { protect } = require('../middleware/authMiddleware');

const followRateLimit = createRateLimit({
  namespace: 'follow:write',
  windowMs: abuse.rateLimits.follows.windowMs,
  max: abuse.rateLimits.follows.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many follow actions. Please slow down.',
});

router.post('/request', protect, followRateLimit, requestFollow);
router.post('/accept', protect, followRateLimit, acceptFollow);
router.get('/list', protect, listFollows);

module.exports = router;
