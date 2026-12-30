import { describe, expect, it } from 'vitest';
import { estimateMonthlyTakeHome } from '../taxEstimator';

describe('estimateMonthlyTakeHome', () => {
  it('estimates higher take-home in LCOL than HCOL and handles zero salary', () => {
    const zero = estimateMonthlyTakeHome(0, 'MCOL', 1);
    expect(zero.estimatedMonthlyTakeHome).toBe(0);

    const hcol = estimateMonthlyTakeHome(100000, 'HCOL', 1);
    const lcol = estimateMonthlyTakeHome(100000, 'LCOL', 1);
    expect(hcol.estimatedMonthlyTakeHome).toBeGreaterThan(4500);
    expect(lcol.estimatedMonthlyTakeHome).toBeGreaterThan(hcol.estimatedMonthlyTakeHome);
  });
});
