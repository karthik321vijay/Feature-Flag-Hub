const crypto = require('crypto');
const ApiKey = require('../models/ApiKey');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const audit = require('../services/auditService');
const { hashKey } = require('../middleware/apiKeyAuth');

const list = asyncHandler(async (req, res) => {
  const keys = await ApiKey.find().sort({ createdAt: -1 }).lean();
  res.json({ data: keys });
});

// The full key is returned once, at creation. Only its hash is stored.
const create = asyncHandler(async (req, res) => {
  const { name, environment } = req.body;
  const raw = `ffh_${environment}_${crypto.randomBytes(24).toString('hex')}`;
  const apiKey = await ApiKey.create({
    name, environment, prefix: raw.slice(0, 12), keyHash: hashKey(raw), createdBy: req.user.email,
  });
  await audit.record({
    entityType: 'apikey', entityKey: apiKey.prefix, action: 'CREATE_KEY',
    after: { name, environment }, actor: req.user.email,
  });
  res.status(201).json({
    apiKey: { id: apiKey._id, name, environment, prefix: apiKey.prefix, createdAt: apiKey.createdAt },
    key: raw,
    notice: 'Copy this key now. It will not be shown again.',
  });
});

const revoke = asyncHandler(async (req, res) => {
  const apiKey = await ApiKey.findById(req.params.id);
  if (!apiKey) throw ApiError.notFound('API key not found');
  if (!apiKey.revoked) {
    apiKey.revoked = true;
    await apiKey.save();
    await audit.record({
      entityType: 'apikey', entityKey: apiKey.prefix, action: 'REVOKE_KEY',
      before: { revoked: false }, after: { revoked: true }, actor: req.user.email,
    });
  }
  res.json({ apiKey });
});

module.exports = { list, create, revoke };
