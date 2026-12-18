const rateLimit = require('express-rate-limit');

const skip = () => process.env.NODE_ENV === 'test';
const json = (message) => ({ error: { message } });

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  message: json('Too many attempts. Try again in a few minutes.'),
});

const evaluateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 1200,
  standardHeaders: true,
  legacyHeaders: false,
  skip,
  keyGenerator: (req) => req.headers['x-api-key'] || req.ip,
  message: json('Rate limit exceeded for this API key.'),
});

module.exports = { authLimiter, evaluateLimiter };
