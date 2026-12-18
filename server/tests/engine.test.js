const { evaluate, matchesRule } = require('../src/services/evaluationEngine');

const makeFlag = (overrides = {}, prod = {}) => ({
  key: 'one-tap-reorder',
  archived: false,
  killed: false,
  environments: {
    dev: { enabled: true, rolloutPercentage: 100, rules: [] },
    staging: { enabled: false, rolloutPercentage: 0, rules: [] },
    prod: { enabled: true, rolloutPercentage: 20, rules: [], ...prod },
  },
  ...overrides,
});

describe('evaluate: switches', () => {
  test('unknown flag is off', () => {
    expect(evaluate(null, 'prod', { id: '1' })).toEqual({ enabled: false, reason: 'FLAG_NOT_FOUND' });
  });
  test('archived flag is off even if the environment is on', () => {
    expect(evaluate(makeFlag({ archived: true }), 'dev', { id: '1' }).reason).toBe('ARCHIVED');
  });
  test('kill switch beats everything, including matching rules and 100% rollout', () => {
    const flag = makeFlag({ killed: true }, { rolloutPercentage: 100, rules: [{ attribute: 'id', operator: 'equals', value: '1' }] });
    expect(evaluate(flag, 'prod', { id: '1' })).toEqual({ enabled: false, reason: 'KILLED' });
  });
  test('disabled environment is off', () => {
    expect(evaluate(makeFlag(), 'staging', { id: '1' }).reason).toBe('ENVIRONMENT_OFF');
  });
  test('unknown environment is off', () => {
    expect(evaluate(makeFlag(), 'qa', { id: '1' }).reason).toBe('ENVIRONMENT_OFF');
  });
});

describe('evaluate: rollout', () => {
  test('100% is on for everyone, even without a user id', () => {
    expect(evaluate(makeFlag(), 'dev', {})).toEqual({ enabled: true, reason: 'ROLLOUT_FULL' });
  });
  test('0% is off', () => {
    const flag = makeFlag({}, { rolloutPercentage: 0 });
    expect(evaluate(flag, 'prod', { id: '1' }).reason).toBe('ROLLOUT_ZERO');
  });
  test('partial rollout without a user id is off', () => {
    expect(evaluate(makeFlag(), 'prod', {}).reason).toBe('NO_USER_ID');
  });
  test('same user always gets the same answer', () => {
    const flag = makeFlag();
    const first = evaluate(flag, 'prod', { id: 'user_4821' });
    for (let i = 0; i < 1000; i += 1) expect(evaluate(flag, 'prod', { id: 'user_4821' })).toEqual(first);
  });
  test('raising the percentage never removes anyone who already had the flag', () => {
    const at20 = makeFlag({}, { rolloutPercentage: 20 });
    const at50 = makeFlag({}, { rolloutPercentage: 50 });
    for (let i = 0; i < 5000; i += 1) {
      const user = { id: `user_${i}` };
      if (evaluate(at20, 'prod', user).enabled) expect(evaluate(at50, 'prod', user).enabled).toBe(true);
    }
  });
  test('about 20% of 10,000 users are enabled at a 20% rollout', () => {
    const flag = makeFlag();
    let on = 0;
    for (let i = 0; i < 10000; i += 1) if (evaluate(flag, 'prod', { id: `u${i}` }).enabled) on += 1;
    expect(on).toBeGreaterThan(1800);
    expect(on).toBeLessThan(2200);
  });
  test('reports the bucket so the dashboard can show it', () => {
    const r = evaluate(makeFlag(), 'prod', { id: 'user_4821' });
    expect(r.bucket).toBeGreaterThanOrEqual(0);
    expect(r.bucket).toBeLessThan(100);
    expect(r.enabled).toBe(r.bucket < 20);
  });
});

describe('evaluate: targeting rules', () => {
  const rule = { attribute: 'email', operator: 'ends_with', value: '@quickbite.com' };
  test('matching rule turns the flag on regardless of bucket', () => {
    const flag = makeFlag({}, { rolloutPercentage: 0, rules: [rule] });
    expect(evaluate(flag, 'prod', { id: 'x', email: 'dev@quickbite.com' })).toEqual({ enabled: true, reason: 'RULE_MATCH' });
  });
  test('non-matching user falls through to the rollout', () => {
    const flag = makeFlag({}, { rolloutPercentage: 0, rules: [rule] });
    expect(evaluate(flag, 'prod', { id: 'x', email: 'ravi@gmail.com' }).enabled).toBe(false);
  });
  test('rules can use custom attributes', () => {
    const flag = makeFlag({}, { rolloutPercentage: 0, rules: [{ attribute: 'country', operator: 'in', value: ['IN', 'US'] }] });
    expect(evaluate(flag, 'prod', { id: '1', attributes: { country: 'in' } }).enabled).toBe(true);
    expect(evaluate(flag, 'prod', { id: '1', attributes: { country: 'DE' } }).enabled).toBe(false);
  });
});

describe('matchesRule', () => {
  const user = { id: 'u1', email: 'Priya@Example.com', attributes: { plan: 'pro' } };
  test.each([
    [{ attribute: 'email', operator: 'equals', value: 'priya@example.com' }, true],
    [{ attribute: 'email', operator: 'not_equals', value: 'priya@example.com' }, false],
    [{ attribute: 'email', operator: 'contains', value: 'example' }, true],
    [{ attribute: 'email', operator: 'starts_with', value: 'priya' }, true],
    [{ attribute: 'email', operator: 'ends_with', value: '.org' }, false],
    [{ attribute: 'plan', operator: 'in', value: ['free', 'pro'] }, true],
    [{ attribute: 'id', operator: 'equals', value: 'u1' }, true],
    [{ attribute: 'missing', operator: 'equals', value: 'x' }, false],
    [{ attribute: 'missing', operator: 'not_equals', value: 'x' }, true],
  ])('%j -> %s', (rule, expected) => {
    expect(matchesRule(rule, user)).toBe(expected);
  });
});
