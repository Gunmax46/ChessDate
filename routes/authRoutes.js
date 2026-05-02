const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const { check } = require('express-validator');
const createRateLimit = require('../middleware/rateLimit');
const { abuse } = require('../config/appConfig');
const { register, login, getMe, googleCallback, googleAuthFailure } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const passport = require('passport');
const { getGoogleCallbackUrl, resolveFrontendOrigin } = require('../config/urlConfig');
const { getJwtSecret } = require('../config/jwt');

const GOOGLE_OAUTH_STATE_TTL = '10m';

const loginRateLimit = createRateLimit({
  namespace: 'auth:login',
  windowMs: abuse.rateLimits.authLogin.windowMs,
  max: abuse.rateLimits.authLogin.max,
  keyGenerator: (req) => String(req.body?.email || req.ip || 'anonymous').toLowerCase(),
  message: 'Too many login attempts. Please try again later.',
});

const registerRateLimit = createRateLimit({
  namespace: 'auth:register',
  windowMs: abuse.rateLimits.authRegister.windowMs,
  max: abuse.rateLimits.authRegister.max,
  keyGenerator: (req) => String(req.body?.email || req.ip || 'anonymous').toLowerCase(),
  message: 'Too many signup attempts. Please try again later.',
});

const getGoogleAuthIntent = (value) => (value === 'signup' ? 'signup' : 'login');

const signGoogleOAuthState = (context) => jwt.sign({
  frontendOrigin: context.frontendOrigin,
  intent: context.intent,
}, getJwtSecret(), {
  expiresIn: GOOGLE_OAUTH_STATE_TTL,
});

const readGoogleOAuthState = (req) => {
  const rawState = typeof req.query.state === 'string' ? req.query.state : null;
  if (!rawState) {
    return {
      frontendOrigin: resolveFrontendOrigin(req.query.frontend_origin, req),
      intent: getGoogleAuthIntent(req.query.intent),
    };
  }

  try {
    const decoded = jwt.verify(rawState, getJwtSecret());
    return {
      frontendOrigin: resolveFrontendOrigin(decoded.frontendOrigin, req),
      intent: getGoogleAuthIntent(decoded.intent),
    };
  } catch (error) {
    console.warn('Invalid Google OAuth state token:', error.message);
    return {
      frontendOrigin: resolveFrontendOrigin(req.query.frontend_origin, req),
      intent: getGoogleAuthIntent(req.query.intent),
      stateInvalid: true,
    };
  }
};

const hasGoogleOAuthStrategy = () => typeof passport._strategy === 'function' && Boolean(passport._strategy('google'));

const handleGoogleAuthUnavailable = (req, res) => {
  req.oauthContext = {
    frontendOrigin: resolveFrontendOrigin(req.query.frontend_origin, req),
    intent: getGoogleAuthIntent(req.query.intent),
  };

  googleAuthFailure(req, res, { code: 'google_auth_unavailable' });
};

const startGoogleAuth = (req, res, next) => {
  if (!hasGoogleOAuthStrategy()) {
    handleGoogleAuthUnavailable(req, res);
    return;
  }

  const googleAuthContext = {
    frontendOrigin: resolveFrontendOrigin(req.query.frontend_origin, req),
    intent: getGoogleAuthIntent(req.query.intent),
  };

  req.oauthContext = googleAuthContext;

  return passport.authenticate('google', {
    scope: ['profile', 'email'],
    state: signGoogleOAuthState(googleAuthContext),
    session: false,
    callbackURL: getGoogleCallbackUrl(req),
  })(req, res, next);
};

router.post(
  '/register',
  registerRateLimit,
  [
    check('username', 'Username is required').trim().not().isEmpty(),
    check('email', 'Please include a valid email').isEmail(),
    check('password', 'Please enter a password with 6 or more characters').isLength({ min: 6 }),
    check('gender', 'Gender is required and must be male or female').isIn(['male', 'female']),
  ],
  register
);

router.post(
  '/login',
  loginRateLimit,
  [
    check('email', 'Please include a valid email').isEmail(),
    check('password', 'Password is required').not().isEmpty(),
  ],
  login,
);
router.get('/me', protect, getMe);

// Google OAuth routes
router.get('/google', startGoogleAuth);

router.get(
  '/google/callback',
  (req, res, next) => {
    req.oauthContext = readGoogleOAuthState(req);

    if (!hasGoogleOAuthStrategy()) {
      googleAuthFailure(req, res, { code: 'google_auth_unavailable' });
      return;
    }

    if (req.oauthContext.stateInvalid) {
      googleAuthFailure(req, res, { code: 'google_auth_failed' });
      return;
    }

    passport.authenticate('google', {
      session: false,
      callbackURL: getGoogleCallbackUrl(req),
    }, (error, user, info) => {
      if (error || !user) {
        googleAuthFailure(req, res, error || info);
        return;
      }

      req.user = user;
      req.authInfo = info || {};
      googleCallback(req, res);
    })(req, res, next);
  }
);

module.exports = router;
