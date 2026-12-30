import { describe, expect, it } from 'vitest';
import { STARTER_PRESETS } from '../../data/presets';
import { evaluateGoal } from '../goalPlanner';
import { simulateFiveYears } from '../simulator';

describe('evaluateGoal', () => {
  it('computes requiredMonthlyInvestment that hits the target net worth within tight tolerance', () => {
    const plan = structuredClone(STARTER_PRESETS[0]);
    plan.goal = {
      title: 'Test $300k Net Worth',
      metric: 'net_worth',
      targetAmount: 300000,
      targetYears: 5,
    };

    const evaluation = evaluateGoal(plan);
    const deltaExtra = evaluation.requiredMonthlyInvestment - evaluation.currentMonthlyCapacity;
    const simAtRequired = simulateFiveYears(plan, {
      extraMonthlySavings: plan.levers.extraMonthlySavings + deltaExtra,
    });

    expect(simAtRequired.year5.netWorth).toBeGreaterThanOrEqual(plan.goal.targetAmount - 500);
    expect(evaluation.requiredAnnualInvestment).toBe(evaluation.requiredMonthlyInvestment * 12);
    expect(evaluation.waterfall.length).toBeGreaterThanOrEqual(4);
  });
});
