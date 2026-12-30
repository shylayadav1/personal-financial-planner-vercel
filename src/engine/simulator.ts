import { resolveMonthlyTakeHome, scoreRiskProfile } from './riskProfile';
import { estimateMonthlyTakeHome } from './taxEstimator';
import type {
  AssetItem,
  BranchStrategyId,
  LiabilityItem,
  MarketRegime,
  MonthlyAuditDetail,
  MonthlySnapshot,
  SimulationLevers,
  SimulationResult,
  UserFinancialPlan,
} from '../types/finance';

const IRS_ANNUAL_401K_LIMIT = 23500;
const IRS_ANNUAL_IRA_LIMIT = 7000;
const BROKERAGE_ANNUAL_TAX_DRAG_PCT = 0.55; // realistic dividend & turnover tax drag on taxable brokerage

const REGIME_EQUITY_OFFSET: Record<MarketRegime, number> = {
  bear: -2.5,
  base: 0,
  bull: 2.0,
};

function monthlyRate(annualPct: number): number {
  const r = annualPct / 100;
  if (r <= -0.99) return -0.05;
  return Math.pow(1 + r, 1 / 12) - 1;
}

function effectiveReturnPct(category: AssetItem['category'], basePct: number, regime: MarketRegime): number {
  if (category === 'cash') return Math.max(0, basePct);
  if (category === 'property') {
    const propOffset = regime === 'bear' ? -1.0 : regime === 'bull' ? 1.0 : 0;
    return basePct + propOffset;
  }
  if (basePct === 0 && regime === 'base') return 0;
  const taxDrag = category === 'brokerage' && basePct > 0 ? BROKERAGE_ANNUAL_TAX_DRAG_PCT : 0;
  return basePct + REGIME_EQUITY_OFFSET[regime] - taxDrag;
}

function computeMonthlyMortgagePI(principal: number, annualRatePct: number, years = 30): number {
  if (principal <= 0) return 0;
  const r = annualRatePct / 100 / 12;
  const n = years * 12;
  if (r === 0) return principal / n;
  return (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
}

export function getBaselineMonthlySurplus(plan: UserFinancialPlan): {
  netMonthlyIncome: number;
  totalExpenses: number;
  totalDebtMinimums: number;
  investableSurplus: number;
  savingsRatePct: number;
} {
  const netMonthlyIncome = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);
  const totalExpenses =
    Math.max(0, plan.cashflow.monthlyEssentialExpenses) +
    Math.max(0, plan.cashflow.monthlyDiscretionaryExpenses);
  const totalDebtMinimums = plan.liabilities.reduce((s, l) => s + Math.max(0, l.monthlyPayment), 0);
  const investableSurplus = netMonthlyIncome - totalExpenses - totalDebtMinimums;
  const savingsRatePct =
    netMonthlyIncome > 0
      ? Math.max(-100, Math.round((investableSurplus / netMonthlyIncome) * 1000) / 10)
      : 0;

  return {
    netMonthlyIncome,
    totalExpenses,
    totalDebtMinimums,
    investableSurplus,
    savingsRatePct,
  };
}

