import { describe, expect, it } from 'vitest';
import { STARTER_PRESETS } from '../../data/presets';
import { simulateFiveYears } from '../simulator';
import type { UserFinancialPlan } from '../../types/finance';

function clonePreset(index = 0): UserFinancialPlan {
  return structuredClone(STARTER_PRESETS[index]);
}

describe('simulateFiveYears', () => {
  it('computes exact arithmetic when returns, inflation, and match are zero', () => {
    const plan = clonePreset(0);
    plan.cashflow = {
      annualGrossIncome: 60000,
      netMonthlyIncome: 4000,
      autoEstimateTakeHome: false,
      monthlyEssentialExpenses: 2500,
      monthlyDiscretionaryExpenses: 500,
      employerMatchPct: 0,
    };
    plan.assets = [
      {
        id: 'c',
        name: 'Cash',
        category: 'cash',
        balance: 10000,
        annualReturnPct: 0,
        monthlyContribution: 0,
        isLiquid: true,
      },
      {
        id: 'ira',
        name: 'IRA (Cash sweep)',
        category: 'retirement_ira',
        balance: 1,
        annualReturnPct: 0,
        monthlyContribution: 0,
        isLiquid: false,
      },
      {
        id: 'brok',
        name: 'Brokerage (Cash sweep)',
        category: 'brokerage',
        balance: 1,
        annualReturnPct: 0,
        monthlyContribution: 0,
        isLiquid: true,
      },
    ];
    plan.liabilities = [];
    plan.levers = {
      ...plan.levers,
      strategy: 'steady_foundation',
      extraMonthlySavings: 0,
      annualIncomeGrowthPct: 0,
      inflationRatePct: 0,
      showRealDollars: false,
    };

    const res = simulateFiveYears(plan);
    // Zero return + zero match: $10,002 + 60 months * $1,000/mo = $70,002
    expect(res.year0.netWorth).toBe(10002);
    expect(res.year5.netWorth).toBe(70002);
  });

  it('credits employer 401(k) match and reduces debt faster under debt_velocity', () => {
    const debtPlan = clonePreset(2); // High APR credit cards + auto loan
    const steadyRes = simulateFiveYears(debtPlan, { strategy: 'steady_foundation' });
    const velocityRes = simulateFiveYears(debtPlan, { strategy: 'debt_velocity' });

    expect(steadyRes.totalEmployerMatch5Yr).toBeGreaterThan(0);
    expect(velocityRes.totalInterestPaid5Yr).toBeLessThan(steadyRes.totalInterestPaid5Yr);
  });

  it('deflates Year 5 net worth when showRealDollars is enabled', () => {
    const plan = clonePreset(0);
    const nominal = simulateFiveYears(plan, { showRealDollars: false, inflationRatePct: 3 });
    const real = simulateFiveYears(plan, { showRealDollars: true, inflationRatePct: 3 });

    expect(real.year5.netWorth).toBeLessThan(nominal.year5.netWorth);
    const ratio = real.year5.netWorth / nominal.year5.netWorth;
    const expectedDeflator = 1 / Math.pow(1.03, 5);
    expect(ratio).toBeCloseTo(expectedDeflator, 2);
  });

  it('applies an early drawdown when crashStressTest is enabled', () => {
    const plan = clonePreset(0);
    const calm = simulateFiveYears(plan, { crashStressTest: false });
    const crash = simulateFiveYears(plan, { crashStressTest: true });

    expect(crash.snapshots[18].netWorth).toBeLessThan(calm.snapshots[18].netWorth);
    expect(crash.year5.netWorth).toBeLessThan(calm.year5.netWorth);
  });
});
