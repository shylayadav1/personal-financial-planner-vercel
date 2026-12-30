import { resolveMonthlyTakeHome, scoreRiskProfile } from './riskProfile';
import { getBaselineMonthlySurplus, simulateFiveYears } from './simulator';
import type {
  OpportunityLever,
  RiskWarning,
  UserFinancialPlan,
} from '../types/finance';

export function analyzeOpportunitiesAndRisks(plan: UserFinancialPlan): {
  opportunities: OpportunityLever[];
  warnings: RiskWarning[];
} {
  const baseSim = simulateFiveYears(plan);
  const risk = scoreRiskProfile(plan.riskProfile, plan.cashflow, plan.assets, plan.liabilities);
  const { investableSurplus } = getBaselineMonthlySurplus(plan);
  const netMonthly = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);
  const opportunities: OpportunityLever[] = [];
  const warnings: RiskWarning[] = [];

  // 1. +$300/mo savings / expense optimization counterfactual
  const plus300Sim = simulateFiveYears(plan, {
    extraMonthlySavings: plan.levers.extraMonthlySavings + 300,
  });
  opportunities.push({
    id: 'boost-300',
    title: 'Save or Earn +$300/mo More',
    description:
      'Channeling $300/mo from discretionary spending or side income straight into your plan.',
    fiveYearNetWorthLift: Math.max(0, plus300Sim.year5.netWorth - baseSim.year5.netWorth),
    actionLabel: 'Test +$300/mo in simulator',
    category: 'savings',
  });

  // 2. Employer 401(k) match capture check
  const maxMonthlyMatch = (plan.cashflow.annualGrossIncome / 12) * (plan.cashflow.employerMatchPct / 100);
  if (maxMonthlyMatch > 0 && plan.levers.strategy === 'debt_velocity') {
    const taxAdvSim = simulateFiveYears(plan, { strategy: 'tax_advantaged' });
    const diff = taxAdvSim.totalEmployerMatch5Yr - baseSim.totalEmployerMatch5Yr;
    if (diff > 500) {
      opportunities.push({
        id: 'capture-match',
        title: 'Grab Your Full Free 401(k) Match',
        description: `Your employer adds $${Math.round(maxMonthlyMatch).toLocaleString()}/mo in free money when you contribute enough to qualify.`,
        fiveYearNetWorthLift: Math.round(diff),
        actionLabel: 'Switch to Tax-Advantaged',
        category: 'tax',
      });
    }
  } else if (maxMonthlyMatch <= 0) {
    opportunities.push({
      id: 'check-match',
      title: 'Check If Your Job Offers a 401(k) Match',
      description:
        'A typical 4% employer match is an instant 100% return on those dollars every paycheck.',
      fiveYearNetWorthLift: Math.round(plan.cashflow.annualGrossIncome * 0.04 * 5.7),
      actionLabel: 'Update match % in Details',
      category: 'tax',
    });
  }

  // 3. Idle low-yield cash optimization
  const lowYieldCash = plan.assets
    .filter((a) => a.category === 'cash' && a.annualReturnPct < 3.0)
    .reduce((s, a) => s + a.balance, 0);
  if (lowYieldCash >= 3000) {
    const upgradedAssets = plan.assets.map((a) =>
      a.category === 'cash' && a.annualReturnPct < 3.0 ? { ...a, annualReturnPct: 4.1 } : a,
    );
    const hysaSim = simulateFiveYears({ ...plan, assets: upgradedAssets });
    const lift = Math.max(0, hysaSim.year5.netWorth - baseSim.year5.netWorth);
    if (lift > 200) {
      opportunities.push({
        id: 'move-to-hysa',
        title: 'Move Idle Cash to a 4.1% High-Yield Savings Account',
        description: `$${Math.round(lowYieldCash).toLocaleString()} is sitting below 3% interest. A HYSA keeps it 100% accessible while earning real interest.`,
        fiveYearNetWorthLift: lift,
        actionLabel: 'Upgrade cash yield to 4.1%',
        category: 'yield',
      });
    }
  }

  // 4. High-APR debt avalanche counterfactual
  const highAprDebts = plan.liabilities.filter((l) => l.balance > 0 && l.aprPct >= 8);
  if (highAprDebts.length > 0 && plan.levers.strategy !== 'debt_velocity') {
    const debtSim = simulateFiveYears(plan, { strategy: 'debt_velocity' });
    const interestSaved = Math.max(0, baseSim.totalInterestPaid5Yr - debtSim.totalInterestPaid5Yr);
    if (interestSaved > 300) {
      opportunities.push({
        id: 'avalanche-debt',
        title: 'Pay Off High-Interest Debt First',
        description: `Clearing ${highAprDebts[0].aprPct}% APR debt gives a guaranteed, tax-free return by stopping interest from compounding.`,
        fiveYearNetWorthLift: Math.round(interestSaved),
        actionLabel: 'Try Debt-Free Velocity',
        category: 'debt',
      });
    }
  }

  // 5. Annual contribution escalation (+3.5% income growth)
  if (plan.levers.annualIncomeGrowthPct < 3) {
    const growthSim = simulateFiveYears(plan, { annualIncomeGrowthPct: 3.5 });
    const lift = Math.max(0, growthSim.year5.netWorth - baseSim.year5.netWorth);
    if (lift > 1000) {
      opportunities.push({
        id: 'auto-escalate',
        title: 'Invest Future Raises (+3.5%/yr Growth)',
        description:
          'Directing annual pay bumps into investments keeps lifestyle creep from eating your raises.',
        fiveYearNetWorthLift: lift,
        actionLabel: 'Model +3.5% annual growth',
        category: 'savings',
      });
    }
  }

  // --- RISK WARNINGS ---
  if (investableSurplus + plan.levers.extraMonthlySavings < 0) {
    warnings.push({
      id: 'negative-cashflow',
      severity: 'high',
      title: 'Spending Exceeds Monthly Take-Home Pay',
      detail: `Your bills and minimum debt payments are $${Math.abs(Math.round(investableSurplus + plan.levers.extraMonthlySavings)).toLocaleString()}/mo higher than take-home pay.`,
      mitigation: 'Trim discretionary costs or lower debt payments before putting money into investments.',
    });
  }

  if (risk.emergencyGap > 0) {
    warnings.push({
      id: 'thin-buffer',
      severity: risk.currentEmergencyMonths < 2 ? 'high' : 'medium',
      title: 'Emergency Cushion Below Safe Target',
      detail: `You have ${risk.currentEmergencyMonths.toFixed(1)} months of expenses saved vs. ${risk.recommendedEmergencyMonths} months recommended for your ${plan.riskProfile.geoTier} costs and job profile.`,
      mitigation: `Save the next $${Math.round(risk.emergencyGap).toLocaleString()} into a High-Yield Savings Account before locking money away.`,
    });
  }

  if (highAprDebts.length > 0) {
    const maxApr = Math.max(...highAprDebts.map((d) => d.aprPct));
    const totalHigh = highAprDebts.reduce((s, d) => s + d.balance, 0);
    warnings.push({
      id: 'high-apr-drag',
      severity: maxApr >= 15 ? 'high' : 'medium',
      title: `Expensive Debt Drag (${maxApr}% APR)`,
      detail: `$${Math.round(totalHigh).toLocaleString()} in high-interest debt costs more than investments usually earn.`,
      mitigation: 'Focus surplus on clearing >8% APR balances right after getting your employer match.',
    });
  }

  if (
    (plan.riskProfile.housingStatus === 'planning_to_buy' || plan.goal.targetYears <= 3) &&
    plan.levers.strategy === 'tax_advantaged'
  ) {
    warnings.push({
      id: 'retirement-lockup',
      severity: 'medium',
      title: 'Don’t Lock Near-Term Cash in a 401(k)',
      detail:
        'Money put into a 401(k) generally faces taxes + a 10% penalty if withdrawn before age 59½.',
      mitigation: 'Contribute enough for your employer match, then keep 1–3 year goal cash in HYSA or T-Bills.',
    });
  }

  if (plan.levers.strategy === 'property_path' || plan.riskProfile.housingStatus === 'planning_to_buy') {
    const price = plan.levers.propertyTargetPrice || 450000;
    const estMonthlyPITI = price * 0.8 * 0.0062 + (price * 0.015) / 12;
    if (netMonthly > 0 && estMonthlyPITI > netMonthly * 0.4) {
      warnings.push({
        id: 'housing-stretch',
        severity: 'high',
        title: `Home Payment Would Stretch Your ${plan.riskProfile.geoTier} Budget`,
        detail: `Estimated mortgage, taxes, and upkeep (~$${Math.round(estMonthlyPITI).toLocaleString()}/mo) would eat over 40% of take-home pay.`,
        mitigation: 'Aim for Year 4 instead of Year 2, target a lower home price, or keep renting & investing.',
      });
    } else {
      warnings.push({
        id: 'property-hidden-costs',
        severity: 'low',
        title: 'Remember Hidden Home Buying Costs',
        detail:
          'Closing fees (~3%), selling fees (~6%), property taxes, and 1–2%/yr repairs reduce 5-year returns if you move early.',
        mitigation: 'Only buy if you expect to stay put 5+ years with a healthy cash cushion left over.',
      });
    }
  }

  if (plan.levers.strategy === 'growth_accelerator' && risk.capacityScore < 55) {
    warnings.push({
      id: 'capacity-mismatch',
      severity: 'high',
      title: 'Higher Risk Than Your Current Cushion Supports',
      detail: `If stocks drop 20–30%, your current emergency savings may not cover unexpected bills without selling at a loss.`,
      mitigation: 'Consider Steady Foundation until your emergency savings and debts stabilize.',
    });
  }

  opportunities.sort((a, b) => b.fiveYearNetWorthLift - a.fiveYearNetWorthLift);
  return { opportunities, warnings };
}
