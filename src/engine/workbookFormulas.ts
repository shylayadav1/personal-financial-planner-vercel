import { resolveMonthlyTakeHome } from './riskProfile';
import type { MonthlySnapshot, UserFinancialPlan } from '../types/finance';
import { formatCurrency } from '../utils/format';

export interface CellFormulaMeta {
  cellRef: string;
  label: string;
  formula: string;
  substituted: string;
  plainExplanation: string;
}

export type WorkingColumnKey =
  | 'takeHomeIncome'
  | 'livingExpenses'
  | 'debtPayment'
  | 'interestAccrued'
  | 'extraDebtPayoff'
  | 'k401PlusMatch'
  | 'iraContribution'
  | 'brokerageContribution'
  | 'cashContribution'
  | 'cash'
  | 'retirement'
  | 'brokerage'
  | 'property'
  | 'totalAssets'
  | 'totalLiabilities'
  | 'netWorth';

export type SummaryColumnKey =
  | 'cash'
  | 'retirement'
  | 'brokerage'
  | 'property'
  | 'totalAssets'
  | 'totalLiabilities'
  | 'netWorth'
  | 'liquidNetWorth'
  | 'annualMatch'
  | 'annualInterest';

export function buildSummaryRowFormulas(
  snapshots: MonthlySnapshot[],
  yearIndex: number,
  plan: UserFinancialPlan,
): Record<SummaryColumnKey, CellFormulaMeta> {
  const m = yearIndex * 12;
  const snap = snapshots[m] ?? snapshots[0];
  const prevSnap = yearIndex > 0 ? snapshots[(yearIndex - 1) * 12] : null;
  const rowNum = yearIndex + 2; // Row 2 = Year 0, Row 3 = Year 1 ...
  const rates = snap.audit?.effectiveRatesPct ?? {
    cash: 4.0,
    k401: 7.5,
    ira: 7.5,
    brokerage: 7.0,
    property: 3.5,
  };

  const annualMatch = prevSnap
    ? Math.max(0, snap.cumulativeEmployerMatch - prevSnap.cumulativeEmployerMatch)
    : 0;
  const annualInterest = prevSnap
    ? Math.max(0, snap.cumulativeInterestPaid - prevSnap.cumulativeInterestPaid)
    : 0;

  return {
    cash: {
      cellRef: `SimSummary!B${rowNum}`,
      label: `${snap.yearLabel} Cash & HYSA`,
      formula:
        yearIndex === 0
          ? "=SUMIF(Inputs!B12:B20, \"cash\", Inputs!C12:C20)"
          : `=B${rowNum - 1}*(1 + ${rates.cash}%/yr) + SUM(Working!J${m - 10}:J${m + 2})`,
      substituted:
        yearIndex === 0
          ? `Sum of Cash / HYSA balances = ${formatCurrency(snap.cash)}`
          : `${formatCurrency(prevSnap!.cash)} compounded at ${rates.cash}% + annual cash additions = ${formatCurrency(snap.cash)}`,
      plainExplanation:
        'Ending accessible cash & High-Yield Savings after monthly compounding, deposits, and any down-payment draws.',
    },
    retirement: {
      cellRef: `SimSummary!C${rowNum}`,
      label: `${snap.yearLabel} Retirement (401k + IRA)`,
      formula:
        yearIndex === 0
          ? "=SUMIF(Inputs!B12:B20, \"retirement*\", Inputs!C12:C20)"
          : `=C${rowNum - 1}*(1 + ${rates.k401}%/yr) + Annual_401k_Match_IRA`,
      substituted:
        yearIndex === 0
          ? `Starting 401(k) + IRA = ${formatCurrency(snap.retirement)}`
          : `${formatCurrency(prevSnap!.retirement)} compounded at ~${rates.k401}% + annual 401k/IRA/match = ${formatCurrency(snap.retirement)}`,
      plainExplanation:
        'Combined 401(k) and IRA balance, including employer match and any pre-tax Traditional shelter advantage.',
    },
    brokerage: {
      cellRef: `SimSummary!D${rowNum}`,
      label: `${snap.yearLabel} Stocks / Brokerage`,
      formula:
        yearIndex === 0
          ? "=SUMIF(Inputs!B12:B20, \"brokerage\", Inputs!C12:C20)"
          : `=D${rowNum - 1}*(1 + ${rates.brokerage}%/yr) + Annual_Brokerage_Adds`,
      substituted:
        yearIndex === 0
          ? `Starting Brokerage = ${formatCurrency(snap.brokerage)}`
          : `${formatCurrency(prevSnap!.brokerage)} compounded at ${rates.brokerage}% (after ~0.55% tax drag) = ${formatCurrency(snap.brokerage)}`,
      plainExplanation:
        'Accessible taxable stocks/ETFs after dividend/turnover tax drag and contributions.',
    },
    property: {
      cellRef: `SimSummary!E${rowNum}`,
      label: `${snap.yearLabel} Property Value`,
      formula:
        yearIndex === 0
          ? "=SUMIF(Inputs!B12:B20, \"property\", Inputs!C12:C20)"
          : `=E${rowNum - 1}*(1 + ${rates.property}%/yr)${snap.boughtProperty && !prevSnap?.boughtProperty ? ' + Property_Purchase' : ''}`,
      substituted:
        yearIndex === 0
          ? `Starting Property = ${formatCurrency(snap.property)}`
          : `${formatCurrency(prevSnap!.property)} appreciated at ${rates.property}%${snap.boughtProperty && !prevSnap?.boughtProperty ? ` + ${formatCurrency(plan.levers.propertyTargetPrice)} purchase` : ''} = ${formatCurrency(snap.property)}`,
      plainExplanation:
        'Estimated real-estate market value (mortgage principal sits separately in Total Debt).',
    },
    totalAssets: {
      cellRef: `SimSummary!F${rowNum}`,
      label: `${snap.yearLabel} Total Assets`,
      formula: `=SUM(B${rowNum}:E${rowNum}) + OtherAssets`,
      substituted: `${formatCurrency(snap.cash)} + ${formatCurrency(snap.retirement)} + ${formatCurrency(snap.brokerage)} + ${formatCurrency(snap.property)} + ${formatCurrency(snap.otherAssets)} = ${formatCurrency(snap.totalAssets)}`,
      plainExplanation: 'Sum of all cash, retirement, brokerage, property, and other assets.',
    },
    totalLiabilities: {
      cellRef: `SimSummary!G${rowNum}`,
      label: `${snap.yearLabel} Total Debt`,
      formula:
        yearIndex === 0
          ? "=SUM(Inputs!C24:C30)"
          : `=MAX(0, G${rowNum - 1} + Annual_Interest - Annual_Principal_Paid)`,
      substituted:
        yearIndex === 0
          ? `Starting Liabilities = ${formatCurrency(snap.totalLiabilities)}`
          : `Prior debt (${formatCurrency(prevSnap!.totalLiabilities)}) + interest (${formatCurrency(annualInterest)}) - payments = ${formatCurrency(snap.totalLiabilities)}`,
      plainExplanation: 'Remaining balance across credit cards, student loans, auto loans, and mortgages.',
    },
    netWorth: {
      cellRef: `SimSummary!H${rowNum}`,
      label: `${snap.yearLabel} Net Worth`,
      formula: `=F${rowNum} - G${rowNum}`,
      substituted: `${formatCurrency(snap.totalAssets)} - ${formatCurrency(snap.totalLiabilities)} = ${formatCurrency(snap.netWorth)}`,
      plainExplanation: 'Total Assets minus Total Debt (your true financial net worth).',
    },
    liquidNetWorth: {
      cellRef: `SimSummary!I${rowNum}`,
      label: `${snap.yearLabel} Accessible (Liquid) Net Worth`,
      formula: `=B${rowNum} + D${rowNum} - NonMortgageDebt`,
      substituted: `${formatCurrency(snap.cash)} + ${formatCurrency(snap.brokerage)} - ${formatCurrency(snap.nonMortgageDebt)} = ${formatCurrency(snap.liquidNetWorth)}`,
      plainExplanation:
        'Money you can actually access before retirement without selling a home, minus non-mortgage debt.',
    },
    annualMatch: {
      cellRef: `SimSummary!J${rowNum}`,
      label: `${snap.yearLabel} Employer Match Earned`,
      formula:
        yearIndex === 0
          ? '=0'
          : `=SUM(Working!G${m - 10}:G${m + 2}_Match)`,
      substituted:
        yearIndex === 0
          ? '$0 at Month 0'
          : `12-month free employer 401(k) match = ${formatCurrency(annualMatch)}`,
      plainExplanation: 'Free 401(k) contributions added by your employer during this year.',
    },
    annualInterest: {
      cellRef: `SimSummary!K${rowNum}`,
      label: `${snap.yearLabel} Debt Interest Paid`,
      formula:
        yearIndex === 0
          ? '=0'
          : `=SUM(Working!E${m - 10}:E${m + 2})`,
      substituted:
        yearIndex === 0
          ? '$0 at Month 0'
          : `12-month cumulative loan interest = ${formatCurrency(annualInterest)}`,
      plainExplanation: 'Interest charged on your liabilities during this 12-month period.',
    },
  };
}

