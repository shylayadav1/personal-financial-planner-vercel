import { scoreRiskProfile } from './riskProfile';
import { getBaselineMonthlySurplus, simulateFiveYears } from './simulator';
import type {
  FinancialGoal,
  GoalEvaluation,
  GoalStatus,
  MonthlySnapshot,
  UserFinancialPlan,
  WaterfallStep,
} from '../types/finance';

function getMetricValue(snapshot: MonthlySnapshot, metric: FinancialGoal['metric']): number {
  switch (metric) {
    case 'net_worth':
      return snapshot.netWorth;
    case 'liquid_assets':
      return snapshot.liquidNetWorth;
    case 'invested_portfolio':
      return snapshot.investedPortfolio;
    case 'debt_free':
      return snapshot.nonMortgageDebt;
  }
}

export function evaluateGoal(plan: UserFinancialPlan): GoalEvaluation {
  const { goal } = plan;
  const targetMonth = Math.min(60, Math.max(12, goal.targetYears * 12));
  const baseSim = simulateFiveYears(plan);
  const { investableSurplus } = getBaselineMonthlySurplus(plan);
  const currentMonthlyCapacity = Math.max(0, investableSurplus + plan.levers.extraMonthlySavings);
  const risk = scoreRiskProfile(plan.riskProfile, plan.cashflow, plan.assets, plan.liabilities);

  const snapshotAtTarget = baseSim.snapshots[targetMonth] ?? baseSim.year5;
  const projectedValueAtTarget = getMetricValue(snapshotAtTarget, goal.metric);

  // Determine projected completion month
  let projectedCompletionMonth: number | null = null;
  for (const snap of baseSim.snapshots) {
    const val = getMetricValue(snap, goal.metric);
    const met = goal.metric === 'debt_free' ? val <= goal.targetAmount : val >= goal.targetAmount;
    if (met) {
      projectedCompletionMonth = snap.month;
      break;
    }
  }

  // Binary search on extraMonthlySavings to hit targetAmount at targetMonth
  let low = -Math.max(5000, currentMonthlyCapacity);
  let high = 30000;
  for (let i = 0; i < 32; i++) {
    const mid = (low + high) / 2;
    const sim = simulateFiveYears(plan, {
      extraMonthlySavings: plan.levers.extraMonthlySavings + mid,
    });
    const val = getMetricValue(sim.snapshots[targetMonth], goal.metric);
    const met = goal.metric === 'debt_free' ? val <= goal.targetAmount : val >= goal.targetAmount;
    if (met) {
      high = mid;
    } else {
      low = mid;
    }
  }

  const extraNeededPerMonth = Math.round(high);
  const requiredMonthlyInvestment = Math.max(0, Math.round(currentMonthlyCapacity + extraNeededPerMonth));
  const requiredAnnualInvestment = requiredMonthlyInvestment * 12;
  const monthlyDeltaNeeded = requiredMonthlyInvestment - Math.round(currentMonthlyCapacity);

  const shortfallOrSurplus =
    goal.metric === 'debt_free'
      ? Math.round(goal.targetAmount - projectedValueAtTarget)
      : Math.round(projectedValueAtTarget - goal.targetAmount);

  let status: GoalStatus;
  if (goal.metric === 'debt_free') {
    if (projectedValueAtTarget <= goal.targetAmount) {
      status = projectedCompletionMonth !== null && projectedCompletionMonth <= targetMonth - 6 ? 'ahead' : 'on_track';
    } else if (monthlyDeltaNeeded <= Math.max(250, currentMonthlyCapacity * 0.2)) {
      status = 'slightly_behind';
    } else {
      status = 'at_risk';
    }
  } else {
    const ratio = goal.targetAmount > 0 ? projectedValueAtTarget / goal.targetAmount : 1;
    if (ratio >= 1.08) status = 'ahead';
    else if (ratio >= 0.98) status = 'on_track';
    else if (ratio >= 0.82) status = 'slightly_behind';
    else status = 'at_risk';
  }

  // Next-Dollar Allocation Waterfall based on current monthly capacity
  let remaining = currentMonthlyCapacity;
  const waterfall: WaterfallStep[] = [];

  const maxMatch = (plan.cashflow.annualGrossIncome / 12) * (plan.cashflow.employerMatchPct / 100);
  if (maxMatch > 0) {
    const alloc = Math.min(remaining, maxMatch);
    remaining -= alloc;
    waterfall.push({
      id: 'match',
      label: '1. Capture Full 401(k) Match',
      monthlyAmount: Math.round(alloc),
      status: alloc >= maxMatch * 0.99 ? 'funded' : alloc > 0 ? 'partial' : 'unfunded',
      note: `100% immediate return up to $${Math.round(maxMatch).toLocaleString()}/mo.`,
    });
  }

  const emergencyGapMonthly = risk.emergencyGap > 0 ? Math.min(risk.emergencyGap / 6, remaining) : 0;
  waterfall.push({
    id: 'emergency',
    label: `${waterfall.length + 1}. Safety Buffer (${risk.recommendedEmergencyMonths} mo HYSA)`,
    monthlyAmount: Math.round(emergencyGapMonthly),
    status:
      risk.emergencyGap <= 0
        ? 'not_needed'
        : emergencyGapMonthly > 0
          ? emergencyGapMonthly >= risk.emergencyGap / 12
            ? 'funded'
            : 'partial'
          : 'unfunded',
    note:
      risk.emergencyGap <= 0
        ? 'Emergency fund target already met.'
        : `$${Math.round(risk.emergencyGap).toLocaleString()} gap remaining for your risk & geo profile.`,
  });
  remaining -= emergencyGapMonthly;

  const highAprDebt = plan.liabilities.filter((l) => l.balance > 0 && l.aprPct >= 7.5);
  const highAprTotal = highAprDebt.reduce((s, d) => s + d.balance, 0);
  const debtAlloc = highAprTotal > 0 ? Math.min(remaining * 0.65, highAprTotal / 12) : 0;
  remaining -= debtAlloc;
  waterfall.push({
    id: 'high-debt',
    label: `${waterfall.length + 1}. Pay Down >7.5% APR Debt`,
    monthlyAmount: Math.round(debtAlloc),
    status: highAprTotal <= 0 ? 'not_needed' : debtAlloc > 0 ? 'funded' : 'unfunded',
    note:
      highAprTotal <= 0
        ? 'No high-interest debt drag.'
        : `$${Math.round(highAprTotal).toLocaleString()} in high-APR debt compounding against you.`,
  });

  const iraAlloc = Math.min(remaining * 0.45, 7000 / 12);
  remaining -= iraAlloc;
  waterfall.push({
    id: 'tax-adv',
    label: `${waterfall.length + 1}. IRA / Additional 401(k)`,
    monthlyAmount: Math.round(iraAlloc),
    status: iraAlloc >= 250 ? 'funded' : iraAlloc > 0 ? 'partial' : 'unfunded',
    note: 'Tax-sheltered index compounding for long-term wealth.',
  });

  const taxableOrGoalAlloc = Math.max(0, remaining);
  waterfall.push({
    id: 'goal-bucket',
    label: `${waterfall.length + 1}. ${
      plan.riskProfile.housingStatus === 'planning_to_buy' || goal.targetYears <= 2
        ? 'Goal HYSA / Short-Term T-Bills'
        : 'Taxable Broad Index ETFs'
    }`,
    monthlyAmount: Math.round(taxableOrGoalAlloc),
    status: taxableOrGoalAlloc > 0 ? 'funded' : 'unfunded',
    note:
      plan.riskProfile.housingStatus === 'planning_to_buy' || goal.targetYears <= 2
        ? 'Keep near-term (<3 yr) goal funds liquid and protected from equity drawdowns.'
        : 'Flexible liquid compounding with zero early-withdrawal lockup.',
  });

  let summary: string;
  if (status === 'ahead') {
    summary = `Ahead of pace for "${goal.title}". Your current $${Math.round(currentMonthlyCapacity).toLocaleString()}/mo surplus exceeds the required $${requiredMonthlyInvestment.toLocaleString()}/mo.`;
  } else if (status === 'on_track') {
    summary = `On track for "${goal.title}". Staying near $${requiredMonthlyInvestment.toLocaleString()}/mo ($${requiredAnnualInvestment.toLocaleString()}/yr) keeps you on schedule.`;
  } else if (status === 'slightly_behind') {
    summary = `Slightly behind by $${Math.abs(monthlyDeltaNeeded).toLocaleString()}/mo. Reaching $${requiredMonthlyInvestment.toLocaleString()}/mo ($${requiredAnnualInvestment.toLocaleString()}/yr) closes the gap.`;
  } else {
    summary = `At risk: current capacity ($${Math.round(currentMonthlyCapacity).toLocaleString()}/mo) is $${Math.abs(monthlyDeltaNeeded).toLocaleString()}/mo below the $${requiredMonthlyInvestment.toLocaleString()}/mo needed. Consider boosting income, trimming fixed costs, or extending timeline.`;
  }

  return {
    status,
    projectedValueAtTarget,
    targetValue: goal.targetAmount,
    shortfallOrSurplus,
    currentMonthlyCapacity: Math.round(currentMonthlyCapacity),
    requiredMonthlyInvestment,
    requiredAnnualInvestment,
    monthlyDeltaNeeded,
    projectedCompletionMonth,
    summary,
    waterfall,
  };
}
