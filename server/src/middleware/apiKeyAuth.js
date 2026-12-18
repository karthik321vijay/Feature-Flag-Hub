const crypto = require('crypto');
const ApiKey = require('../models/ApiKey');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

const hashKey = (key) => crypto.createHash('sha256').update(key).digest('hex');

// Client applications: x-api-key header. Keys are stored hashed, never in plain text.
const apiKeyAuth = asyncHandler(async (req, res, next) => {
  const raw = req.headers['x-api-key'];
  if (!raw) throw ApiError.unauthorized('Missing x-api-key header');

  const apiKey = await ApiKey.findOne({ keyHash: hashKey(String(raw)) });
  if (!apiKey || apiKey.revoked) throw ApiError.unauthorized('Invalid or revoked API key');

  req.apiKey = apiKey;
  ApiKey.updateOne({ _id: apiKey._id }, { lastUsedAt: new Date() }).catch(() => {});
  next();
});

module.exports = { apiKeyAuth, hashKey };
