const { mean, computeStats } = require('../src/utils/stats');

describe('utils/stats', () => {
  describe('mean', () => {
    test('returns the arithmetic mean', () => {
      expect(mean([2, 4, 6])).toBe(4);
    });

    test('returns 0 for an empty array (avoids NaN)', () => {
      expect(mean([])).toBe(0);
    });
  });

  describe('computeStats', () => {
    test('summarizes total and averagePrice', () => {
      const items = [
        { price: 10 },
        { price: 20 },
        { price: 30 },
      ];
      expect(computeStats(items)).toEqual({ total: 3, averagePrice: 20 });
    });

    test('handles empty input gracefully', () => {
      expect(computeStats([])).toEqual({ total: 0, averagePrice: 0 });
    });
  });
});
