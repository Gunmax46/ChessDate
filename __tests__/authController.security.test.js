describe('authController security hardening', () => {
  let login;
  let UserMock;
  let auditLogServiceMock;
  let analyticsServiceMock;

  const createResponse = () => {
    const res = {
      statusCode: 200,
      status: jest.fn(function status(code) {
        res.statusCode = code;
        return res;
      }),
      json: jest.fn(function json(payload) {
        res.body = payload;
        return res;
      }),
    };
    return res;
  };

  beforeEach(() => {
    jest.resetModules();
    process.env.AUTH_LOCK_THRESHOLD = '1';
    process.env.AUTH_LOCK_MINUTES = '15';

    UserMock = {
      findOne: jest.fn(),
    };

    auditLogServiceMock = {
      record: jest.fn().mockResolvedValue(undefined),
    };

    analyticsServiceMock = {
      track: jest.fn().mockResolvedValue(undefined),
    };

    jest.doMock('../models', () => ({
      User: UserMock,
    }));
    jest.doMock('../utils/userPresentation', () => ({
      sanitizeUser: jest.fn((user) => ({ id: user.id })),
    }));
    jest.doMock('../services/emailService', () => ({
      sendWelcomeEmail: jest.fn().mockResolvedValue(undefined),
    }));
    jest.doMock('../services/subscriptionService', () => ({
      syncUserPlanSnapshot: jest.fn().mockResolvedValue(undefined),
    }));
    jest.doMock('../services/analyticsService', () => analyticsServiceMock);
    jest.doMock('../services/auditLogService', () => auditLogServiceMock);
    jest.doMock('../services/logger', () => ({
      error: jest.fn(),
      warn: jest.fn(),
    }));
    jest.doMock('../middleware/authMiddleware', () => ({
      getAccountAccessError: jest.fn(() => null),
    }));
    jest.doMock('../config/jwt', () => ({
      getJwtSecret: jest.fn(() => 'test-secret'),
    }));
    jest.doMock('../config/urlConfig', () => ({
      getCanonicalFrontendOrigin: jest.fn(() => 'http://localhost:3000'),
    }));
    jest.doMock('express-validator', () => ({
      validationResult: jest.fn(() => ({
        isEmpty: () => true,
        array: () => [],
      })),
    }));

    ({ login } = require('../controllers/authController'));
  });

  it('returns 429 for users already under a temporary auth lock', async () => {
    UserMock.findOne.mockResolvedValue({
      id: 'user-1',
      lockedUntil: new Date(Date.now() + 10 * 60 * 1000),
      accountStatus: 'active',
      password: 'hashed-password',
    });

    const req = {
      body: { email: 'test@example.com', password: 'secret' },
      context: { requestId: 'req-1' },
      originalUrl: '/api/auth/login',
      path: '/api/auth/login',
    };
    const res = createResponse();

    await login(req, res);

    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.body).toEqual({
      message: 'Too many login attempts. Please try again later.',
    });
  });

  it('records a failed login and locks the account after the configured threshold', async () => {
    const user = {
      id: 'user-2',
      email: 'test@example.com',
      password: 'hashed-password',
      accountStatus: 'active',
      failedLoginAttempts: 0,
      lockedUntil: null,
      updatedAt: new Date(),
      comparePassword: jest.fn().mockResolvedValue(false),
      save: jest.fn().mockResolvedValue(undefined),
    };
    UserMock.findOne.mockResolvedValue(user);

    const req = {
      body: { email: 'test@example.com', password: 'wrong' },
      context: { requestId: 'req-2' },
      originalUrl: '/api/auth/login',
      path: '/api/auth/login',
      ip: '127.0.0.1',
      get: jest.fn(() => 'jest-agent'),
    };
    const res = createResponse();

    await login(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(user.lockedUntil).toBeTruthy();
    expect(user.save).toHaveBeenCalled();
    expect(auditLogServiceMock.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'auth.login.failed',
        actorUserId: 'user-2',
      }),
    );
    expect(analyticsServiceMock.track).toHaveBeenCalledWith(
      'login_failed',
      expect.objectContaining({
        userId: 'user-2',
      }),
    );
  });
});
