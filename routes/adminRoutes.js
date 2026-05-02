const express = require('express');
const router = express.Router();
const {
  searchUsers,
  listUsers,
  updateCredits,
  getStats,
  getMonetizationUser,
  updateMonetizationUser,
  listReports,
  reviewReport,
  updateUserModeration,
  listAuditLogs,
} = require('../controllers/adminController');
const { protect, admin } = require('../middleware/authMiddleware');
const settingsService = require('../services/SettingsService');

const parseBooleanFlag = (res, enabled) => {
  if (typeof enabled !== 'boolean') {
    res.status(400).json({ message: 'enabled must be a boolean' });
    return null;
  }

  return enabled;
};

router.use(protect);
router.use(admin);

// User management
router.get('/users', listUsers);
router.get('/users/search', searchUsers);
router.post('/users/credits', updateCredits);
router.get('/users/:userId/monetization', getMonetizationUser);
router.post('/users/:userId/monetization', updateMonetizationUser);

// Stats
router.get('/stats', getStats);
router.get('/reports', listReports);
router.post('/reports/:reportId/review', reviewReport);
router.post('/users/:userId/moderation', updateUserModeration);
router.get('/audit-logs', listAuditLogs);

// ─── AI Bot Toggle ────────────────────────────────────────────────────────────

router.get('/settings/ai-bots', async (req, res) => {
  try {
    res.json({ enabled: settingsService.areBotPlayersEnabled() });
  } catch (err) {
    console.error('Get AI bots setting error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/settings/ai-bots', async (req, res) => {
  try {
    const { enabled } = req.body;
    const parsed = parseBooleanFlag(res, enabled);
    if (parsed === null) return;

    await settingsService.set(
      settingsService.constructor.KEYS.AI_BOT_PLAYERS_ENABLED,
      String(parsed)
    );
    res.json({
      enabled: settingsService.areBotPlayersEnabled(),
      message: `AI bot players ${parsed ? 'enabled' : 'disabled'}`,
    });
  } catch (err) {
    console.error('Update AI bots setting error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/settings/ai-bot-chat', async (req, res) => {
  try {
    res.json({ enabled: settingsService.areBotChatEnabled() });
  } catch (err) {
    console.error('Get AI bot chat setting error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/settings/ai-bot-chat', async (req, res) => {
  try {
    const { enabled } = req.body;
    const parsed = parseBooleanFlag(res, enabled);
    if (parsed === null) return;

    await settingsService.set(
      settingsService.constructor.KEYS.AI_BOT_CHAT_ENABLED,
      String(parsed)
    );
    res.json({
      enabled: settingsService.areBotChatEnabled(),
      message: `AI bot chat ${parsed ? 'enabled' : 'disabled'}`,
    });
  } catch (err) {
    console.error('Update AI bot chat setting error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

// ─── Ads Toggle ─────────────────────────────────────────────────────────────

router.get('/settings/ads', async (req, res) => {
  try {
    res.json({ enabled: settingsService.areAdsEnabled() });
  } catch (err) {
    console.error('Get ads setting error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/settings/ads', async (req, res) => {
  try {
    const { enabled } = req.body;
    const parsed = parseBooleanFlag(res, enabled);
    if (parsed === null) return;

    await settingsService.set(
      settingsService.constructor.KEYS.ADS_ENABLED,
      String(parsed)
    );
    res.json({
      enabled: settingsService.areAdsEnabled(),
      message: `Ads ${parsed ? 'enabled' : 'disabled'}`,
    });
  } catch (err) {
    console.error('Update ads setting error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.get('/settings/pricing-premium-locks', async (req, res) => {
  try {
    res.json({ enabled: settingsService.arePricingPremiumLocksEnabled() });
  } catch (err) {
    console.error('Get pricing and premium locks setting error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

router.post('/settings/pricing-premium-locks', async (req, res) => {
  try {
    const { enabled } = req.body;
    const parsed = parseBooleanFlag(res, enabled);
    if (parsed === null) return;

    await settingsService.set(
      settingsService.constructor.KEYS.PRICING_PREMIUM_LOCKS_ENABLED,
      String(parsed)
    );
    res.json({
      enabled: settingsService.arePricingPremiumLocksEnabled(),
      message: parsed
        ? 'Pricing page and premium feature locks enabled'
        : 'Free mode enabled for the full website',
    });
  } catch (err) {
    console.error('Update pricing and premium locks setting error:', err);
    res.status(500).json({ message: 'Server error' });
  }
});

module.exports = router;
