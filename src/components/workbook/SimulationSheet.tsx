import { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { resolveMonthlyTakeHome } from '../../engine/riskProfile';
import { simulateFiveYears } from '../../engine/simulator';
import {
  buildSummaryRowFormulas,
  buildWorkingRowFormulas,
  type CellFormulaMeta,
} from '../../engine/workbookFormulas';
import type { BranchStrategyId, MarketRegime, UserFinancialPlan } from '../../types/finance';
import { formatCurrency, formatSignedCurrency } from '../../utils/format';
import { FormulaCell } from './FormulaCell';

export type SimulationSubView = 'summarized' | 'working';

interface SimulationSheetProps {
  plan: UserFinancialPlan;
  subView: SimulationSubView;
  baselineYear5NetWorth: number;
  selectedCellRef: string | null;
  onChangeSubView: (view: SimulationSubView) => void;
  onResetBaseline: () => void;
  onUpdatePlan: (updater: (prev: UserFinancialPlan) => UserFinancialPlan) => void;
  onSelectCell: (meta: CellFormulaMeta) => void;
  onHoverCell: (meta: CellFormulaMeta | null) => void;
}

export function SimulationSheet({
  plan,
  subView,
  baselineYear5NetWorth,
  selectedCellRef,
  onChangeSubView,
  onResetBaseline,
  onUpdatePlan,
  onSelectCell,
  onHoverCell,
}: SimulationSheetProps) {
  const sim = useMemo(() => simulateFiveYears(plan), [plan]);
  const [filterYear, setFilterYear] = useState<'all' | 1 | 2 | 3 | 4 | 5>('all');

  const resolvedTakeHome = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);
  const deltaVsBaseline = sim.year5.netWorth - baselineYear5NetWorth;

  const yearIndices = [0, 1, 2, 3, 4, 5];
  const visibleMonths = useMemo(() => {
    if (filterYear === 'all') return sim.snapshots;
    const start = (filterYear - 1) * 12;
    const end = filterYear * 12;
    return sim.snapshots.filter((s) => s.month >= start && s.month <= end);
  }, [sim.snapshots, filterYear]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Live Variables & Real-Time Impact Strip */}
      <div className="workbook-vars-dock">
        <div className="workbook-vars-grid">
          <div className="field-group">
            <label className="field-label">Gross Salary ($/yr)</label>
            <input
              type="number"
              className="excel-cell-input mono"
              value={plan.cashflow.annualGrossIncome}
              onChange={(e) => {
                const gross = Math.max(0, Number(e.target.value) || 0);
                onUpdatePlan((p) => ({
                  ...p,
                  cashflow: { ...p.cashflow, annualGrossIncome: gross },
                }));
              }}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Monthly Spend ($/mo)</label>
            <input
              type="number"
              className="excel-cell-input mono"
              value={plan.cashflow.monthlyEssentialExpenses + plan.cashflow.monthlyDiscretionaryExpenses}
              onChange={(e) => {
                const total = Math.max(0, Number(e.target.value) || 0);
                const ratio =
                  plan.cashflow.monthlyEssentialExpenses + plan.cashflow.monthlyDiscretionaryExpenses > 0
                    ? plan.cashflow.monthlyEssentialExpenses /
                      (plan.cashflow.monthlyEssentialExpenses + plan.cashflow.monthlyDiscretionaryExpenses)
                    : 0.75;
                const ess = Math.round(total * ratio);
                onUpdatePlan((p) => ({
                  ...p,
                  cashflow: {
                    ...p.cashflow,
                    monthlyEssentialExpenses: ess,
                    monthlyDiscretionaryExpenses: Math.max(0, total - ess),
                  },
                }));
              }}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Extra Savings ($/mo)</label>
            <input
              type="number"
              step={50}
              className="excel-cell-input mono"
              value={plan.levers.extraMonthlySavings}
              onChange={(e) =>
                onUpdatePlan((p) => ({
                  ...p,
                  levers: { ...p.levers, extraMonthlySavings: Number(e.target.value) || 0 },
                }))
              }
            />
          </div>

          <div className="field-group">
            <label className="field-label">Annual Raise (%)</label>
            <input
              type="number"
              step={0.5}
              className="excel-cell-input mono"
              value={plan.levers.annualIncomeGrowthPct}
              onChange={(e) =>
                onUpdatePlan((p) => ({
                  ...p,
                  levers: { ...p.levers, annualIncomeGrowthPct: Number(e.target.value) || 0 },
                }))
              }
            />
          </div>

          <div className="field-group">
            <label className="field-label">Strategy</label>
            <select
              className="excel-cell-select"
              value={plan.levers.strategy}
              onChange={(e) =>
                onUpdatePlan((p) => ({
                  ...p,
                  levers: { ...p.levers, strategy: e.target.value as BranchStrategyId },
                }))
              }
            >
              <option value="steady_foundation">Steady Foundation</option>
              <option value="tax_advantaged">Tax-Advantaged</option>
              <option value="debt_velocity">Debt-Free Velocity</option>
              <option value="property_path">Property Path</option>
              <option value="growth_accelerator">Growth Accelerator</option>
            </select>
          </div>

          <div className="field-group">
            <label className="field-label">Market Regime</label>
            <select
              className="excel-cell-select"
              value={plan.levers.marketRegime}
              onChange={(e) =>
                onUpdatePlan((p) => ({
                  ...p,
                  levers: { ...p.levers, marketRegime: e.target.value as MarketRegime },
                }))
              }
            >
              <option value="bear">Bear (-2.5%)</option>
              <option value="base">Base</option>
              <option value="bull">Bull (+2.0%)</option>
            </select>
          </div>
        </div>

        <div className="workbook-vars-footer">
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
            <div className="segmented">
              <button
                className={subView === 'summarized' ? 'active' : ''}
                onClick={() => onChangeSubView('summarized')}
              >
                Summarized View (Years 0–5)
              </button>
              <button
                className={subView === 'working' ? 'active' : ''}
                onClick={() => onChangeSubView('working')}
              >
                Working View (Months 0–60)
              </button>
            </div>

            {subView === 'working' && (
              <select
                className="profile-select"
                aria-label="Filter working view by year"
                value={filterYear}
                onChange={(e) =>
                  setFilterYear(e.target.value === 'all' ? 'all' : (Number(e.target.value) as 1 | 2 | 3 | 4 | 5))
                }
              >
                <option value="all">All 60 Months</option>
                <option value={1}>Year 1 (Mo 0–12)</option>
                <option value={2}>Year 2 (Mo 12–24)</option>
                <option value={3}>Year 3 (Mo 24–36)</option>
                <option value={4}>Year 4 (Mo 36–48)</option>
                <option value={5}>Year 5 (Mo 48–60)</option>
              </select>
            )}

            <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={plan.levers.crashStressTest}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    levers: { ...p.levers, crashStressTest: e.target.checked },
                  }))
                }
              />
              -20% Crash Stress Test
            </label>

            <label style={{ fontSize: 12.5, display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={plan.levers.showRealDollars}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    levers: { ...p.levers, showRealDollars: e.target.checked },
                  }))
                }
              />
              Today&apos;s Dollars
            </label>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Take-home: <strong className="mono">{formatCurrency(resolvedTakeHome)}/mo</strong>
            </span>
            <span
              className={`badge mono ${
                deltaVsBaseline > 0
                  ? 'badge-sage'
                  : deltaVsBaseline < 0
                    ? 'badge-crimson'
                    : 'badge-neutral'
              }`}
            >
              5-Yr NW: {formatCurrency(sim.year5.netWorth)} (
              {deltaVsBaseline === 0 ? 'Baseline' : `${formatSignedCurrency(deltaVsBaseline)} impact`})
            </span>
            {deltaVsBaseline !== 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={onResetBaseline}
                title="Lock current Year 5 Net Worth as new comparison baseline"
              >
                <RotateCcw size={13} /> Lock Baseline
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Sheet 2 Grid */}
      {subView === 'summarized' ? (
        <div className="excel-table-wrap">
          <table className="excel-grid">
            <thead>
              <tr>
                <th className="excel-th-corner">#</th>
                <th className="excel-th-col sticky-col">A · Period</th>
                <th className="excel-th-col">B · Cash &amp; HYSA</th>
                <th className="excel-th-col">C · Retirement</th>
                <th className="excel-th-col">D · Brokerage</th>
                <th className="excel-th-col">E · Property</th>
                <th className="excel-th-col">F · Total Assets</th>
                <th className="excel-th-col">G · Total Debt</th>
                <th className="excel-th-col">H · Net Worth</th>
                <th className="excel-th-col">I · Liquid NW</th>
                <th className="excel-th-col">J · Employer Match/yr</th>
                <th className="excel-th-col">K · Debt Interest/yr</th>
              </tr>
            </thead>
            <tbody>
              {yearIndices.map((yr) => {
                const snap = sim.snapshots[yr * 12];
                const prev = yr > 0 ? sim.snapshots[(yr - 1) * 12] : null;
                const formulas = buildSummaryRowFormulas(sim.snapshots, yr, plan);
                const annualMatch = prev
                  ? Math.max(0, snap.cumulativeEmployerMatch - prev.cumulativeEmployerMatch)
                  : 0;
                const annualInt = prev
                  ? Math.max(0, snap.cumulativeInterestPaid - prev.cumulativeInterestPaid)
                  : 0;

                return (
                  <tr key={yr}>
                    <td className="excel-th-row">{yr + 2}</td>
                    <td className="excel-label-cell sticky-col">
                      {yr === 0 ? 'Today (Yr 0)' : `Year ${yr} (Mo ${yr * 12})`}
                    </td>
                    <FormulaCell
                      value={formatCurrency(snap.cash)}
                      meta={formulas.cash}
                      isSelected={selectedCellRef === formulas.cash.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.retirement)}
                      meta={formulas.retirement}
                      isSelected={selectedCellRef === formulas.retirement.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.brokerage)}
                      meta={formulas.brokerage}
                      isSelected={selectedCellRef === formulas.brokerage.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.property)}
                      meta={formulas.property}
                      isSelected={selectedCellRef === formulas.property.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.totalAssets)}
                      meta={formulas.totalAssets}
                      isSelected={selectedCellRef === formulas.totalAssets.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.totalLiabilities)}
                      meta={formulas.totalLiabilities}
                      emphasis={snap.totalLiabilities > 0 ? 'negative' : 'normal'}
                      isSelected={selectedCellRef === formulas.totalLiabilities.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.netWorth)}
                      meta={formulas.netWorth}
                      emphasis="strong"
                      isSelected={selectedCellRef === formulas.netWorth.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.liquidNetWorth)}
                      meta={formulas.liquidNetWorth}
                      isSelected={selectedCellRef === formulas.liquidNetWorth.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(annualMatch)}
                      meta={formulas.annualMatch}
                      emphasis={annualMatch > 0 ? 'positive' : 'normal'}
                      isSelected={selectedCellRef === formulas.annualMatch.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(annualInt)}
                      meta={formulas.annualInterest}
                      emphasis={annualInt > 0 ? 'negative' : 'normal'}
                      isSelected={selectedCellRef === formulas.annualInterest.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                  </tr>
                );
              })}

              <tr className="excel-total-row">
                <td className="excel-th-row">8</td>
                <td className="excel-label-cell sticky-col">5-Year Change / Totals</td>
                <td className="mono">{formatSignedCurrency(sim.year5.cash - sim.year0.cash)}</td>
                <td className="mono">{formatSignedCurrency(sim.year5.retirement - sim.year0.retirement)}</td>
                <td className="mono">{formatSignedCurrency(sim.year5.brokerage - sim.year0.brokerage)}</td>
                <td className="mono">{formatSignedCurrency(sim.year5.property - sim.year0.property)}</td>
                <td className="mono">{formatSignedCurrency(sim.year5.totalAssets - sim.year0.totalAssets)}</td>
                <td className="mono">{formatSignedCurrency(sim.year5.totalLiabilities - sim.year0.totalLiabilities)}</td>
                <td className="mono" style={{ fontWeight: 700, color: 'var(--accent-terracotta-dark)' }}>
                  {formatSignedCurrency(sim.netWorthDelta5Yr)}
                </td>
                <td className="mono">{formatSignedCurrency(sim.year5.liquidNetWorth - sim.year0.liquidNetWorth)}</td>
                <td className="mono" style={{ color: 'var(--status-sage)' }}>
                  {formatCurrency(sim.totalEmployerMatch5Yr)}
                </td>
                <td className="mono" style={{ color: 'var(--status-crimson)' }}>
                  {formatCurrency(sim.totalInterestPaid5Yr)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <div className="excel-table-wrap excel-working-scroll">
          <table className="excel-grid">
            <thead>
              <tr>
                <th className="excel-th-corner sticky-head">#</th>
                <th className="excel-th-col sticky-head sticky-col">A · Month</th>
                <th className="excel-th-col sticky-head">B · Take-Home</th>
                <th className="excel-th-col sticky-head">C · Expenses</th>
                <th className="excel-th-col sticky-head">D · Debt Min</th>
                <th className="excel-th-col sticky-head">E · Interest</th>
                <th className="excel-th-col sticky-head">F · Extra Debt</th>
                <th className="excel-th-col sticky-head">G · 401k+Match</th>
                <th className="excel-th-col sticky-head">H · IRA Add</th>
                <th className="excel-th-col sticky-head">I · Brok Add</th>
                <th className="excel-th-col sticky-head">J · Cash Add</th>
                <th className="excel-th-col sticky-head">K · Cash Bal</th>
                <th className="excel-th-col sticky-head">L · Retire Bal</th>
                <th className="excel-th-col sticky-head">M · Brok Bal</th>
                <th className="excel-th-col sticky-head">N · Property</th>
                <th className="excel-th-col sticky-head">O · Total Assets</th>
                <th className="excel-th-col sticky-head">P · Total Debt</th>
                <th className="excel-th-col sticky-head">Q · Net Worth</th>
              </tr>
            </thead>
            <tbody>
              {visibleMonths.map((snap) => {
                const f = buildWorkingRowFormulas(sim.snapshots, snap.month, plan);
                const a = snap.audit;
                return (
                  <tr
                    key={snap.month}
                    className={snap.month % 12 === 0 && snap.month > 0 ? 'excel-year-mark' : ''}
                  >
                    <td className="excel-th-row">{snap.month + 2}</td>
                    <td className="excel-label-cell sticky-col mono">
                      M{snap.month} ({snap.yearLabel})
                    </td>
                    <FormulaCell
                      value={formatCurrency(a?.takeHomeIncome ?? 0)}
                      meta={f.takeHomeIncome}
                      isSelected={selectedCellRef === f.takeHomeIncome.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(a?.livingExpenses ?? 0)}
                      meta={f.livingExpenses}
                      isSelected={selectedCellRef === f.livingExpenses.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(a?.scheduledDebtPayment ?? 0)}
                      meta={f.debtPayment}
                      isSelected={selectedCellRef === f.debtPayment.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(a?.interestAccrued ?? 0)}
                      meta={f.interestAccrued}
                      emphasis={(a?.interestAccrued ?? 0) > 0 ? 'negative' : 'normal'}
                      isSelected={selectedCellRef === f.interestAccrued.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(a?.extraDebtPayoff ?? 0)}
                      meta={f.extraDebtPayoff}
                      emphasis={(a?.extraDebtPayoff ?? 0) > 0 ? 'positive' : 'normal'}
                      isSelected={selectedCellRef === f.extraDebtPayoff.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency((a?.k401Contribution ?? 0) + (a?.employerMatchAdded ?? 0))}
                      meta={f.k401PlusMatch}
                      isSelected={selectedCellRef === f.k401PlusMatch.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(a?.iraContribution ?? 0)}
                      meta={f.iraContribution}
                      isSelected={selectedCellRef === f.iraContribution.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(a?.brokerageContribution ?? 0)}
                      meta={f.brokerageContribution}
                      isSelected={selectedCellRef === f.brokerageContribution.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(a?.cashContribution ?? 0)}
                      meta={f.cashContribution}
                      isSelected={selectedCellRef === f.cashContribution.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.cash)}
                      meta={f.cash}
                      isSelected={selectedCellRef === f.cash.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.retirement)}
                      meta={f.retirement}
                      isSelected={selectedCellRef === f.retirement.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.brokerage)}
                      meta={f.brokerage}
                      isSelected={selectedCellRef === f.brokerage.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.property)}
                      meta={f.property}
                      isSelected={selectedCellRef === f.property.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.totalAssets)}
                      meta={f.totalAssets}
                      isSelected={selectedCellRef === f.totalAssets.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.totalLiabilities)}
                      meta={f.totalLiabilities}
                      emphasis={snap.totalLiabilities > 0 ? 'negative' : 'normal'}
                      isSelected={selectedCellRef === f.totalLiabilities.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                    <FormulaCell
                      value={formatCurrency(snap.netWorth)}
                      meta={f.netWorth}
                      emphasis="strong"
                      isSelected={selectedCellRef === f.netWorth.cellRef}
                      onSelect={onSelectCell}
                      onHover={onHoverCell}
                    />
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
