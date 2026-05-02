const { User } = require('../models');
const jwt = require('jsonwebtoken');
const { validationResult } = require('express-validator');
const { sanitizeUser } = require('../utils/userPresentation');
const { getJwtSecret } = require('../config/jwt');
const { getCanonicalFrontendOrigin } = require('../config/urlConfig');
const { abuse, security } = require('../config/appConfig');
const { getAccountAccessError } = require('../middleware/authMiddleware');
const analyticsService = require('../services/analyticsService');
const auditLogService = require('../services/auditLogService');
const emailService = require('../services/emailService');
const logger = require('../services/logger');
const subscriptionService = require('../services/subscriptionService');

const GOOGLE_OAUTH_CALLBACK_PATH = '/auth/callback';

const generateToken = (id) => {
  return jwt.sign({ id }, getJwtSecret(), {
    expiresIn: security.tokenExpiry,
  });
};

const normalizeEmail = (value) => String(value || '').trim().toLowerCase();
const normalizeUsername = (value) => String(value || '').trim();

const markFailedLoginAttempt = async (user) => {
  if (!user) return;
  const now = Date.now();
  const lastFailedAt = user.updatedAt ? new Date(user.updatedAt).getTime() : 0;
  const windowMs = abuse.authFailureWindowMinutes * 60 * 1000;

  if (lastFailedAt && now - lastFailedAt > windowMs) {
    user.failedLoginAttempts = 1;
  } else {
    user.failedLoginAttempts = Number(user.failedLoginAttempts || 0) + 1;
  }

  if (user.failedLoginAttempts >= abuse.authLockThreshold) {
    user.lockedUntil = new Date(now + abuse.authLockMinutes * 60 * 1000);
  }

  await user.save();
};

const resetLoginGuards = async (user) => {
  user.failedLoginAttempts = 0;
  user.lockedUntil = null;
  user.lastLoginAt = new Date();
  user.lastActiveAt = new Date();
  await user.save();
};

const getLockMessage = (user) => {
  if (!user?.lockedUntil) return null;
  const lockedUntil = new Date(user.lockedUntil).getTime();
  if (lockedUntil > Date.now()) {
    return 'Too many login attempts. Please try again later.';
  }
  return null;
};

const getGoogleAuthIntent = (value) => (value === 'signup' ? 'signup' : 'login');

const getGoogleAuthErrorCode = (errorLike) => {
  const explicitCode = errorLike?.errorCode || errorLike?.code;
  if (explicitCode === 'google_email_unavailable') {
    return explicitCode;
  }

  if (explicitCode === 'google_account_conflict') {
    return explicitCode;
  }

  return 'google_auth_failed';
};

const getGoogleAuthContext = (req) => {
  const requestContext = req.oauthContext || {};

  return {
    frontendOrigin:
      requestContext.frontendOrigin ||
      getCanonicalFrontendOrigin(),
    intent: getGoogleAuthIntent(requestContext.intent),
  };
};

const redirectToGoogleAuthResult = async (req, res, params = {}) => {
  const { frontendOrigin, intent } = getGoogleAuthContext(req);
  const redirectUrl = new URL(GOOGLE_OAUTH_CALLBACK_PATH, frontendOrigin);
  redirectUrl.searchParams.set('intent', intent);

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }

    redirectUrl.searchParams.set(key, String(value));
  });

  return res.redirect(redirectUrl.toString());
};

exports.register = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { password, gender, isMarketingConsent } = req.body;
    const username = normalizeUsername(req.body.username);
    const email = normalizeEmail(req.body.email);

    const userExists = await User.findOne({ where: { email } });
    if (userExists) {
      return res.status(400).json({ message: 'User already exists' });
    }

    const usernameExists = await User.findOne({ where: { username } });
    if (usernameExists) {
      return res.status(400).json({ message: 'Username already exists' });
    }

    const user = await User.create({
      username,
      email,
      password,
      gender,
      isMarketingConsent,
      lastActiveAt: new Date(),
      lastLoginAt: new Date(),
    });

    // Send welcome email
    await emailService.sendWelcomeEmail(user.email, user.username);

    await analyticsService.track('signup_completed', {
      userId: user.id,
      requestId: req.context?.requestId,
      source: 'server',
      path: req.originalUrl || req.path,
      properties: {
        method: 'password',
      },
    });

    res.status(201).json({
      ...sanitizeUser(user),
      token: generateToken(user.id)
    });
  } catch (error) {
    logger.error('auth.register_failed', {
      error,
      requestId: req.context?.requestId,
    });
    res.status(500).json({ message: 'Server error' });
  }
};

