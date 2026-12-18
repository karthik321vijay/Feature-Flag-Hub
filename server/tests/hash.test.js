const { hashToBucket } = require('../src/services/hash');

describe('hashToBucket', () => {
  test('always returns an integer between 0 and 99', () => {
    for (let i = 0; i < 2000; i += 1) {
      const b = hashToBucket(`user_${i}`, 'some-flag');
      expect(Number.isInteger(b)).toBe(true);
      expect(b).toBeGreaterThanOrEqual(0);
      expect(b).toBeLessThan(100);
    }
  });

  test('is deterministic for the same user and flag', () => {
    const first = hashToBucket('user_4821', 'one-tap-reorder');
    for (let i = 0; i < 1000; i += 1) {
      expect(hashToBucket('user_4821', 'one-tap-reorder')).toBe(first);
    }
  });

  test('gives different buckets for different flags so the same users are not always first in line', () => {
    let different = 0;
    for (let i = 0; i < 200; i += 1) {
      if (hashToBucket(`user_${i}`, 'flag-a') !== hashToBucket(`user_${i}`, 'flag-b')) different += 1;
    }
    expect(different).toBeGreaterThan(150);
  });

  test('spreads users roughly evenly across buckets', () => {
    const counts = new Array(10).fill(0);
    for (let i = 0; i < 20000; i += 1) counts[Math.floor(hashToBucket(`u${i}`, 'spread') / 10)] += 1;
    counts.forEach((c) => {
      expect(c).toBeGreaterThan(1700);
      expect(c).toBeLessThan(2300);
    });
  });
});