export function simulateFiveYears(
  plan: UserFinancialPlan,
  overrideLevers?: Partial<SimulationLevers>,
): SimulationResult {
  const levers: SimulationLevers = {
    ...plan.levers,
    ...overrideLevers,
    subChoices: {
      ...plan.levers.subChoices,
      ...overrideLevers?.subChoices,
    },
  };
  const strategy: BranchStrategyId = levers.strategy;
  const riskAssessment = scoreRiskProfile(
    plan.riskProfile,
    plan.cashflow,
    plan.assets,
    plan.liabilities,
  );
  const baseTakeHome = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);
  const taxEstimate = estimateMonthlyTakeHome(
    plan.cashflow.annualGrossIncome,
    plan.riskProfile.geoTier,
    plan.riskProfile.householdEarners,
  );
  const marginalTaxRate = Math.min(0.32, Math.max(0.12, taxEstimate.marginalFederalPct / 100));

  let cashBal = 0;
  let k401Bal = 0;
  let iraBal = 0;
  let brokerageBal = 0;
  let propertyBal = 0;
  let otherLiquidBal = 0;
  let otherIlliquidBal = 0;

  const bucketReturns = {
    cash: [] as { bal: number; rate: number }[],
    k401: [] as { bal: number; rate: number }[],
    ira: [] as { bal: number; rate: number }[],
    brokerage: [] as { bal: number; rate: number }[],
    property: [] as { bal: number; rate: number }[],
    otherLiquid: [] as { bal: number; rate: number }[],
    otherIlliquid: [] as { bal: number; rate: number }[],
  };

  for (const a of plan.assets) {
    const bal = Math.max(0, a.balance);
    const rate = effectiveReturnPct(a.category, a.annualReturnPct, levers.marketRegime);
    if (a.category === 'cash') {
      cashBal += bal;
      bucketReturns.cash.push({ bal, rate });
    } else if (a.category === 'retirement_401k') {
      k401Bal += bal;
      bucketReturns.k401.push({ bal, rate });
    } else if (a.category === 'retirement_ira') {
      iraBal += bal;
      bucketReturns.ira.push({ bal, rate });
    } else if (a.category === 'brokerage') {
      brokerageBal += bal;
      bucketReturns.brokerage.push({ bal, rate });
    } else if (a.category === 'property') {
      propertyBal += bal;
      bucketReturns.property.push({ bal, rate });
    } else if (a.isLiquid) {
      otherLiquidBal += bal;
      bucketReturns.otherLiquid.push({ bal, rate });
    } else {
      otherIlliquidBal += bal;
      bucketReturns.otherIlliquid.push({ bal, rate });
    }
  }

  const weightedRate = (items: { bal: number; rate: number }[], fallback: number): number => {
    const total = items.reduce((s, i) => s + i.bal, 0);
    if (total <= 0) return fallback;
    return items.reduce((s, i) => s + i.bal * i.rate, 0) / total;
  };

  const cashPct = weightedRate(bucketReturns.cash, 4.0);
  const k401Pct = weightedRate(bucketReturns.k401, effectiveReturnPct('retirement_401k', 7.5, levers.marketRegime));
  const iraPct = weightedRate(bucketReturns.ira, effectiveReturnPct('retirement_ira', 7.5, levers.marketRegime));
  const baseBrokerageDefault = strategy === 'growth_accelerator' ? 8.5 : 7.5;
  const brokeragePct = weightedRate(
    bucketReturns.brokerage,
    effectiveReturnPct('brokerage', baseBrokerageDefault, levers.marketRegime),
  );
  const propertyPct = weightedRate(bucketReturns.property, effectiveReturnPct('property', 3.5, levers.marketRegime));
  const otherLiquidPct = weightedRate(bucketReturns.otherLiquid, 4.0);
  const otherIlliquidPct = weightedRate(bucketReturns.otherIlliquid, 5.0);

  const debts: LiabilityItem[] = plan.liabilities.map((l) => ({
    ...l,
    balance: Math.max(0, l.balance),
    monthlyPayment: Math.max(0, l.monthlyPayment),
  }));

  let cumulativeContributions = 0;
  let cumulativeEmployerMatch = 0;
  let cumulativeInterestPaid = 0;
  let boughtProperty = false;

  const monthlyMatchEligibleSalary = Math.max(0, plan.cashflow.annualGrossIncome) / 12;
  const maxMonthlyMatch = monthlyMatchEligibleSalary * (Math.max(0, plan.cashflow.employerMatchPct) / 100);
  const monthly401kCap = IRS_ANNUAL_401K_LIMIT / 12;
  const monthlyIraCap = IRS_ANNUAL_IRA_LIMIT / 12;

  const targetPropertyPrice = Math.max(150000, levers.propertyTargetPrice || 450000);
  const targetDownPaymentPlusClosing = targetPropertyPrice * 0.23;
  const propertyPurchaseMonth =
    strategy === 'property_path'
      ? levers.subChoices.propertyTiming === 'early_yr2'
        ? 24
        : 48
      : Math.min(54, Math.max(12, levers.propertyPurchaseMonth || 30));

  const buildSnapshot = (
    month: number,
    monthlySurplusUsed: number,
    rawAudit: Omit<MonthlyAuditDetail, 'deflator'>,
  ): MonthlySnapshot => {
    const deflator =
      levers.showRealDollars && month > 0
        ? Math.pow(1 + Math.max(0, levers.inflationRatePct) / 100, month / 12)
        : 1;

    const cash = Math.round(cashBal / deflator);
    const retirement = Math.round((k401Bal + iraBal) / deflator);
    const brokerage = Math.round(brokerageBal / deflator);
    const property = Math.round(propertyBal / deflator);
    const otherAssets = Math.round((otherLiquidBal + otherIlliquidBal) / deflator);
    const totalAssets = cash + retirement + brokerage + property + otherAssets;

    const totalLiabilities = debts.reduce((s, d) => s + d.balance, 0);
    const roundedLiabilities = Math.round(totalLiabilities / deflator);
    const nonMortgageDebt = Math.round(
      debts
        .filter((d) => d.category !== 'mortgage')
        .reduce((s, d) => s + d.balance, 0) / deflator,
    );

    const netWorth = totalAssets - roundedLiabilities;
    const liquidNetWorth = cash + brokerage + Math.round(otherLiquidBal / deflator) - nonMortgageDebt;
    const investedPortfolio = retirement + brokerage;

    return {
      month,
      yearLabel: month === 0 ? 'Now' : `Yr ${(month / 12).toFixed(month % 12 === 0 ? 0 : 1)}`,
      cash,
      retirement,
      brokerage,
      property,
      otherAssets,
      totalAssets,
      totalLiabilities: roundedLiabilities,
      nonMortgageDebt,
      netWorth,
      liquidNetWorth,
      investedPortfolio,
      cumulativeContributions: Math.round(cumulativeContributions / deflator),
      cumulativeEmployerMatch: Math.round(cumulativeEmployerMatch / deflator),
      cumulativeInterestPaid: Math.round(cumulativeInterestPaid / deflator),
      monthlySurplusUsed: Math.round(monthlySurplusUsed / deflator),
      boughtProperty,
      audit: {
        takeHomeIncome: Math.round(rawAudit.takeHomeIncome / deflator),
        livingExpenses: Math.round(rawAudit.livingExpenses / deflator),
        scheduledDebtPayment: Math.round(rawAudit.scheduledDebtPayment / deflator),
        interestAccrued: Math.round(rawAudit.interestAccrued / deflator),
        extraDebtPayoff: Math.round(rawAudit.extraDebtPayoff / deflator),
        cashContribution: Math.round(rawAudit.cashContribution / deflator),
        k401Contribution: Math.round(rawAudit.k401Contribution / deflator),
        employerMatchAdded: Math.round(rawAudit.employerMatchAdded / deflator),
        iraContribution: Math.round(rawAudit.iraContribution / deflator),
        brokerageContribution: Math.round(rawAudit.brokerageContribution / deflator),
        effectiveRatesPct: rawAudit.effectiveRatesPct,
        deflator,
        crashShockApplied: rawAudit.crashShockApplied,
      },
    };
  };

  const baseRatesPct = {
    cash: Math.round(cashPct * 100) / 100,
    k401: Math.round(k401Pct * 100) / 100,
    ira: Math.round(iraPct * 100) / 100,
    brokerage:
      Math.round(
        (brokeragePct +
          (strategy === 'growth_accelerator'
            ? levers.subChoices.equityTilt === 'all_equity_100'
              ? 1.4
              : 0.6
            : 0)) *
          100,
      ) / 100,
    property: Math.round(propertyPct * 100) / 100,
  };

  const snapshots: MonthlySnapshot[] = [
    buildSnapshot(0, 0, {
      takeHomeIncome: 0,
      livingExpenses: 0,
      scheduledDebtPayment: 0,
      interestAccrued: 0,
      extraDebtPayoff: 0,
      cashContribution: 0,
      k401Contribution: 0,
      employerMatchAdded: 0,
      iraContribution: 0,
      brokerageContribution: 0,
      effectiveRatesPct: baseRatesPct,
      crashShockApplied: false,
    }),
  ];

  for (let m = 1; m <= 60; m++) {
    const yearIdx = Math.floor((m - 1) / 12);
    const incomeGrowthMultiplier = Math.pow(1 + levers.annualIncomeGrowthPct / 100, yearIdx);
    const expenseInflationMultiplier = Math.pow(1 + Math.max(0, levers.inflationRatePct) / 100 * 0.5, yearIdx);

    const currentNetIncome = baseTakeHome * incomeGrowthMultiplier;
    const baseExpenses =
      (plan.cashflow.monthlyEssentialExpenses + plan.cashflow.monthlyDiscretionaryExpenses) *
      expenseInflationMultiplier;

    let scheduledDebtPaidThisMonth = 0;
    let interestAccruedThisMonth = 0;
    for (const d of debts) {
      if (d.balance <= 0.01) {
        d.balance = 0;
        continue;
      }
      const monthlyInt = d.balance * (d.aprPct / 100 / 12);
      cumulativeInterestPaid += monthlyInt;
      interestAccruedThisMonth += monthlyInt;
      const totalDue = d.balance + monthlyInt;
      const payment = Math.min(totalDue, Math.max(monthlyInt + 1, d.monthlyPayment));
      d.balance = Math.max(0, totalDue - payment);
      scheduledDebtPaidThisMonth += payment;
    }

    // Sequence-of-returns stress test: -20% cumulative equity shock across months 7..14
    const inCrashWindow = levers.crashStressTest && m >= 7 && m <= 14;
    const crashExtraMonthly =
      inCrashWindow
        ? strategy === 'growth_accelerator' && levers.subChoices.equityTilt === 'all_equity_100'
          ? -0.032
          : -0.027
        : 0;

    cashBal *= 1 + monthlyRate(cashPct);
    k401Bal *= 1 + monthlyRate(k401Pct) + crashExtraMonthly;
    iraBal *= 1 + monthlyRate(iraPct) + crashExtraMonthly;
    const equityTiltBoost =
      strategy === 'growth_accelerator'
        ? levers.subChoices.equityTilt === 'all_equity_100'
          ? 1.4
          : 0.6
        : 0;
    brokerageBal *= 1 + monthlyRate(brokeragePct + equityTiltBoost) + crashExtraMonthly;
    propertyBal *= 1 + monthlyRate(propertyPct) + (inCrashWindow ? -0.004 : 0);
    otherLiquidBal *= 1 + monthlyRate(otherLiquidPct);
    otherIlliquidBal *= 1 + monthlyRate(otherIlliquidPct);

    const rawSurplus = currentNetIncome - baseExpenses - scheduledDebtPaidThisMonth + levers.extraMonthlySavings;
    let pool = Math.max(0, rawSurplus);

    if (rawSurplus < 0) {
      const deficit = Math.abs(rawSurplus);
      const fromCash = Math.min(cashBal, deficit);
      cashBal -= fromCash;
    }

    let k401Contribution = 0;
    let iraContribution = 0;
    let brokerageContribution = 0;
    let cashContribution = 0;

    const monthlyBurn = plan.cashflow.monthlyEssentialExpenses + scheduledDebtPaidThisMonth;
    const emergencyTarget =
      strategy === 'steady_foundation' && levers.subChoices.bufferTargetMode === 'extra_safe'
        ? riskAssessment.recommendedEmergencyAmount + monthlyBurn * 2
        : riskAssessment.recommendedEmergencyAmount;

    let extraDebtPayoffThisMonth = 0;
    const allocateExtraDebt = (budget: number, minAprThreshold: number): number => {
      if (budget <= 0) return 0;
      let remaining = budget;
      const sorted = debts
        .filter((d) => d.balance > 0.01 && d.aprPct >= minAprThreshold)
        .sort((a, b) => b.aprPct - a.aprPct);
      for (const d of sorted) {
        if (remaining <= 0) break;
        const pay = Math.min(d.balance, remaining);
        d.balance -= pay;
        remaining -= pay;
      }
      const used = budget - remaining;
      extraDebtPayoffThisMonth += used;
      return used;
    };

    if (strategy === 'steady_foundation') {
      if (maxMonthlyMatch > 0 && pool > 0) {
        const matchAmt = Math.min(pool, maxMonthlyMatch);
        k401Contribution += matchAmt;
        pool -= matchAmt;
      }
      if (cashBal < emergencyTarget && pool > 0) {
        const need = Math.min(pool, emergencyTarget - cashBal);
        cashContribution += need;
        pool -= need;
      }
      const debtPaid = allocateExtraDebt(pool, 8.0);
      pool -= debtPaid;
      if (pool > 0) {
        const toIra = Math.min(pool * 0.5, monthlyIraCap);
        iraContribution += toIra;
        pool -= toIra;
      }
      if (pool > 0) {
        brokerageContribution += pool * 0.7;
        cashContribution += pool * 0.3;
        pool = 0;
      }
    } else if (strategy === 'tax_advantaged') {
      const floorCash = Math.min(emergencyTarget, monthlyBurn * 3);
      if (cashBal < floorCash && pool > 0) {
        const need = Math.min(pool, floorCash - cashBal);
        cashContribution += need;
        pool -= need;
      }
      const debtPaid = allocateExtraDebt(pool, 9.0);
      pool -= debtPaid;
      if (pool > 0) {
        const to401k = Math.min(pool, monthly401kCap);
        k401Contribution += to401k;
        pool -= to401k;
      }
      if (pool > 0) {
        const toIra = Math.min(pool, monthlyIraCap);
        iraContribution += toIra;
        pool -= toIra;
      }
      if (pool > 0) {
        brokerageContribution += pool;
        pool = 0;
      }
    } else if (strategy === 'debt_velocity') {
      if (maxMonthlyMatch > 0 && pool > 0) {
        const matchAmt = Math.min(pool, maxMonthlyMatch);
        k401Contribution += matchAmt;
        pool -= matchAmt;
      }
      const starterCash = monthlyBurn * 2;
      if (cashBal < starterCash && pool > 0) {
        const need = Math.min(pool, starterCash - cashBal);
        cashContribution += need;
        pool -= need;
      }
      const aprCutoff = levers.subChoices.debtAprThreshold;
      const targetDebtsLeft = debts.some((d) => d.category !== 'mortgage' && d.aprPct >= aprCutoff && d.balance > 0.01);
      if (targetDebtsLeft && pool > 0) {
        const debtPaid = allocateExtraDebt(pool, aprCutoff);
        pool -= debtPaid;
      }
      if (pool > 0) {
        const toIra = Math.min(pool, monthlyIraCap);
        iraContribution += toIra;
        pool -= toIra;
      }
      if (pool > 0) {
        const to401k = Math.min(pool, Math.max(0, monthly401kCap - k401Contribution));
        k401Contribution += to401k;
        pool -= to401k;
      }
      if (pool > 0) {
        brokerageContribution += pool;
        pool = 0;
      }
    } else if (strategy === 'property_path') {
      if (maxMonthlyMatch > 0 && pool > 0) {
        const matchAmt = Math.min(pool, maxMonthlyMatch);
        k401Contribution += matchAmt;
        pool -= matchAmt;
      }
      const debtPaid = allocateExtraDebt(pool, 10.0);
      pool -= debtPaid;

      if (!boughtProperty) {
        const downPaymentTarget = targetDownPaymentPlusClosing + emergencyTarget * 0.5;
        if (cashBal < downPaymentTarget && pool > 0) {
          const toDown = Math.min(pool, downPaymentTarget - cashBal);
          cashContribution += toDown;
          pool -= toDown;
        }
        if (pool > 0) {
          brokerageContribution += pool;
          pool = 0;
        }
      } else {
        if (cashBal < emergencyTarget && pool > 0) {
          const need = Math.min(pool, emergencyTarget - cashBal);
          cashContribution += need;
          pool -= need;
        }
        if (pool > 0) {
          const toIra = Math.min(pool, monthlyIraCap);
          iraContribution += toIra;
          pool -= toIra;
        }
        if (pool > 0) {
          brokerageContribution += pool;
          pool = 0;
        }
      }
    } else {
      // growth_accelerator
      const minFloor = monthlyBurn * 2.5;
      if (cashBal < minFloor && pool > 0) {
        const need = Math.min(pool, minFloor - cashBal);
        cashContribution += need;
        pool -= need;
      }
      if (maxMonthlyMatch > 0 && pool > 0) {
        const matchAmt = Math.min(pool, maxMonthlyMatch);
        k401Contribution += matchAmt;
        pool -= matchAmt;
      }
      const debtPaid = allocateExtraDebt(pool, 10.5);
      pool -= debtPaid;
      if (pool > 0) {
        const toIra = Math.min(pool * 0.3, monthlyIraCap);
        iraContribution += toIra;
        pool -= toIra;
      }
      if (pool > 0) {
        brokerageContribution += pool;
        pool = 0;
      }
    }

    // Traditional 401k pre-tax shelter lets each net dollar buy more gross pre-tax contribution (up to IRS limit)
    const effective401kBoost =
      levers.subChoices.retirementTaxType === 'traditional' && k401Contribution > 0
        ? Math.min(monthly401kCap, k401Contribution / (1 - marginalTaxRate * 0.65))
        : k401Contribution;

    const employerMatchAdded = Math.min(effective401kBoost, maxMonthlyMatch);
    cashBal += cashContribution;
    k401Bal += effective401kBoost + employerMatchAdded;
    iraBal += iraContribution;
    brokerageBal += brokerageContribution;

    cumulativeContributions += Math.max(0, rawSurplus);
    cumulativeEmployerMatch += employerMatchAdded;

    if (strategy === 'property_path' && !boughtProperty && m >= propertyPurchaseMonth) {
      const availableForDown = cashBal + brokerageBal * 0.85;
      const minPurchasePool = targetPropertyPrice * 0.13;
      if (availableForDown >= minPurchasePool) {
        const actualDownAndClosing = Math.min(targetDownPaymentPlusClosing, availableForDown * 0.88);
        const closingCost = targetPropertyPrice * 0.03;
        const downPayment = Math.max(targetPropertyPrice * 0.1, actualDownAndClosing - closingCost);

        const cashUsed = Math.min(cashBal, downPayment + closingCost);
        cashBal -= cashUsed;
        const remainderNeeded = downPayment + closingCost - cashUsed;
        if (remainderNeeded > 0) {
          brokerageBal = Math.max(0, brokerageBal - remainderNeeded);
        }

        const newMortgagePrincipal = Math.max(0, targetPropertyPrice - downPayment);
        const newMortgagePayment = computeMonthlyMortgagePI(newMortgagePrincipal, 6.25, 30);
        propertyBal += targetPropertyPrice;
        debts.push({
          id: 'simulated-mortgage',
          name: 'Simulated Home Mortgage',
          category: 'mortgage',
          balance: newMortgagePrincipal,
          aprPct: 6.25,
          monthlyPayment: newMortgagePayment,
        });
        boughtProperty = true;
      }
    }

    snapshots.push(
      buildSnapshot(m, Math.max(0, rawSurplus), {
        takeHomeIncome: currentNetIncome,
        livingExpenses: baseExpenses,
        scheduledDebtPayment: scheduledDebtPaidThisMonth,
        interestAccrued: interestAccruedThisMonth,
        extraDebtPayoff: extraDebtPayoffThisMonth,
        cashContribution,
        k401Contribution: effective401kBoost,
        employerMatchAdded,
        iraContribution,
        brokerageContribution,
        effectiveRatesPct: baseRatesPct,
        crashShockApplied: inCrashWindow,
      }),
    );
  }

  const year0 = snapshots[0];
  const year1 = snapshots[12];
  const year3 = snapshots[36];
  const year5 = snapshots[60];

  return {
    strategy,
    snapshots,
    year0,
    year1,
    year3,
    year5,
    netWorthDelta5Yr: year5.netWorth - year0.netWorth,
    totalInterestPaid5Yr: year5.cumulativeInterestPaid,
    totalEmployerMatch5Yr: year5.cumulativeEmployerMatch,
    totalContributions5Yr: year5.cumulativeContributions,
  };
}
