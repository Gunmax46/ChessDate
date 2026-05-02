const logger = require('../services/logger');
const requestMetricsService = require('../services/requestMetricsService');
const { observability } = require('../config/appConfig');

module.exports = function requestContext(req, res, next) {
  const requestId = req.get('x-request-id') || require('crypto').randomUUID();
  const startedAt = Date.now();

  req.context = {
    requestId,
    startedAt,
  };

  res.locals.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  requestMetricsService.beginRequest();

  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    requestMetricsService.finishRequest({
      method: req.method,
      path: req.originalUrl || req.path,
      statusCode: res.statusCode,
      durationMs,
    });

    const level =
      res.statusCode >= 500
        ? 'error'
        : durationMs >= observability.slowRequestMs
          ? 'warn'
          : 'info';

    logger[level]('request.completed', {
      requestId,
      method: req.method,
      path: req.originalUrl || req.path,
      statusCode: res.statusCode,
      durationMs,
      userId: req.user?.id || null,
      ip: req.ip,
      userAgent: req.get('user-agent'),
    });
  });

  next();
};