export function buildWorkingRowFormulas(
  snapshots: MonthlySnapshot[],
  monthIndex: number,
  plan: UserFinancialPlan,
): Record<WorkingColumnKey, CellFormulaMeta> {
  const snap = snapshots[monthIndex] ?? snapshots[0];
  const prev = monthIndex > 0 ? snapshots[monthIndex - 1] : null;
  const rowNum = monthIndex + 2; // Row 2 = Month 0
  const audit = snap.audit;
  const baseTakeHome = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);
  const yearIdx = Math.max(0, Math.floor((monthIndex - 1) / 12));
  const rates = audit?.effectiveRatesPct ?? {
    cash: 4.0,
    k401: 7.5,
    ira: 7.5,
    brokerage: 7.0,
    property: 3.5,
  };

  const k401PlusMatch = (audit?.k401Contribution ?? 0) + (audit?.employerMatchAdded ?? 0);

  return {
    takeHomeIncome: {
      cellRef: `Working!B${rowNum}`,
      label: `Month ${monthIndex} Take-Home Pay`,
      formula:
        monthIndex === 0
          ? '=0'
          : `=Inputs!$C$4 * (1 + Inputs!$C$34)^${yearIdx}`,
      substituted:
        monthIndex === 0
          ? '$0 (starting snapshot)'
          : `${formatCurrency(baseTakeHome)} × (1 + ${plan.levers.annualIncomeGrowthPct}%)^${yearIdx} = ${formatCurrency(audit?.takeHomeIncome ?? 0)}`,
      plainExplanation: 'Monthly after-tax paycheck grown by your annual raise assumption.',
    },
    livingExpenses: {
      cellRef: `Working!C${rowNum}`,
      label: `Month ${monthIndex} Living Expenses`,
      formula:
        monthIndex === 0
          ? '=0'
          : `=(Inputs!$C$5 + Inputs!$C$6) * (1 + Inputs!$C$36*0.5)^${yearIdx}`,
      substituted:
        monthIndex === 0
          ? '$0 (starting snapshot)'
          : `${formatCurrency(plan.cashflow.monthlyEssentialExpenses + plan.cashflow.monthlyDiscretionaryExpenses)} adjusted for inflation = ${formatCurrency(audit?.livingExpenses ?? 0)}`,
      plainExplanation: 'Essential bills + discretionary spending for this month.',
    },
    debtPayment: {
      cellRef: `Working!D${rowNum}`,
      label: `Month ${monthIndex} Scheduled Debt Payment`,
      formula: monthIndex === 0 ? '=0' : `=MIN(O${rowNum - 1}+E${rowNum}, SUM(Inputs!$E$24:$E$30))`,
      substituted: `Scheduled minimum debt payments = ${formatCurrency(audit?.scheduledDebtPayment ?? 0)}`,
      plainExplanation: 'Total scheduled monthly payments across active loans/cards.',
    },
    interestAccrued: {
      cellRef: `Working!E${rowNum}`,
      label: `Month ${monthIndex} Debt Interest`,
      formula: monthIndex === 0 ? '=0' : `=O${rowNum - 1} * (Weighted_APR / 12)`,
      substituted: `Monthly interest accrued on prior balances = ${formatCurrency(audit?.interestAccrued ?? 0)}`,
      plainExplanation: 'Interest added to active debt balances this month (Balance × APR / 12).',
    },
    extraDebtPayoff: {
      cellRef: `Working!F${rowNum}`,
      label: `Month ${monthIndex} Extra Debt Payoff`,
      formula: monthIndex === 0 ? '=0' : `=MAX(0, Surplus_For_Avalanche)`,
      substituted: `Extra surplus routed to high-APR debt = ${formatCurrency(audit?.extraDebtPayoff ?? 0)}`,
      plainExplanation: 'Additional principal paid down above minimums according to your active strategy.',
    },
    k401PlusMatch: {
      cellRef: `Working!G${rowNum}`,
      label: `Month ${monthIndex} 401(k) + Match`,
      formula: monthIndex === 0 ? '=0' : `=401k_Contrib + MIN(401k_Contrib, Max_Match)`,
      substituted: `${formatCurrency(audit?.k401Contribution ?? 0)} contribution + ${formatCurrency(audit?.employerMatchAdded ?? 0)} match = ${formatCurrency(k401PlusMatch)}`,
      plainExplanation: 'Your 401(k) deposit (with Traditional tax shelter boost if selected) plus employer match.',
    },
    iraContribution: {
      cellRef: `Working!H${rowNum}`,
      label: `Month ${monthIndex} IRA Contribution`,
      formula: monthIndex === 0 ? '=0' : `=MIN(Remaining_Surplus, 7000/12)`,
      substituted: `IRA deposit = ${formatCurrency(audit?.iraContribution ?? 0)}`,
      plainExplanation: 'Monthly contribution toward the $7,000/yr IRS IRA cap.',
    },
    brokerageContribution: {
      cellRef: `Working!I${rowNum}`,
      label: `Month ${monthIndex} Brokerage Contribution`,
      formula: monthIndex === 0 ? '=0' : `=MAX(0, Remaining_Surplus_To_Brokerage)`,
      substituted: `Brokerage deposit = ${formatCurrency(audit?.brokerageContribution ?? 0)}`,
      plainExplanation: 'Remaining investable surplus routed into liquid index/stock brokerage.',
    },
    cashContribution: {
      cellRef: `Working!J${rowNum}`,
      label: `Month ${monthIndex} Cash / HYSA Added`,
      formula: monthIndex === 0 ? '=0' : `=MAX(0, Emergency_Or_DownPayment_Allocation)`,
      substituted: `Cash buffer deposit = ${formatCurrency(audit?.cashContribution ?? 0)}`,
      plainExplanation: 'Monthly deposit into High-Yield Savings toward your safety buffer or down payment.',
    },
    cash: {
      cellRef: `Working!K${rowNum}`,
      label: `Month ${monthIndex} Ending Cash`,
      formula:
        monthIndex === 0
          ? '=SUMIF(Inputs!B12:B20,"cash",Inputs!C12:C20)'
          : `=K${rowNum - 1}*(1 + ${rates.cash}%/12) + J${rowNum}`,
      substituted:
        monthIndex === 0
          ? `Starting Cash = ${formatCurrency(snap.cash)}`
          : `${formatCurrency(prev!.cash)} × (1 + ${(rates.cash / 12).toFixed(2)}%) + ${formatCurrency(audit?.cashContribution ?? 0)} = ${formatCurrency(snap.cash)}`,
      plainExplanation: 'Ending High-Yield Savings / cash balance.',
    },
    retirement: {
      cellRef: `Working!L${rowNum}`,
      label: `Month ${monthIndex} Ending Retirement`,
      formula:
        monthIndex === 0
          ? '=SUMIF(Inputs!B12:B20,"retirement*",Inputs!C12:C20)'
          : `=L${rowNum - 1}*(1 + ${rates.k401}%/12) + G${rowNum} + H${rowNum}${audit?.crashShockApplied ? ' - CrashShock' : ''}`,
      substituted:
        monthIndex === 0
          ? `Starting 401(k) + IRA = ${formatCurrency(snap.retirement)}`
          : `${formatCurrency(prev!.retirement)} compounded${audit?.crashShockApplied ? ' (Crash stress shock)' : ''} + ${formatCurrency(k401PlusMatch + (audit?.iraContribution ?? 0))} = ${formatCurrency(snap.retirement)}`,
      plainExplanation: 'Combined 401(k) and IRA balance at month end.',
    },
    brokerage: {
      cellRef: `Working!M${rowNum}`,
      label: `Month ${monthIndex} Ending Brokerage`,
      formula:
        monthIndex === 0
          ? '=SUMIF(Inputs!B12:B20,"brokerage",Inputs!C12:C20)'
          : `=M${rowNum - 1}*(1 + ${rates.brokerage}%/12) + I${rowNum}${audit?.crashShockApplied ? ' - CrashShock' : ''}`,
      substituted:
        monthIndex === 0
          ? `Starting Brokerage = ${formatCurrency(snap.brokerage)}`
          : `${formatCurrency(prev!.brokerage)} compounded at ${rates.brokerage}% + ${formatCurrency(audit?.brokerageContribution ?? 0)} = ${formatCurrency(snap.brokerage)}`,
      plainExplanation: 'Taxable brokerage ending balance (after dividend/turnover tax drag).',
    },
    property: {
      cellRef: `Working!N${rowNum}`,
      label: `Month ${monthIndex} Property Value`,
      formula:
        monthIndex === 0
          ? '=SUMIF(Inputs!B12:B20,"property",Inputs!C12:C20)'
          : `=N${rowNum - 1}*(1 + ${rates.property}%/12)`,
      substituted:
        monthIndex === 0
          ? `Starting Property = ${formatCurrency(snap.property)}`
          : `${formatCurrency(prev!.property)} × (1 + ${(rates.property / 12).toFixed(2)}%) = ${formatCurrency(snap.property)}`,
      plainExplanation: 'Estimated real estate asset value.',
    },
    totalAssets: {
      cellRef: `Working!O${rowNum}`,
      label: `Month ${monthIndex} Total Assets`,
      formula: `=SUM(K${rowNum}:N${rowNum}) + OtherAssets`,
      substituted: `${formatCurrency(snap.cash)} + ${formatCurrency(snap.retirement)} + ${formatCurrency(snap.brokerage)} + ${formatCurrency(snap.property)} + ${formatCurrency(snap.otherAssets)} = ${formatCurrency(snap.totalAssets)}`,
      plainExplanation: 'Total assets owned at the end of this month.',
    },
    totalLiabilities: {
      cellRef: `Working!P${rowNum}`,
      label: `Month ${monthIndex} Ending Debt`,
      formula:
        monthIndex === 0
          ? '=SUM(Inputs!C24:C30)'
          : `=MAX(0, P${rowNum - 1} + E${rowNum} - D${rowNum} - F${rowNum})`,
      substituted:
        monthIndex === 0
          ? `Starting Debt = ${formatCurrency(snap.totalLiabilities)}`
          : `${formatCurrency(prev!.totalLiabilities)} + ${formatCurrency(audit?.interestAccrued ?? 0)} - ${formatCurrency((audit?.scheduledDebtPayment ?? 0) + (audit?.extraDebtPayoff ?? 0))} = ${formatCurrency(snap.totalLiabilities)}`,
      plainExplanation: 'Prior debt plus accrued interest minus scheduled & extra debt payments.',
    },
    netWorth: {
      cellRef: `Working!Q${rowNum}`,
      label: `Month ${monthIndex} Net Worth`,
      formula: `=O${rowNum} - P${rowNum}`,
      substituted: `${formatCurrency(snap.totalAssets)} - ${formatCurrency(snap.totalLiabilities)} = ${formatCurrency(snap.netWorth)}`,
      plainExplanation: 'Total Assets minus Total Debt at month end.',
    },
  };
}

export function exportSheetToCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  const escape = (cell: string | number): string => {
    const s = String(cell);
    if (/[",\n]/.test(s)) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const lines = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
