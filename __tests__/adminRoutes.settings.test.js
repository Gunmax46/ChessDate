const express = require('express');
const request = require('supertest');

describe('admin pricing and premium locks setting routes', () => {
  let app;
  let settingsServiceMock;

  beforeEach(() => {
    jest.resetModules();

    settingsServiceMock = {
      arePricingPremiumLocksEnabled: jest.fn(() => true),
      set: jest.fn().mockResolvedValue(undefined),
      constructor: {
        KEYS: {
          PRICING_PREMIUM_LOCKS_ENABLED: 'PRICING_PREMIUM_LOCKS_ENABLED',
        },
      },
    };

    jest.doMock('../middleware/authMiddleware', () => ({
      protect: (_req, _res, next) => next(),
      admin: (_req, _res, next) => next(),
    }));
    jest.doMock('../controllers/adminController', () => ({
      searchUsers: jest.fn(),
      listUsers: jest.fn(),
      updateCredits: jest.fn(),
      getStats: jest.fn(),
      getMonetizationUser: jest.fn(),
      updateMonetizationUser: jest.fn(),
      listReports: jest.fn(),
      reviewReport: jest.fn(),
      updateUserModeration: jest.fn(),
      listAuditLogs: jest.fn(),
    }));
    jest.doMock('../services/SettingsService', () => settingsServiceMock);

    const router = require('../routes/adminRoutes');
    app = express();
    app.use(express.json());
    app.use('/api/admin', router);
  });

  it('returns the current toggle state', async () => {
    const res = await request(app)
      .get('/api/admin/settings/pricing-premium-locks')
      .expect(200);

    expect(res.body).toEqual({ enabled: true });
    expect(settingsServiceMock.arePricingPremiumLocksEnabled).toHaveBeenCalled();
  });

  it('updates the toggle state', async () => {
    settingsServiceMock.arePricingPremiumLocksEnabled.mockReturnValue(false);

    const res = await request(app)
      .post('/api/admin/settings/pricing-premium-locks')
      .send({ enabled: false })
      .expect(200);

    expect(settingsServiceMock.set).toHaveBeenCalledWith(
      'PRICING_PREMIUM_LOCKS_ENABLED',
      'false'
    );
    expect(res.body).toEqual({
      enabled: false,
      message: 'Free mode enabled for the full website',
    });
  });
});
