import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FunctionSquare } from 'lucide-react';
import { resolveMonthlyTakeHome } from '../../engine/riskProfile';
import { simulateFiveYears } from '../../engine/simulator';
import { exportSheetToCsv, type CellFormulaMeta } from '../../engine/workbookFormulas';
import type { UserFinancialPlan } from '../../types/finance';
import { InputsSheet } from './InputsSheet';
import { SimulationSheet, type SimulationSubView } from './SimulationSheet';

type SheetId = 'inputs' | 'simulation';

interface ExcelWorkbookProps {
  plan: UserFinancialPlan;
  onUpdatePlan: (updater: (prev: UserFinancialPlan) => UserFinancialPlan) => void;
}

export function ExcelWorkbook({ plan, onUpdatePlan }: ExcelWorkbookProps) {
  const [activeSheet, setActiveSheet] = useState<SheetId>('simulation');
  const [simSubView, setSimSubView] = useState<SimulationSubView>('summarized');
  const [pinnedFormula, setPinnedFormula] = useState<CellFormulaMeta | null>(null);
  const [hoveredFormula, setHoveredFormula] = useState<CellFormulaMeta | null>(null);

  const initialYear5 = useMemo(() => simulateFiveYears(plan).year5.netWorth, []);
  const [baselineYear5NetWorth, setBaselineYear5NetWorth] = useState<number>(initialYear5);

  const activeFormula = hoveredFormula ?? pinnedFormula;

  const handleExportCsv = () => {
    const slug = plan.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    if (activeSheet === 'inputs') {
      const headers = ['Section', 'Item', 'Category', 'Value', 'Rate_APR_Pct', 'Extra'];
      const rows: (string | number)[][] = [
        ['CashFlow', 'Annual Gross Salary', 'USD/yr', plan.cashflow.annualGrossIncome, '', ''],
        [
          'CashFlow',
          'Monthly Take-Home Pay',
          plan.cashflow.autoEstimateTakeHome ? 'Auto' : 'Manual',
          resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile),
          '',
          '',
        ],
        ['CashFlow', 'Essential Expenses', 'USD/mo', plan.cashflow.monthlyEssentialExpenses, '', ''],
        ['CashFlow', 'Discretionary Spend', 'USD/mo', plan.cashflow.monthlyDiscretionaryExpenses, '', ''],
        ['CashFlow', 'Employer 401k Match', '% of gross', '', plan.cashflow.employerMatchPct, ''],
        ...plan.assets.map((a) => [
          'Asset',
          a.name,
          a.category,
          a.balance,
          a.annualReturnPct,
          a.isLiquid ? 'Liquid' : 'Illiquid',
        ]),
        ...plan.liabilities.map((l) => [
          'Liability',
          l.name,
          l.category,
          l.balance,
          l.aprPct,
          `${l.monthlyPayment}/mo`,
        ]),
        ['Goal', plan.goal.title, plan.goal.metric, plan.goal.targetAmount, '', `${plan.goal.targetYears} yrs`],
      ];
      exportSheetToCsv(`${slug}-inputs.csv`, headers, rows);
      return;
    }

    const sim = simulateFiveYears(plan);
    if (simSubView === 'summarized') {
      const headers = [
        'Period',
        'Cash',
        'Retirement',
        'Brokerage',
        'Property',
        'Total_Assets',
        'Total_Debt',
        'Net_Worth',
        'Liquid_NW',
        'Cumulative_Match',
        'Cumulative_Interest',
      ];
      const rows = [0, 12, 24, 36, 48, 60].map((m) => {
        const s = sim.snapshots[m];
        return [
          m === 0 ? 'Year 0' : `Year ${m / 12}`,
          s.cash,
          s.retirement,
          s.brokerage,
          s.property,
          s.totalAssets,
          s.totalLiabilities,
          s.netWorth,
          s.liquidNetWorth,
          s.cumulativeEmployerMatch,
          s.cumulativeInterestPaid,
        ];
      });
      exportSheetToCsv(`${slug}-simulation-summary.csv`, headers, rows);
    } else {
      const headers = [
        'Month',
        'TakeHome',
        'Expenses',
        'DebtMin',
        'Interest',
        'ExtraDebtPayoff',
        '401k_Plus_Match',
        'IRA_Add',
        'Brokerage_Add',
        'Cash_Add',
        'Cash_Bal',
        'Retirement_Bal',
        'Brokerage_Bal',
        'Property_Bal',
        'Total_Assets',
        'Total_Debt',
        'Net_Worth',
      ];
      const rows = sim.snapshots.map((s) => {
        const a = s.audit;
        return [
          s.month,
          a?.takeHomeIncome ?? 0,
          a?.livingExpenses ?? 0,
          a?.scheduledDebtPayment ?? 0,
          a?.interestAccrued ?? 0,
          a?.extraDebtPayoff ?? 0,
          (a?.k401Contribution ?? 0) + (a?.employerMatchAdded ?? 0),
          a?.iraContribution ?? 0,
          a?.brokerageContribution ?? 0,
          a?.cashContribution ?? 0,
          s.cash,
          s.retirement,
          s.brokerage,
          s.property,
          s.totalAssets,
          s.totalLiabilities,
          s.netWorth,
        ];
      });
      exportSheetToCsv(`${slug}-simulation-working-60mo.csv`, headers, rows);
    }
  };

  return (
    <section className="workbook-shell">
      {/* Workbook Header + Sheet Switcher */}
      <div className="workbook-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <FileSpreadsheet size={18} color="var(--accent-terracotta-dark)" />
          <div>
            <h2 style={{ fontSize: 20 }}>Excel Workbook — {plan.name}</h2>
            <p className="card-subtitle" style={{ marginTop: 1 }}>
              Edit any input on Sheet 1 or Sheet 2; hover any highlighted formula cell to inspect how
              it was calculated.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="sheet-tabs" role="tablist" aria-label="Workbook sheets">
            <button
              type="button"
              role="tab"
              aria-selected={activeSheet === 'inputs'}
              className={`sheet-tab ${activeSheet === 'inputs' ? 'active' : ''}`}
              onClick={() => setActiveSheet('inputs')}
            >
              Sheet 1 · Inputs
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSheet === 'simulation'}
              className={`sheet-tab ${activeSheet === 'simulation' ? 'active' : ''}`}
              onClick={() => setActiveSheet('simulation')}
            >
              Sheet 2 · Simulation ({simSubView === 'summarized' ? 'Summary' : 'Working 60-Mo'})
            </button>
          </div>

          <button type="button" className="btn btn-secondary btn-sm" onClick={handleExportCsv}>
            <Download size={14} /> Export CSV
          </button>
        </div>
      </div>

      {/* Excel fx Formula Bar */}
      <div className="fx-bar">
        <div className="fx-cell-ref mono">
          {activeFormula ? activeFormula.cellRef : activeSheet === 'inputs' ? 'Inputs!A1' : 'Sim!H2'}
        </div>
        <div className="fx-icon">
          <FunctionSquare size={15} />
          <span>fx</span>
        </div>
        <div className="fx-expression mono">
          {activeFormula ? (
            <>
              <strong>{activeFormula.formula}</strong>
              <span className="fx-sub"> — {activeFormula.substituted}</span>
            </>
          ) : (
            <span style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-sans)' }}>
              Hover or click any formula cell (marked with a small corner triangle) to inspect its
              formula &amp; calculation.
            </span>
          )}
        </div>
      </div>

      {/* Active Sheet */}
      {activeSheet === 'inputs' ? (
        <InputsSheet
          plan={plan}
          selectedCellRef={pinnedFormula?.cellRef ?? null}
          onUpdatePlan={onUpdatePlan}
          onSelectCell={setPinnedFormula}
          onHoverCell={setHoveredFormula}
        />
      ) : (
        <SimulationSheet
          plan={plan}
          subView={simSubView}
          baselineYear5NetWorth={baselineYear5NetWorth}
          selectedCellRef={pinnedFormula?.cellRef ?? null}
          onChangeSubView={setSimSubView}
          onResetBaseline={() => setBaselineYear5NetWorth(simulateFiveYears(plan).year5.netWorth)}
          onUpdatePlan={onUpdatePlan}
          onSelectCell={setPinnedFormula}
          onHoverCell={setHoveredFormula}
        />
      )}
    </section>
  );
}
