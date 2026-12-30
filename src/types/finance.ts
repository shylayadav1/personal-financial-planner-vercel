export type GeoTier = 'HCOL' | 'MCOL' | 'LCOL';

export type AssetCategory =
  | 'cash'
  | 'retirement_401k'
  | 'retirement_ira'
  | 'brokerage'
  | 'property'
  | 'other';

export type LiabilityCategory =
  | 'credit_card'
  | 'student_loan'
  | 'auto'
  | 'mortgage'
  | 'other';

export type BranchStrategyId =
  | 'steady_foundation'
  | 'tax_advantaged'
  | 'debt_velocity'
  | 'property_path'
  | 'growth_accelerator';

export type MarketRegime = 'bear' | 'base' | 'bull';

export interface CashflowInput {
  annualGrossIncome: number;
  netMonthlyIncome: number;
  autoEstimateTakeHome: boolean;
  monthlyEssentialExpenses: number;
  monthlyDiscretionaryExpenses: number;
  employerMatchPct: number;
}

export interface AssetItem {
  id: string;
  name: string;
  category: AssetCategory;
  balance: number;
  annualReturnPct: number;
  monthlyContribution: number;
  isLiquid: boolean;
}

export interface LiabilityItem {
  id: string;
  name: string;
  category: LiabilityCategory;
  balance: number;
  aprPct: number;
  monthlyPayment: number;
}

export interface RiskProfileInput {
  age: number;
  horizonYears: number;
  cashNeedHorizon: 'soon_1_2yr' | 'medium_3_5yr' | 'long_5plus';
  incomeStability: 'high' | 'moderate' | 'variable';
  householdEarners: 1 | 2;
  dependentsCount: number;
  upcomingObligations5Yr: number;
  geoTier: GeoTier;
  housingStatus: 'rent' | 'own' | 'planning_to_buy';
  geoMobility: 'flexible' | 'anchored';
  subjectiveTolerance: 1 | 2 | 3 | 4 | 5;
}

export type GoalMetric =
  | 'net_worth'
  | 'liquid_assets'
  | 'invested_portfolio'
  | 'debt_free';

export interface FinancialGoal {
  title: string;
  metric: GoalMetric;
  targetAmount: number;
  targetYears: 1 | 2 | 3 | 4 | 5;
}

export interface BranchSubChoices {
  propertyTiming: 'early_yr2' | 'later_yr4';
  retirementTaxType: 'traditional' | 'roth';
  debtAprThreshold: 4 | 8;
  bufferTargetMode: 'standard' | 'extra_safe';
  equityTilt: 'balanced_80' | 'all_equity_100';
}

export interface SimulationLevers {
  strategy: BranchStrategyId;
  extraMonthlySavings: number;
  annualIncomeGrowthPct: number;
  marketRegime: MarketRegime;
  crashStressTest: boolean;
  inflationRatePct: number;
  showRealDollars: boolean;
  propertyTargetPrice: number;
  propertyPurchaseMonth: number;
  subChoices: BranchSubChoices;
}

export interface UserFinancialPlan {
  id: string;
  name: string;
  description: string;
  updatedAt: string;
  cashflow: CashflowInput;
  assets: AssetItem[];
  liabilities: LiabilityItem[];
  riskProfile: RiskProfileInput;
  goal: FinancialGoal;
  levers: SimulationLevers;
}

export type RiskPosture =
  | 'Conservative'
  | 'Moderate-Conservative'
  | 'Balanced'
  | 'Growth'
  | 'Aggressive Growth';

export interface RiskProfileAssessment {
  capacityScore: number;
  toleranceScore: number;
  compositeScore: number;
  posture: RiskPosture;
  recommendedEmergencyMonths: number;
  recommendedEmergencyAmount: number;
  currentEmergencyMonths: number;
  emergencyGap: number;
  targetEquitiesPct: number;
  targetFixedCashPct: number;
  summary: string;
  constraints: string[];
}

