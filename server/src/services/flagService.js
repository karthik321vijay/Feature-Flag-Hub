const Flag = require('../models/Flag');
const EvaluationStat = require('../models/EvaluationStat');
const { flagCache } = require('./cache');
const { evaluate } = require('./evaluationEngine');

async function getFlagCached(key) {
  const k = key.toLowerCase();
  const cached = flagCache.get(k);
  if (cached !== undefined) return cached;
  const flag = await Flag.findOne({ key: k }).lean();
  flagCache.set(k, flag); // caches "not found" (null) too
  return flag;
}

function invalidate(key) {
  flagCache.delete(key.toLowerCase());
}

function trackEvaluation(flagKey, environment, enabled) {
  const day = new Date().toISOString().slice(0, 10);
  // Fire and forget: analytics must never slow down or break an evaluation.
  EvaluationStat.updateOne(
    { flagKey, environment, day },
    { $inc: enabled ? { enabledCount: 1 } : { disabledCount: 1 } },
    { upsert: true }
  ).catch((err) => console.error('stat write failed:', err.message));
}

async function evaluateFlag({ flagKey, environment, user, track = true }) {
  const flag = await getFlagCached(flagKey);
  const result = evaluate(flag, environment, user);
  if (flag && track) trackEvaluation(flag.key, environment, result.enabled);
  return result;
}

async function evaluateAll({ environment, user, track = false }) {
  const flags = await Flag.find({ archived: false }).lean();
  const out = {};
  for (const flag of flags) {
    const result = evaluate(flag, environment, user);
    out[flag.key] = result.enabled;
    if (track) trackEvaluation(flag.key, environment, result.enabled);
  }
  return out;
}

module.exports = { getFlagCached, invalidate, evaluateFlag, evaluateAll };
