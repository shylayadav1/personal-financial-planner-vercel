import { evaluateGoal } from './goalPlanner';
import { analyzeOpportunitiesAndRisks } from './recommendations';
import { resolveMonthlyTakeHome, scoreRiskProfile } from './riskProfile';
import { getBaselineMonthlySurplus, simulateFiveYears } from './simulator';
import type {
  BranchStrategyId,
  BranchSubFork,
  FinancialTreeData,
  TreeBranchNode,
  TreeRootNode,
  UserFinancialPlan,
} from '../types/finance';

interface StrategyMeta {
  id: BranchStrategyId;
  name: string;
  tagline: string;
  summary: string;
  actionHighlights: string[];
  cautions: string[];
}

const STRATEGY_CATALOG: StrategyMeta[] = [
  {
    id: 'steady_foundation',
    name: 'Steady Foundation',
    tagline: 'Safety cushion first, balanced investing',
    summary:
      'Gets your free employer 401(k) match, fills your emergency savings cushion, clears >8% APR debt, and invests the rest evenly.',
    actionHighlights: [
      'Finish your emergency cash cushion first',
      'Capture 100% of your employer 401(k) match',
      'Grow both retirement and accessible investments',
    ],
    cautions: [
      'Slightly slower upside if you already have a full emergency fund',
      'Make sure cash sits in a 4%+ High-Yield Savings Account',
    ],
  },
  {
    id: 'tax_advantaged',
    name: 'Tax-Advantaged Growth',
    tagline: 'Use 401(k) & IRA tax shelters',
    summary:
      'Keeps a 3-month cash floor, then prioritizes 401(k) and Roth/Traditional IRA limits to shelter growth from annual taxes.',
    actionHighlights: [
      'Max out tax-advantaged 401(k) and IRA space',
      'Lower today’s taxable income or grow tax-free',
      'Send remaining surplus to liquid index funds',
    ],
    cautions: [
      'Retirement cash is generally locked until age 59½ without penalty',
      'Avoid over-locking money if buying a home within 3 years',
    ],
  },
  {
    id: 'debt_velocity',
    name: 'Debt-Free Velocity',
    tagline: 'Crush high-APR loans, then invest',
    summary:
      'Captures employer match and a 2-month starter cushion, then attacks high-interest debt so freed-up payments supercharge investing.',
    actionHighlights: [
      'Pay off expensive loans in highest-interest order',
      'Eliminate monthly debt payments permanently',
      'Snowball freed cash straight into index funds',
    ],
    cautions: [
      'Slower brokerage growth while loans are being cleared',
      'Never give up your free 401(k) match to pay low-APR (<5%) loans',
    ],
  },
  {
    id: 'property_path',
    name: 'Property & Home Path',
    tagline: 'Save down payment → build equity',
    summary:
      'Keeps down-payment cash safe in High-Yield Savings, models closing costs and a 30-year mortgage, and tracks home equity over 5 years.',
    actionHighlights: [
      'Protect house cash from stock market dips',
      'Account for ~3% closing costs and mortgage payments',
      'Build real-estate equity alongside retirement',
    ],
    cautions: [
      'Buying & selling within 4–5 years loses ~9% to transaction fees',
      'Budget ~1.5%/yr of home value for repairs, taxes, and insurance',
    ],
  },
  {
    id: 'growth_accelerator',
    name: 'Growth Accelerator',
    tagline: 'Maximum accessible stock upside',
    summary:
      'Keeps a lean cash floor and channels surplus heavily into accessible stock index funds for maximum 5-year flexibility and upside.',
    actionHighlights: [
      'Stay flexible with liquid stock/ETF investments',
      'Highest upside potential in strong markets',
      'Pair with automatic savings increases on raises',
    ],
    cautions: [
      'Wide Bear-to-Bull swings: a -20% drop can delay 3–5 yr plans',
      'Avoid if job income is unstable or you have dependents',
    ],
  },
];

