const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { evaluateFlag, evaluateAll } = require('../services/flagService');

// Client apps authenticate with an API key, which is bound to one environment.
function resolveEnvironment(req) {
  const keyEnv = req.apiKey.environment;
  if (req.body.environment && req.body.environment !== keyEnv) {
    throw ApiError.forbidden(`This API key belongs to "${keyEnv}" and cannot evaluate "${req.body.environment}"`);
  }
  return keyEnv;
}

const evaluateOne = asyncHandler(async (req, res) => {
  const environment = resolveEnvironment(req);
  const result = await evaluateFlag({ flagKey: req.body.flag, environment, user: req.body.user });
  if (result.reason === 'FLAG_NOT_FOUND') throw ApiError.notFound(`Flag "${req.body.flag}" does not exist`);
  res.json({ flag: req.body.flag.toLowerCase(), environment, enabled: result.enabled, reason: result.reason });
});

const evaluateEvery = asyncHandler(async (req, res) => {
  const environment = resolveEnvironment(req);
  const flags = await evaluateAll({ environment, user: req.body.user });
  res.json({ environment, flags });
});

// Dashboard tester: uses the signed-in session, shows the bucket, does not count towards analytics.
const playground = asyncHandler(async (req, res) => {
  const { flag, environment, user } = req.body;
  const result = await evaluateFlag({ flagKey: flag, environment, user, track: false });
  if (result.reason === 'FLAG_NOT_FOUND') throw ApiError.notFound(`Flag "${flag}" does not exist`);
  res.json({ flag: flag.toLowerCase(), environment, ...result });
});

module.exports = { evaluateOne, evaluateEvery, playground };
