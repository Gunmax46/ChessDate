const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const createRateLimit = require('../middleware/rateLimit');
const { abuse } = require('../config/appConfig');
const {
  listActions,
  addAction,
  removeAction,
  reportUser,
} = require('../controllers/safetyController');

const safetyActionRateLimit = createRateLimit({
  namespace: 'safety:action',
  windowMs: abuse.rateLimits.safetyActions.windowMs,
  max: abuse.rateLimits.safetyActions.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many safety actions. Please slow down.',
});

const reportRateLimit = createRateLimit({
  namespace: 'safety:report',
  windowMs: abuse.rateLimits.reports.windowMs,
  max: abuse.rateLimits.reports.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many reports submitted in a short time. Please try again later.',
});

router.get('/list', protect, listActions);
router.post('/action', protect, safetyActionRateLimit, addAction);
router.delete('/action/:type/:targetUserId', protect, safetyActionRateLimit, removeAction);
router.post('/report', protect, reportRateLimit, reportUser);

module.exports = router;
