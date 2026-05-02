const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { getJwtSecret } = require('../config/jwt');

const isSuspensionExpired = (user) =>
  user?.accountStatus === 'suspended' &&
  user?.suspendedUntil &&
  new Date(user.suspendedUntil).getTime() <= Date.now();

const getAccountAccessError = (user) => {
  if (!user) {
    return { statusCode: 401, message: 'User not found' };
  }

  if (isSuspensionExpired(user)) {
    user.accountStatus = 'active';
    user.suspendedUntil = null;
    user.save().catch(() => {});
    return null;
  }

  if (user.accountStatus === 'banned') {
    return {
      statusCode: 403,
      message: user.banReason || 'This account has been banned.',
    };
  }

  if (user.accountStatus === 'suspended') {
    return {
      statusCode: 403,
      message: 'This account is currently suspended.',
    };
  }

  return null;
};

const loadUserFromToken = async (token) => {
  const decoded = jwt.verify(token, getJwtSecret());
  const user = await User.findByPk(decoded.id, {
    attributes: { exclude: ['password'] },
  });
  const accessError = getAccountAccessError(user);
  if (accessError) {
    const error = new Error(accessError.message);
    error.statusCode = accessError.statusCode;
    throw error;
  }
  return user;
};

const extractBearerToken = (req) => {
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer ')
  ) {
    return req.headers.authorization.split(' ')[1];
  }

  return null;
};

exports.extractBearerToken = extractBearerToken;
exports.loadUserFromToken = loadUserFromToken;
exports.getAccountAccessError = getAccountAccessError;

exports.protect = async (req, res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }

  try {
    req.user = await loadUserFromToken(token);
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(error.statusCode || 401).json({
      message: error.message || 'Not authorized, token failed',
    });
  }
};

exports.optionalProtect = async (req, _res, next) => {
  const token = extractBearerToken(req);
  if (!token) {
    req.user = null;
    next();
    return;
  }

  try {
    req.user = await loadUserFromToken(token);
  } catch {
    req.user = null;
  }
  next();
};

exports.admin = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Not authorized as an admin' });
  }
};
