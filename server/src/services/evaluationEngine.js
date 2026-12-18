const { hashToBucket } = require('./hash');

/**
 * Pure rule evaluation: no database, no network, no clock.
 * That keeps it easy to unit test and easy to explain.
 */

function readAttribute(user, attribute) {
  if (!user) return undefined;
  if (attribute === 'id') return user.id;
  if (user[attribute] !== undefined) return user[attribute];
  return user.attributes ? user.attributes[attribute] : undefined;
}

function matchesRule(rule, user) {
  const actual = readAttribute(user, rule.attribute);
  if (actual === undefined || actual === null) return rule.operator === 'not_equals';
  const a = String(actual).toLowerCase();

  if (rule.operator === 'in') {
    const list = Array.isArray(rule.value) ? rule.value : [rule.value];
    return list.some((v) => String(v).toLowerCase() === a);
  }

  const expected = String(rule.value).toLowerCase();
  switch (rule.operator) {
    case 'equals': return a === expected;
    case 'not_equals': return a !== expected;
    case 'contains': return a.includes(expected);
    case 'starts_with': return a.startsWith(expected);
    case 'ends_with': return a.endsWith(expected);
    default: return false;
  }
}

/**
 * Order of checks:
 * 1. archived or killed flags are always off
 * 2. the environment must be switched on
 * 3. a matching targeting rule turns the flag on for that user
 * 4. otherwise the user's bucket must fall under the rollout percentage
 *
 * @returns {{ enabled: boolean, reason: string, bucket?: number }}
 */
function evaluate(flag, environment, user) {
  if (!flag) return { enabled: false, reason: 'FLAG_NOT_FOUND' };
  if (flag.archived) return { enabled: false, reason: 'ARCHIVED' };
  if (flag.killed) return { enabled: false, reason: 'KILLED' };

  const env = flag.environments && flag.environments[environment];
  if (!env || !env.enabled) return { enabled: false, reason: 'ENVIRONMENT_OFF' };

  const rules = env.rules || [];
  if (rules.some((rule) => matchesRule(rule, user))) {
    return { enabled: true, reason: 'RULE_MATCH' };
  }

  const pct = env.rolloutPercentage || 0;
  if (pct >= 100) return { enabled: true, reason: 'ROLLOUT_FULL' };
  if (pct <= 0) return { enabled: false, reason: 'ROLLOUT_ZERO' };

  if (!user || user.id === undefined || user.id === null || user.id === '') {
    return { enabled: false, reason: 'NO_USER_ID' };
  }

  const bucket = hashToBucket(String(user.id), flag.key);
  return bucket < pct
    ? { enabled: true, reason: 'ROLLOUT_IN', bucket }
    : { enabled: false, reason: 'ROLLOUT_OUT', bucket };
}

module.exports = { evaluate, matchesRule };
