const rateLimitService = require('../services/rateLimitService');
const logger = require('../services/logger');
const requestMetricsService = require('../services/requestMetricsService');
const analyticsService = require('../services/analyticsService');

const defaultKeyGenerator = (req) => req.user?.id || req.ip || 'anonymous';

module.exports = function createRateLimit(options) {
  const {
    namespace,
    windowMs,
    max,
    keyGenerator = defaultKeyGenerator,
    skip,
    message = 'Too many requests. Please slow down.',
    onLimit,
  } = options;

  return async (req, res, next) => {
    try {
      if (typeof skip === 'function' && skip(req)) {
        next();
        return;
      }

      const keyPart = keyGenerator(req);
      const result = await rateLimitService.consume({
        key: `${namespace}:${keyPart}`,
        windowMs,
        max,
      });

      res.setHeader('RateLimit-Limit', String(max));
      res.setHeader('RateLimit-Remaining', String(result.remaining));
      res.setHeader('RateLimit-Reset', String(Math.ceil(result.resetAt / 1000)));

      if (result.allowed) {
        next();
        return;
      }

      if (result.reason === 'redis_unavailable' && result.source === 'redis-required') {
        logger.error('rate_limit.redis_degraded_block', {
          requestId: req.context?.requestId,
          namespace,
          method: req.method,
          path: req.originalUrl || req.path,
          userId: req.user?.id || null,
        });
        res.status(503).json({
          message: 'Service temporarily unavailable. Please retry shortly.',
        });
        return;
      }

      requestMetricsService.markRateLimited();

      logger.warn('rate_limit.exceeded', {
        requestId: req.context?.requestId,
        namespace,
        key: keyPart,
        method: req.method,
        path: req.originalUrl || req.path,
        userId: req.user?.id || null,
        ip: req.ip,
      });

      analyticsService.track('rate_limit_exceeded', {
        userId: req.user?.id || null,
        requestId: req.context?.requestId,
        source: 'server',
        path: req.originalUrl || req.path,
        properties: {
          namespace,
          method: req.method,
        },
      }).catch(() => {});

      if (typeof onLimit === 'function') {
        await onLimit(req, result);
      }

      res.status(429).json({ message });
    } catch (error) {
      next(error);
    }
  };
};