function buildSubFork(plan: UserFinancialPlan, strategy: BranchStrategyId): BranchSubFork {
  const mkPlan = (patch: Partial<UserFinancialPlan['levers']['subChoices']>): UserFinancialPlan => ({
    ...plan,
    levers: {
      ...plan.levers,
      strategy,
      subChoices: { ...plan.levers.subChoices, ...patch },
    },
  });

  if (strategy === 'property_path') {
    const yr2 = simulateFiveYears(mkPlan({ propertyTiming: 'early_yr2' }));
    const yr4 = simulateFiveYears(mkPlan({ propertyTiming: 'later_yr4' }));
    return {
      choiceKey: 'propertyTiming',
      questionLabel: 'When should we model buying?',
      optionA: {
        value: 'early_yr2',
        label: 'Buy in Year 2',
        year5NetWorth: yr2.year5.netWorth,
        note: yr2.year5.boughtProperty ? 'Earlier equity, tighter cash early on' : 'Needs larger down payment',
      },
      optionB: {
        value: 'later_yr4',
        label: 'Buy in Year 4',
        year5NetWorth: yr4.year5.netWorth,
        note: 'More time for cash & investments to compound first',
      },
    };
  }

  if (strategy === 'tax_advantaged') {
    const trad = simulateFiveYears(mkPlan({ retirementTaxType: 'traditional' }));
    const roth = simulateFiveYears(mkPlan({ retirementTaxType: 'roth' }));
    return {
      choiceKey: 'retirementTaxType',
      questionLabel: '401(k) tax treatment?',
      optionA: {
        value: 'traditional',
        label: 'Traditional (Pre-Tax)',
        year5NetWorth: trad.year5.netWorth,
        note: 'Lowers taxes now so each dollar buys more shares',
      },
      optionB: {
        value: 'roth',
        label: 'Roth (Tax-Free Later)',
        year5NetWorth: roth.year5.netWorth,
        note: '100% tax-free growth; great for early-career brackets',
      },
    };
  }

  if (strategy === 'debt_velocity') {
    const agg = simulateFiveYears(mkPlan({ debtAprThreshold: 4 }));
    const mod = simulateFiveYears(mkPlan({ debtAprThreshold: 8 }));
    return {
      choiceKey: 'debtAprThreshold',
      questionLabel: 'Which loans to pay off early?',
      optionA: {
        value: 4,
        label: 'All loans > 4% APR',
        year5NetWorth: agg.year5.netWorth,
        note: 'Fastest debt freedom and peace of mind',
      },
      optionB: {
        value: 8,
        label: 'Only > 8% APR',
        year5NetWorth: mod.year5.netWorth,
        note: 'Pay high-APR cards fast, invest alongside low-APR loans',
      },
    };
  }

  if (strategy === 'growth_accelerator') {
    const bal = simulateFiveYears(mkPlan({ equityTilt: 'balanced_80' }));
    const all = simulateFiveYears(mkPlan({ equityTilt: 'all_equity_100' }));
    return {
      choiceKey: 'equityTilt',
      questionLabel: 'Portfolio aggressiveness?',
      optionA: {
        value: 'balanced_80',
        label: '80% Stocks / 20% Safe',
        year5NetWorth: bal.year5.netWorth,
        note: 'Cushions downturns while compounding solidly',
      },
      optionB: {
        value: 'all_equity_100',
        label: '100% Stocks',
        year5NetWorth: all.year5.netWorth,
        note: 'Max upside, deeper drops in market crashes',
      },
    };
  }

  // steady_foundation
  const std = simulateFiveYears(mkPlan({ bufferTargetMode: 'standard' }));
  const extra = simulateFiveYears(mkPlan({ bufferTargetMode: 'extra_safe' }));
  return {
    choiceKey: 'bufferTargetMode',
    questionLabel: 'Emergency cash cushion size?',
    optionA: {
      value: 'standard',
      label: 'Standard Buffer',
      year5NetWorth: std.year5.netWorth,
      note: 'Risk-adjusted months, invests excess sooner',
    },
    optionB: {
      value: 'extra_safe',
      label: '+2 Months Extra Safe',
      year5NetWorth: extra.year5.netWorth,
      note: 'Extra sleep-well-at-night liquidity cushion',
    },
  };
}

