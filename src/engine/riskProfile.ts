import { estimateMonthlyTakeHome } from './taxEstimator';
import type {
  AssetItem,
  CashflowInput,
  GeoTier,
  LiabilityItem,
  RiskPosture,
  RiskProfileAssessment,
  RiskProfileInput,
} from '../types/finance';

export const GEO_TIER_INFO: Record<
  GeoTier,
  { label: string; shortLabel: string; defaultHomePrice: number; colMultiplier: number; description: string }
> = {
  HCOL: {
    label: 'High-Cost Metro (NYC, SF, Seattle, Boston)',
    shortLabel: 'HCOL',
    defaultHomePrice: 750000,
    colMultiplier: 1.25,
    description: 'Higher rent and entry home prices call for a larger cash safety net.',
  },
  MCOL: {
    label: 'Mid-Cost Metro (Austin, Denver, Chicago, Atlanta)',
    shortLabel: 'MCOL',
    defaultHomePrice: 460000,
    colMultiplier: 1.0,
    description: 'Balanced living expenses and moderate taxes.',
  },
  LCOL: {
    label: 'Low-Cost City / Remote-Flexible',
    shortLabel: 'LCOL',
    defaultHomePrice: 310000,
    colMultiplier: 0.85,
    description: 'Lower fixed costs leave more room to invest early.',
  },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function resolveMonthlyTakeHome(
  cashflow: CashflowInput,
  risk: Pick<RiskProfileInput, 'geoTier' | 'householdEarners'>,
): number {
  if (cashflow.autoEstimateTakeHome) {
    return estimateMonthlyTakeHome(
      cashflow.annualGrossIncome,
      risk.geoTier,
      risk.householdEarners,
    ).estimatedMonthlyTakeHome;
  }
  return Math.max(0, cashflow.netMonthlyIncome);
}

export function scoreRiskProfile(
  risk: RiskProfileInput,
  cashflow: CashflowInput,
  assets: AssetItem[],
  liabilities: LiabilityItem[],
): RiskProfileAssessment {
  const totalEssential = Math.max(1, cashflow.monthlyEssentialExpenses);
  const netMonthly = resolveMonthlyTakeHome(cashflow, risk);
  const liquidCash = assets
    .filter((a) => a.category === 'cash' || (a.isLiquid && a.category === 'other'))
    .reduce((sum, a) => sum + Math.max(0, a.balance), 0);

  const totalDebtPayments = liabilities.reduce((sum, l) => sum + Math.max(0, l.monthlyPayment), 0);
  const highAprDebt = liabilities
    .filter((l) => l.aprPct >= 8)
    .reduce((sum, l) => sum + Math.max(0, l.balance), 0);

  // Recommended emergency fund months: base 3 + stability + earners + dependents + geo
  let emergencyMonths = 3;
  if (risk.incomeStability === 'moderate') emergencyMonths += 1.5;
  if (risk.incomeStability === 'variable') emergencyMonths += 3;
  if (risk.householdEarners === 1) emergencyMonths += 1.5;
  if (risk.dependentsCount > 0) emergencyMonths += Math.min(2.5, risk.dependentsCount * 1);
  if (risk.geoTier === 'HCOL') emergencyMonths += 1;
  if (risk.geoMobility === 'anchored' && risk.geoTier === 'HCOL') emergencyMonths += 0.5;
  emergencyMonths = clamp(Math.round(emergencyMonths * 2) / 2, 3, 9);

  const monthlyBaselineBurn = totalEssential + totalDebtPayments;
  const recommendedEmergencyAmount = Math.round(
    monthlyBaselineBurn * emergencyMonths + Math.min(risk.upcomingObligations5Yr * 0.25, monthlyBaselineBurn * 2),
  );
  const currentEmergencyMonths = monthlyBaselineBurn > 0 ? liquidCash / monthlyBaselineBurn : 0;
  const emergencyGap = Math.max(0, recommendedEmergencyAmount - liquidCash);

  // Capacity Score (0 - 100)
  let capacity = 68;
  if (risk.age <= 32) capacity += 14;
  else if (risk.age <= 42) capacity += 8;
  else if (risk.age <= 52) capacity -= 2;
  else capacity -= 16;

  if (risk.cashNeedHorizon === 'long_5plus') capacity += 10;
  else if (risk.cashNeedHorizon === 'soon_1_2yr') capacity -= 14;
  else capacity -= 3;

  if (risk.incomeStability === 'high') capacity += 8;
  else if (risk.incomeStability === 'moderate') capacity -= 4;
  else capacity -= 16;

  if (risk.householdEarners === 2) capacity += 8;
  else capacity -= 5;

  capacity -= Math.min(20, risk.dependentsCount * 7);
  if (netMonthly > 0 && risk.upcomingObligations5Yr > netMonthly * 4) {
    capacity -= 10;
  }

  if (risk.geoTier === 'HCOL' && risk.housingStatus === 'planning_to_buy') capacity -= 10;
  else if (risk.geoTier === 'LCOL') capacity += 5;

  if (risk.geoMobility === 'anchored') capacity -= 4;
  if (currentEmergencyMonths < 2) capacity -= 14;
  else if (currentEmergencyMonths >= emergencyMonths) capacity += 8;

  if (netMonthly > 0 && highAprDebt > netMonthly * 2) capacity -= 12;

  const capacityScore = clamp(Math.round(capacity), 10, 98);
  const toleranceScore = clamp(Math.round((risk.subjectiveTolerance - 1) * 20 + 15), 15, 95);

  const compositeScore = Math.round(
    capacityScore < toleranceScore
      ? capacityScore * 0.72 + toleranceScore * 0.28
      : capacityScore * 0.55 + toleranceScore * 0.45,
  );

  let posture: RiskPosture = 'Balanced';
  let targetEquitiesPct = 65;
  if (compositeScore < 32) {
    posture = 'Conservative';
    targetEquitiesPct = 35;
  } else if (compositeScore < 48) {
    posture = 'Moderate-Conservative';
    targetEquitiesPct = 50;
  } else if (compositeScore < 65) {
    posture = 'Balanced';
    targetEquitiesPct = 68;
  } else if (compositeScore < 80) {
    posture = 'Growth';
    targetEquitiesPct = 80;
  } else {
    posture = 'Aggressive Growth';
    targetEquitiesPct = 90;
  }

  const targetFixedCashPct = 100 - targetEquitiesPct;

  const constraints: string[] = [];
  if (emergencyGap > 0) {
    constraints.push(
      `Build a ${emergencyMonths}-month cash cushion first (${Math.round(currentEmergencyMonths * 10) / 10} mo saved; $${Math.round(emergencyGap).toLocaleString()} to go).`,
    );
  }
  if (risk.dependentsCount > 0) {
    constraints.push(
      `Supporting ${risk.dependentsCount} dependent${risk.dependentsCount > 1 ? 's' : ''} means keeping more accessible cash.`,
    );
  }
  if (risk.geoTier === 'HCOL') {
    constraints.push(
      'Living in a high-cost city raises fixed expenses—avoid putting near-term rent or house cash into volatile stocks.',
    );
  }
  if (risk.cashNeedHorizon === 'soon_1_2yr') {
    constraints.push(
      'Because you may need cash in 1–2 years, protect that bucket in high-yield savings instead of stocks.',
    );
  }
  if (risk.incomeStability === 'variable') {
    constraints.push(
      'Variable income calls for at least 6 months of basic expenses in high-yield savings.',
    );
  }
  if (constraints.length === 0) {
    constraints.push('Steady cash flow and healthy reserves give you room to invest for long-term growth.');
  }

  const summary = `${posture} fit (${targetEquitiesPct}% stocks / ${targetFixedCashPct}% cash & bonds), anchored by a ${emergencyMonths}-month safety buffer.`;

  return {
    capacityScore,
    toleranceScore,
    compositeScore,
    posture,
    recommendedEmergencyMonths: emergencyMonths,
    recommendedEmergencyAmount,
    currentEmergencyMonths,
    emergencyGap,
    targetEquitiesPct,
    targetFixedCashPct,
    summary,
    constraints,
  };
}
