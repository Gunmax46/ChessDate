const express = require('express');
const router = express.Router();
const createRateLimit = require('../middleware/rateLimit');
const { abuse } = require('../config/appConfig');
const {
  getProfile,
  updateProfile,
  updateLocation,
  searchUsers,
  getLeaderboard,
  getSuggestions,
  getIcebreaker,
  updateAnonymousBrowsing,
} = require('../controllers/userController');
const { protect } = require('../middleware/authMiddleware');

const profileWriteRateLimit = createRateLimit({
  namespace: 'user:profile',
  windowMs: abuse.rateLimits.profileWrite.windowMs,
  max: abuse.rateLimits.profileWrite.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many profile updates. Please slow down.',
});

const locationWriteRateLimit = createRateLimit({
  namespace: 'user:location',
  windowMs: abuse.rateLimits.locationWrite.windowMs,
  max: abuse.rateLimits.locationWrite.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many location updates. Please slow down.',
});

const discoveryReadRateLimit = createRateLimit({
  namespace: 'user:discovery-read',
  windowMs: abuse.rateLimits.discoveryReads.windowMs,
  max: abuse.rateLimits.discoveryReads.max,
  keyGenerator: (req) => req.user?.id || req.ip,
  message: 'Too many discovery requests. Please slow down.',
});

router.get('/profile', protect, getProfile);
router.put('/profile', protect, profileWriteRateLimit, updateProfile);
router.post('/location', protect, locationWriteRateLimit, updateLocation);
router.get('/search', protect, discoveryReadRateLimit, searchUsers);
router.get('/leaderboard', protect, discoveryReadRateLimit, getLeaderboard);
router.get('/suggestions', protect, discoveryReadRateLimit, getSuggestions);
router.get('/icebreakers/:userId', protect, discoveryReadRateLimit, getIcebreaker);
router.post('/anonymous-browsing', protect, profileWriteRateLimit, updateAnonymousBrowsing);

module.exports = router;