export interface MonthlyAuditDetail {
  takeHomeIncome: number;
  livingExpenses: number;
  scheduledDebtPayment: number;
  interestAccrued: number;
  extraDebtPayoff: number;
  cashContribution: number;
  k401Contribution: number;
  employerMatchAdded: number;
  iraContribution: number;
  brokerageContribution: number;
  effectiveRatesPct: {
    cash: number;
    k401: number;
    ira: number;
    brokerage: number;
    property: number;
  };
  deflator: number;
  crashShockApplied: boolean;
}

export interface MonthlySnapshot {
  month: number;
  yearLabel: string;
  cash: number;
  retirement: number;
  brokerage: number;
  property: number;
  otherAssets: number;
  totalAssets: number;
  totalLiabilities: number;
  nonMortgageDebt: number;
  netWorth: number;
  liquidNetWorth: number;
  investedPortfolio: number;
  cumulativeContributions: number;
  cumulativeEmployerMatch: number;
  cumulativeInterestPaid: number;
  monthlySurplusUsed: number;
  boughtProperty: boolean;
  audit?: MonthlyAuditDetail;
}

export interface SimulationResult {
  strategy: BranchStrategyId;
  snapshots: MonthlySnapshot[];
  year0: MonthlySnapshot;
  year1: MonthlySnapshot;
  year3: MonthlySnapshot;
  year5: MonthlySnapshot;
  netWorthDelta5Yr: number;
  totalInterestPaid5Yr: number;
  totalEmployerMatch5Yr: number;
  totalContributions5Yr: number;
}

export type GoalStatus = 'ahead' | 'on_track' | 'slightly_behind' | 'at_risk';

export interface WaterfallStep {
  id: string;
  label: string;
  monthlyAmount: number;
  status: 'funded' | 'partial' | 'unfunded' | 'not_needed';
  note: string;
}

export interface GoalEvaluation {
  status: GoalStatus;
  projectedValueAtTarget: number;
  targetValue: number;
  shortfallOrSurplus: number;
  currentMonthlyCapacity: number;
  requiredMonthlyInvestment: number;
  requiredAnnualInvestment: number;
  monthlyDeltaNeeded: number;
  projectedCompletionMonth: number | null;
  summary: string;
  waterfall: WaterfallStep[];
}

export interface OpportunityLever {
  id: string;
  title: string;
  description: string;
  fiveYearNetWorthLift: number;
  actionLabel: string;
  category: 'tax' | 'debt' | 'yield' | 'savings';
}

export interface RiskWarning {
  id: string;
  severity: 'high' | 'medium' | 'low';
  title: string;
  detail: string;
  mitigation: string;
}

export interface TreeRootNode {
  id: string;
  title: string;
  metricValue: string;
  subtitle: string;
  status: 'healthy' | 'caution' | 'strained';
  detail: string;
}

export interface BranchSubFork {
  choiceKey: keyof BranchSubChoices;
  questionLabel: string;
  optionA: {
    value: string | number;
    label: string;
    year5NetWorth: number;
    note: string;
  };
  optionB: {
    value: string | number;
    label: string;
    year5NetWorth: number;
    note: string;
  };
}

export interface TreeBranchNode {
  id: BranchStrategyId;
  name: string;
  tagline: string;
  summary: string;
  recommended: boolean;
  goalMet: boolean;
  riskWarningCount: number;
  topWarning: string | null;
  actionHighlights: string[];
  cautions: string[];
  baseResult: SimulationResult;
  bearYear5NetWorth: number;
  bullYear5NetWorth: number;
  subFork: BranchSubFork;
}

export interface FinancialTreeData {
  roots: TreeRootNode[];
  trunkNetWorth: number;
  trunkMonthlySurplus: number;
  trunkSavingsRatePct: number;
  branches: TreeBranchNode[];
}
