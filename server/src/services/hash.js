const crypto = require('crypto');

/**
 * Deterministically maps (userId, flagKey) to a bucket between 0 and 99.
 * The same inputs always give the same bucket, so a user never flips between
 * on and off while the rollout percentage stays the same, and raising the
 * percentage only ever adds users.
 */
function hashToBucket(userId, flagKey) {
  const digest = crypto.createHash('sha256').update(`${flagKey}:${userId}`).digest();
  return digest.readUInt32BE(0) % 100;
}

module.exports = { hashToBucket };