export function buildFinancialTree(plan: UserFinancialPlan): FinancialTreeData {
  const risk = scoreRiskProfile(plan.riskProfile, plan.cashflow, plan.assets, plan.liabilities);
  const { investableSurplus, savingsRatePct } = getBaselineMonthlySurplus(plan);
  const netMonthly = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);
  const totalDebt = plan.liabilities.reduce((s, l) => s + Math.max(0, l.balance), 0);
  const nonMortDebt = plan.liabilities
    .filter((l) => l.category !== 'mortgage')
    .reduce((s, l) => s + Math.max(0, l.balance), 0);
  const weightedApr =
    totalDebt > 0
      ? plan.liabilities.reduce((s, l) => s + l.balance * l.aprPct, 0) / totalDebt
      : 0;
  const totalAssets = plan.assets.reduce((s, a) => s + Math.max(0, a.balance), 0);
  const currentNetWorth = Math.round(totalAssets - totalDebt);

  const roots: TreeRootNode[] = [
    {
      id: 'root-cashflow',
      title: 'Monthly Cash Flow',
      metricValue: `$${Math.round(investableSurplus + plan.levers.extraMonthlySavings).toLocaleString()}/mo`,
      subtitle: `${savingsRatePct}% savings rate`,
      status:
        investableSurplus <= 0
          ? 'strained'
          : savingsRatePct >= 20
            ? 'healthy'
            : 'caution',
      detail:
        investableSurplus > 0
          ? `Out of ~$${Math.round(netMonthly).toLocaleString()}/mo take-home pay, you have $${Math.round(investableSurplus).toLocaleString()}/mo left after bills and debt minimums.`
          : 'Monthly spending meets or exceeds take-home pay—reducing expenses or debt payments unlocks growth.',
    },
    {
      id: 'root-buffer',
      title: 'Safety Cushion',
      metricValue: `${risk.currentEmergencyMonths.toFixed(1)} / ${risk.recommendedEmergencyMonths} mo`,
      subtitle: risk.emergencyGap <= 0 ? 'Fully funded' : `$${Math.round(risk.emergencyGap).toLocaleString()} short`,
      status:
        risk.emergencyGap <= 0
          ? 'healthy'
          : risk.currentEmergencyMonths >= risk.recommendedEmergencyMonths * 0.5
            ? 'caution'
            : 'strained',
      detail: `Based on your ${plan.riskProfile.geoTier} city costs, job stability, and ${plan.riskProfile.dependentsCount} dependent(s), aim for ${risk.recommendedEmergencyMonths} months ($${risk.recommendedEmergencyAmount.toLocaleString()}) in cash.`,
    },
    {
      id: 'root-debt',
      title: 'Debt Load',
      metricValue: totalDebt > 0 ? `$${Math.round(totalDebt).toLocaleString()}` : '$0 Debt',
      subtitle: totalDebt > 0 ? `${weightedApr.toFixed(1)}% avg APR` : 'No debt drag',
      status:
        nonMortDebt <= 0
          ? 'healthy'
          : weightedApr >= 8
            ? 'strained'
            : 'caution',
      detail:
        totalDebt > 0
          ? `High-interest balances (>7.5% APR) work against your net worth every month until cleared.`
          : 'Zero debt means every dollar you save goes straight toward building wealth.',
    },
    {
      id: 'root-risk-geo',
      title: 'Life & Location Fit',
      metricValue: `${risk.posture}`,
      subtitle: `${plan.riskProfile.geoTier} · ${risk.targetEquitiesPct}% stocks`,
      status:
        risk.capacityScore >= 60
          ? 'healthy'
          : risk.capacityScore >= 40
            ? 'caution'
            : 'strained',
      detail: risk.constraints[0] ?? risk.summary,
    },
  ];

  const highAprTotal = plan.liabilities
    .filter((l) => l.aprPct >= 8)
    .reduce((s, l) => s + l.balance, 0);
  let recommendedId: BranchStrategyId = 'steady_foundation';
  if (netMonthly > 0 && highAprTotal > netMonthly * 1.5) {
    recommendedId = 'debt_velocity';
  } else if (plan.riskProfile.housingStatus === 'planning_to_buy') {
    recommendedId = 'property_path';
  } else if (risk.emergencyGap <= 0 && risk.capacityScore >= 68 && plan.goal.targetYears >= 4) {
    recommendedId = 'tax_advantaged';
  }

  const branches: TreeBranchNode[] = STRATEGY_CATALOG.map((meta) => {
    const branchPlan: UserFinancialPlan = {
      ...plan,
      levers: { ...plan.levers, strategy: meta.id },
    };
    const baseResult = simulateFiveYears(branchPlan);
    const bearResult = simulateFiveYears(branchPlan, { marketRegime: 'bear' });
    const bullResult = simulateFiveYears(branchPlan, { marketRegime: 'bull' });
    const goalEval = evaluateGoal(branchPlan);
    const { warnings } = analyzeOpportunitiesAndRisks(branchPlan);
    const subFork = buildSubFork(plan, meta.id);

    return {
      id: meta.id,
      name: meta.name,
      tagline: meta.tagline,
      summary: meta.summary,
      recommended: meta.id === recommendedId,
      goalMet: goalEval.status === 'ahead' || goalEval.status === 'on_track',
      riskWarningCount: warnings.filter((w) => w.severity !== 'low').length,
      topWarning: warnings[0]?.title ?? null,
      actionHighlights: meta.actionHighlights,
      cautions: meta.cautions,
      baseResult,
      bearYear5NetWorth: bearResult.year5.netWorth,
      bullYear5NetWorth: bullResult.year5.netWorth,
      subFork,
    };
  });

  return {
    roots,
    trunkNetWorth: currentNetWorth,
    trunkMonthlySurplus: Math.round(investableSurplus + plan.levers.extraMonthlySavings),
    trunkSavingsRatePct: savingsRatePct,
    branches,
  };
}
