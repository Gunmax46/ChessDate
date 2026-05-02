const express = require('express');

const router = express.Router();
const settingsService = require('../services/SettingsService');
const analyticsService = require('../services/analyticsService');
const cacheService = require('../services/cacheService');
const createRateLimit = require('../middleware/rateLimit');
const { optionalProtect } = require('../middleware/authMiddleware');
const { abuse, analytics, cache } = require('../config/appConfig');

const analyticsRateLimit = createRateLimit({
  namespace: 'app:analytics',
  windowMs: abuse.rateLimits.analytics.windowMs,
  max: abuse.rateLimits.analytics.max,
  keyGenerator: (req) => req.user?.id || req.ip || 'anonymous',
  message: 'Too many analytics events submitted. Please slow down.',
});

router.get('/settings', async (_req, res) => {
  try {
    const data = cache.enabled
      ? await cacheService.withCache(
          'cache:app:public-settings',
          cache.ttlSeconds.settings,
          async () => settingsService.getPublicSettings(),
        )
      : settingsService.getPublicSettings();

    res.json(data);
  } catch (error) {
    res.status(500).json({ message: 'Failed to load app settings' });
  }
});

router.post('/analytics', optionalProtect, analyticsRateLimit, async (req, res) => {
  try {
    if (!analytics.acceptClientEvents) {
      return res.status(503).json({ message: 'Client analytics are disabled' });
    }

    const { eventName, sessionId, path, properties, occurredAt } = req.body || {};
    if (!eventName) {
      return res.status(400).json({ message: 'eventName is required' });
    }

    await analyticsService.track(String(eventName), {
      userId: req.user?.id || null,
      requestId: req.context?.requestId,
      sessionId: sessionId || null,
      source: 'client',
      path: path || null,
      properties: properties || {},
      occurredAt: occurredAt ? new Date(occurredAt) : new Date(),
    });

    res.status(202).json({ accepted: true });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Failed to record analytics event' });
  }
});

module.exports = router;