exports.login = async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const email = normalizeEmail(req.body.email);
    const password = String(req.body.password || '');

    const user = await User.findOne({ where: { email } });

    if (!user) {
      await analyticsService.track('login_failed', {
        requestId: req.context?.requestId,
        source: 'server',
        path: req.originalUrl || req.path,
        properties: {
          reason: 'user_not_found',
          email,
        },
      });
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const lockMessage = getLockMessage(user);
    if (lockMessage) {
      return res.status(429).json({ message: lockMessage });
    }

    const accessError = getAccountAccessError(user);
    if (accessError) {
      return res.status(accessError.statusCode).json({ message: accessError.message });
    }

    if (!user.password) {
      return res.status(401).json({ message: 'This account was created using Google login. Please login with Google.' });
    }

    if (await user.comparePassword(password)) {
      await resetLoginGuards(user);

      await analyticsService.track('login_succeeded', {
        userId: user.id,
        requestId: req.context?.requestId,
        source: 'server',
        path: req.originalUrl || req.path,
        properties: {
          method: 'password',
        },
      });

      res.json({
        ...sanitizeUser(user),
        token: generateToken(user.id)
      });
    } else {
      await markFailedLoginAttempt(user);
      await auditLogService.record({
        actorUserId: user.id,
        targetUserId: user.id,
        action: 'auth.login.failed',
        entityType: 'User',
        entityId: user.id,
        status: 'failed',
        severity: 'warn',
        requestId: req.context?.requestId,
        sourceIp: req.ip,
        userAgent: req.get('user-agent'),
        summary: 'Invalid password',
      });
      await analyticsService.track('login_failed', {
        userId: user.id,
        requestId: req.context?.requestId,
        source: 'server',
        path: req.originalUrl || req.path,
        properties: {
          reason: 'invalid_password',
        },
      });
      res.status(401).json({ message: 'Invalid email or password' });
    }
  } catch (error) {
    logger.error('auth.login_failed', {
      error,
      requestId: req.context?.requestId,
    });
    res.status(500).json({ message: 'Server error' });
  }
};

exports.getMe = async (req, res) => {
  try {
    await subscriptionService.syncUserPlanSnapshot(req.user.id);
    const user = await User.findByPk(req.user.id, {
      attributes: { exclude: ['password'] }
    });
    if (user) {
      res.json(sanitizeUser(user));
    } else {
      res.status(404).json({ message: 'User not found' });
    }
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ message: 'Server error' });
  }
};

exports.googleCallback = async (req, res) => {
  try {
    const user = req.user;
    const accessError = getAccountAccessError(user);
    if (accessError) {
      return redirectToGoogleAuthResult(req, res, {
        error: 'google_auth_failed',
      });
    }

    user.failedLoginAttempts = 0;
    user.lockedUntil = null;
    user.lastLoginAt = new Date();
    user.lastActiveAt = new Date();
    await user.save();

    await analyticsService.track(req.authInfo?.isNewUser ? 'signup_completed' : 'login_succeeded', {
      userId: user.id,
      requestId: req.context?.requestId,
      source: 'server',
      path: req.originalUrl || req.path,
      properties: {
        method: 'google',
      },
    });

    const token = generateToken(user.id);
    return redirectToGoogleAuthResult(req, res, {
      token,
      isNewUser: req.authInfo?.isNewUser ? '1' : '0',
    });
  } catch (error) {
    console.error('Google callback error:', error);
    return exports.googleAuthFailure(req, res, error);
  }
};

exports.googleAuthFailure = async (req, res, errorLike) => {
  if (errorLike instanceof Error) {
    logger.error('auth.google_failed', {
      error: errorLike,
      requestId: req.context?.requestId,
    });
  }

  try {
    return redirectToGoogleAuthResult(req, res, {
      error: getGoogleAuthErrorCode(errorLike),
    });
  } catch (error) {
    console.error('Google auth redirect failure:', error);
    return res.status(500).json({ message: 'Server error' });
  }
};
