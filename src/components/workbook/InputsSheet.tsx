import { Plus, Trash2 } from 'lucide-react';
import { GEO_TIER_INFO, resolveMonthlyTakeHome, scoreRiskProfile } from '../../engine/riskProfile';
import { getBaselineMonthlySurplus } from '../../engine/simulator';
import { estimateMonthlyTakeHome } from '../../engine/taxEstimator';
import type { CellFormulaMeta } from '../../engine/workbookFormulas';
import type {
  AssetCategory,
  AssetItem,
  BranchStrategyId,
  GeoTier,
  GoalMetric,
  LiabilityCategory,
  LiabilityItem,
  MarketRegime,
  UserFinancialPlan,
} from '../../types/finance';
import { formatCurrency } from '../../utils/format';
import { FormulaCell } from './FormulaCell';

interface InputsSheetProps {
  plan: UserFinancialPlan;
  selectedCellRef: string | null;
  onUpdatePlan: (updater: (prev: UserFinancialPlan) => UserFinancialPlan) => void;
  onSelectCell: (meta: CellFormulaMeta) => void;
  onHoverCell: (meta: CellFormulaMeta | null) => void;
}

export function InputsSheet({
  plan,
  selectedCellRef,
  onUpdatePlan,
  onSelectCell,
  onHoverCell,
}: InputsSheetProps) {
  const takeHomeEstimate = estimateMonthlyTakeHome(
    plan.cashflow.annualGrossIncome,
    plan.riskProfile.geoTier,
    plan.riskProfile.householdEarners,
  );
  const resolvedTakeHome = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);
  const surplus = getBaselineMonthlySurplus(plan);
  const risk = scoreRiskProfile(plan.riskProfile, plan.cashflow, plan.assets, plan.liabilities);

  const totalAssets = plan.assets.reduce((s, a) => s + Math.max(0, a.balance), 0);
  const totalDebt = plan.liabilities.reduce((s, l) => s + Math.max(0, l.balance), 0);
  const totalDebtPay = plan.liabilities.reduce((s, l) => s + Math.max(0, l.monthlyPayment), 0);

  const addAsset = () => {
    const next: AssetItem = {
      id: `asset-${Date.now()}`,
      name: 'New Account',
      category: 'brokerage',
      balance: 0,
      annualReturnPct: 7.5,
      monthlyContribution: 0,
      isLiquid: true,
    };
    onUpdatePlan((p) => ({ ...p, assets: [...p.assets, next] }));
  };

  const addLiability = () => {
    const next: LiabilityItem = {
      id: `debt-${Date.now()}`,
      name: 'New Liability',
      category: 'student_loan',
      balance: 0,
      aprPct: 6.5,
      monthlyPayment: 100,
    };
    onUpdatePlan((p) => ({ ...p, liabilities: [...p.liabilities, next] }));
  };

  return (
    <div className="excel-table-wrap">
      <table className="excel-grid">
        <thead>
          <tr>
            <th className="excel-th-corner">#</th>
            <th className="excel-th-col">A · Section / Item</th>
            <th className="excel-th-col">B · Category / Setting</th>
            <th className="excel-th-col">C · Value / Balance ($)</th>
            <th className="excel-th-col">D · Rate / APR (%)</th>
            <th className="excel-th-col">E · Monthly / Notes</th>
            <th className="excel-th-col" style={{ width: 46 }}></th>
          </tr>
        </thead>
        <tbody>
          {/* Section 1: Income & Cash Flow */}
          <tr className="excel-section-row">
            <td className="excel-th-row">1</td>
            <td colSpan={6}>INCOME, TAXES &amp; MONTHLY CASH FLOW</td>
          </tr>
          <tr>
            <td className="excel-th-row">2</td>
            <td className="excel-label-cell">Annual Gross Salary</td>
            <td className="excel-muted-cell">Pre-tax annual income</td>
            <td>
              <input
                type="number"
                className="excel-cell-input mono"
                value={plan.cashflow.annualGrossIncome}
                onChange={(e) => {
                  const gross = Math.max(0, Number(e.target.value) || 0);
                  const est = estimateMonthlyTakeHome(
                    gross,
                    plan.riskProfile.geoTier,
                    plan.riskProfile.householdEarners,
                  ).estimatedMonthlyTakeHome;
                  onUpdatePlan((p) => ({
                    ...p,
                    cashflow: {
                      ...p.cashflow,
                      annualGrossIncome: gross,
                      netMonthlyIncome: p.cashflow.autoEstimateTakeHome ? est : p.cashflow.netMonthlyIncome,
                    },
                  }));
                }}
              />
            </td>
            <td className="excel-muted-cell mono">{takeHomeEstimate.effectiveTaxRatePct}% est. tax</td>
            <td className="excel-muted-cell mono">{formatCurrency(plan.cashflow.annualGrossIncome / 12)}/mo gross</td>
            <td></td>
          </tr>
          <tr>
            <td className="excel-th-row">3</td>
            <td className="excel-label-cell">Take-Home Pay Mode</td>
            <td>
              <select
                className="excel-cell-select"
                value={plan.cashflow.autoEstimateTakeHome ? 'auto' : 'manual'}
                onChange={(e) => {
                  const auto = e.target.value === 'auto';
                  onUpdatePlan((p) => ({
                    ...p,
                    cashflow: {
                      ...p.cashflow,
                      autoEstimateTakeHome: auto,
                      netMonthlyIncome: auto ? takeHomeEstimate.estimatedMonthlyTakeHome : resolvedTakeHome,
                    },
                  }));
                }}
              >
                <option value="auto">Auto-Estimate from Salary</option>
                <option value="manual">Manual Exact Paycheck</option>
              </select>
            </td>
            <td>
              <input
                type="number"
                className="excel-cell-input mono"
                disabled={plan.cashflow.autoEstimateTakeHome}
                value={resolvedTakeHome}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    cashflow: {
                      ...p.cashflow,
                      autoEstimateTakeHome: false,
                      netMonthlyIncome: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
              />
            </td>
            <td className="excel-muted-cell">{plan.riskProfile.geoTier} tax tier</td>
            <td className="excel-muted-cell">Monthly net pay</td>
            <td></td>
          </tr>
          <tr>
            <td className="excel-th-row">4</td>
            <td className="excel-label-cell">Monthly Essential Expenses</td>
            <td className="excel-muted-cell">Rent, groceries, utilities</td>
            <td>
              <input
                type="number"
                className="excel-cell-input mono"
                value={plan.cashflow.monthlyEssentialExpenses}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    cashflow: {
                      ...p.cashflow,
                      monthlyEssentialExpenses: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
              />
            </td>
            <td></td>
            <td className="excel-muted-cell mono">
              {formatCurrency(plan.cashflow.monthlyEssentialExpenses * 12)}/yr
            </td>
            <td></td>
          </tr>
          <tr>
            <td className="excel-th-row">5</td>
            <td className="excel-label-cell">Monthly Discretionary Spend</td>
            <td className="excel-muted-cell">Dining, travel, flexible</td>
            <td>
              <input
                type="number"
                className="excel-cell-input mono"
                value={plan.cashflow.monthlyDiscretionaryExpenses}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    cashflow: {
                      ...p.cashflow,
                      monthlyDiscretionaryExpenses: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
              />
            </td>
            <td></td>
            <td className="excel-muted-cell mono">
              {formatCurrency(plan.cashflow.monthlyDiscretionaryExpenses * 12)}/yr
            </td>
            <td></td>
          </tr>
          <tr>
            <td className="excel-th-row">6</td>
            <td className="excel-label-cell">Employer 401(k) Match</td>
            <td className="excel-muted-cell">% of Gross Salary</td>
            <td className="excel-muted-cell mono">
              {formatCurrency((plan.cashflow.annualGrossIncome * (plan.cashflow.employerMatchPct / 100)) / 12)}/mo cap
            </td>
            <td>
              <input
                type="number"
                step={0.5}
                className="excel-cell-input mono"
                value={plan.cashflow.employerMatchPct}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    cashflow: {
                      ...p.cashflow,
                      employerMatchPct: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
              />
            </td>
            <td className="excel-muted-cell">Free match limit</td>
            <td></td>
          </tr>
          <tr className="excel-total-row">
            <td className="excel-th-row">7</td>
            <td className="excel-label-cell">Monthly Investable Surplus</td>
            <td className="excel-muted-cell">Derived Formula</td>
            <FormulaCell
              value={`${formatCurrency(surplus.investableSurplus)}/mo`}
              emphasis={surplus.investableSurplus >= 0 ? 'positive' : 'negative'}
              isSelected={selectedCellRef === 'Inputs!C7'}
              onSelect={onSelectCell}
              onHover={onHoverCell}
              meta={{
                cellRef: 'Inputs!C7',
                label: 'Monthly Investable Surplus',
                formula: '=C3 - C4 - C5 - SUM(DebtPayments)',
                substituted: `${formatCurrency(resolvedTakeHome)} - ${formatCurrency(plan.cashflow.monthlyEssentialExpenses)} - ${formatCurrency(plan.cashflow.monthlyDiscretionaryExpenses)} - ${formatCurrency(totalDebtPay)} = ${formatCurrency(surplus.investableSurplus)}`,
                plainExplanation: 'Take-home pay remaining each month after bills and minimum debt payments.',
              }}
            />
            <td className="excel-muted-cell mono">{surplus.savingsRatePct}% rate</td>
            <td className="excel-muted-cell mono">{formatCurrency(surplus.investableSurplus * 12)}/yr</td>
            <td></td>
          </tr>

          {/* Section 2: Assets */}
          <tr className="excel-section-row">
            <td className="excel-th-row">8</td>
            <td colSpan={5}>ASSETS (CASH, RETIREMENT, STOCKS, PROPERTY)</td>
            <td style={{ textAlign: 'center' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={addAsset} title="Add asset row">
                <Plus size={14} />
              </button>
            </td>
          </tr>
          {plan.assets.map((asset, i) => (
            <tr key={asset.id}>
              <td className="excel-th-row">{9 + i}</td>
              <td>
                <input
                  className="excel-cell-input"
                  value={asset.name}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      assets: p.assets.map((a) =>
                        a.id === asset.id ? { ...a, name: e.target.value } : a,
                      ),
                    }))
                  }
                />
              </td>
              <td>
                <select
                  className="excel-cell-select"
                  value={asset.category}
                  onChange={(e) => {
                    const category = e.target.value as AssetCategory;
                    onUpdatePlan((p) => ({
                      ...p,
                      assets: p.assets.map((a) =>
                        a.id === asset.id
                          ? { ...a, category, isLiquid: category === 'cash' || category === 'brokerage' }
                          : a,
                      ),
                    }));
                  }}
                >
                  <option value="cash">cash</option>
                  <option value="retirement_401k">retirement_401k</option>
                  <option value="retirement_ira">retirement_ira</option>
                  <option value="brokerage">brokerage</option>
                  <option value="property">property</option>
                  <option value="other">other</option>
                </select>
              </td>
              <td>
                <input
                  type="number"
                  className="excel-cell-input mono"
                  value={asset.balance}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      assets: p.assets.map((a) =>
                        a.id === asset.id ? { ...a, balance: Math.max(0, Number(e.target.value) || 0) } : a,
                      ),
                    }))
                  }
                />
              </td>
              <td>
                <input
                  type="number"
                  step={0.2}
                  className="excel-cell-input mono"
                  value={asset.annualReturnPct}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      assets: p.assets.map((a) =>
                        a.id === asset.id ? { ...a, annualReturnPct: Number(e.target.value) || 0 } : a,
                      ),
                    }))
                  }
                />
              </td>
              <td>
                <label style={{ fontSize: 12, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <input
                    type="checkbox"
                    checked={asset.isLiquid}
                    onChange={(e) =>
                      onUpdatePlan((p) => ({
                        ...p,
                        assets: p.assets.map((a) =>
                          a.id === asset.id ? { ...a, isLiquid: e.target.checked } : a,
                        ),
                      }))
                    }
                  />
                  {asset.isLiquid ? 'Liquid' : 'Locked / Illiquid'}
                </label>
              </td>
              <td style={{ textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    onUpdatePlan((p) => ({
                      ...p,
                      assets: p.assets.filter((a) => a.id !== asset.id),
                    }))
                  }
                >
                  <Trash2 size={13} />
                </button>
              </td>
            </tr>
          ))}
          <tr className="excel-total-row">
            <td className="excel-th-row">{9 + plan.assets.length}</td>
            <td className="excel-label-cell">Total Assets</td>
            <td className="excel-muted-cell">Derived Formula</td>
            <FormulaCell
              value={formatCurrency(totalAssets)}
              emphasis="strong"
              isSelected={selectedCellRef === 'Inputs!TotalAssets'}
              onSelect={onSelectCell}
              onHover={onHoverCell}
              meta={{
                cellRef: 'Inputs!TotalAssets',
                label: 'Total Starting Assets',
                formula: `=SUM(C9:C${8 + plan.assets.length})`,
                substituted: `${plan.assets.map((a) => formatCurrency(a.balance)).join(' + ') || '$0'} = ${formatCurrency(totalAssets)}`,
                plainExplanation: 'Combined starting value across all entered asset accounts.',
              }}
            />
            <td></td>
            <td></td>
            <td></td>
          </tr>

          {/* Section 3: Liabilities */}
          <tr className="excel-section-row">
            <td className="excel-th-row">{10 + plan.assets.length}</td>
            <td colSpan={5}>LIABILITIES &amp; DEBT</td>
            <td style={{ textAlign: 'center' }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={addLiability} title="Add liability row">
                <Plus size={14} />
              </button>
            </td>
          </tr>
          {plan.liabilities.map((debt, idx) => (
            <tr key={debt.id}>
              <td className="excel-th-row">{11 + plan.assets.length + idx}</td>
              <td>
                <input
                  className="excel-cell-input"
                  value={debt.name}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      liabilities: p.liabilities.map((l) =>
                        l.id === debt.id ? { ...l, name: e.target.value } : l,
                      ),
                    }))
                  }
                />
              </td>
              <td>
                <select
                  className="excel-cell-select"
                  value={debt.category}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      liabilities: p.liabilities.map((l) =>
                        l.id === debt.id ? { ...l, category: e.target.value as LiabilityCategory } : l,
                      ),
                    }))
                  }
                >
                  <option value="credit_card">credit_card</option>
                  <option value="student_loan">student_loan</option>
                  <option value="auto">auto</option>
                  <option value="mortgage">mortgage</option>
                  <option value="other">other</option>
                </select>
              </td>
              <td>
                <input
                  type="number"
                  className="excel-cell-input mono"
                  value={debt.balance}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      liabilities: p.liabilities.map((l) =>
                        l.id === debt.id ? { ...l, balance: Math.max(0, Number(e.target.value) || 0) } : l,
                      ),
                    }))
                  }
                />
              </td>
              <td>
                <input
                  type="number"
                  step={0.1}
                  className="excel-cell-input mono"
                  value={debt.aprPct}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      liabilities: p.liabilities.map((l) =>
                        l.id === debt.id ? { ...l, aprPct: Math.max(0, Number(e.target.value) || 0) } : l,
                      ),
                    }))
                  }
                />
              </td>
              <td>
                <input
                  type="number"
                  className="excel-cell-input mono"
                  value={debt.monthlyPayment}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      liabilities: p.liabilities.map((l) =>
                        l.id === debt.id
                          ? { ...l, monthlyPayment: Math.max(0, Number(e.target.value) || 0) }
                          : l,
                      ),
                    }))
                  }
                />
              </td>
              <td style={{ textAlign: 'center' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    onUpdatePlan((p) => ({
                      ...p,
                      liabilities: p.liabilities.filter((l) => l.id !== debt.id),
                    }))
                  }
                >
                  <Trash2 size={13} />
                </button>
              </td>
            </tr>
          ))}
          <tr className="excel-total-row">
            <td className="excel-th-row">{11 + plan.assets.length + plan.liabilities.length}</td>
            <td className="excel-label-cell">Total Liabilities &amp; Net Worth</td>
            <td className="excel-muted-cell">Derived Formulas</td>
            <FormulaCell
              value={formatCurrency(totalDebt)}
              emphasis={totalDebt > 0 ? 'negative' : 'normal'}
              isSelected={selectedCellRef === 'Inputs!TotalDebt'}
              onSelect={onSelectCell}
              onHover={onHoverCell}
              meta={{
                cellRef: 'Inputs!TotalDebt',
                label: 'Total Liabilities',
                formula: `=SUM(DebtBalances)`,
                substituted: `${plan.liabilities.map((l) => formatCurrency(l.balance)).join(' + ') || '$0'} = ${formatCurrency(totalDebt)}`,
                plainExplanation: 'Total outstanding principal across all loans and cards.',
              }}
            />
            <FormulaCell
              value={formatCurrency(totalAssets - totalDebt)}
              emphasis="strong"
              isSelected={selectedCellRef === 'Inputs!NetWorth'}
              onSelect={onSelectCell}
              onHover={onHoverCell}
              meta={{
                cellRef: 'Inputs!NetWorth',
                label: 'Starting Net Worth',
                formula: '=Inputs!TotalAssets - Inputs!TotalDebt',
                substituted: `${formatCurrency(totalAssets)} - ${formatCurrency(totalDebt)} = ${formatCurrency(totalAssets - totalDebt)}`,
                plainExplanation: 'Your net worth today before the 5-year simulation begins.',
              }}
            />
            <td className="excel-muted-cell mono">{formatCurrency(totalDebtPay)}/mo min</td>
            <td></td>
          </tr>

          {/* Section 4: Risk, Geo, Goal & Simulation Parameters */}
          <tr className="excel-section-row">
            <td className="excel-th-row">{12 + plan.assets.length + plan.liabilities.length}</td>
            <td colSpan={6}>RISK PROFILE, GOAL &amp; SIMULATION VARIABLES</td>
          </tr>
          <tr>
            <td className="excel-th-row">{13 + plan.assets.length + plan.liabilities.length}</td>
            <td className="excel-label-cell">Age &amp; Geographic Tier</td>
            <td>
              <select
                className="excel-cell-select"
                value={plan.riskProfile.geoTier}
                onChange={(e) => {
                  const geoTier = e.target.value as GeoTier;
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: { ...p.riskProfile, geoTier },
                    levers: { ...p.levers, propertyTargetPrice: GEO_TIER_INFO[geoTier].defaultHomePrice },
                  }));
                }}
              >
                <option value="HCOL">HCOL</option>
                <option value="MCOL">MCOL</option>
                <option value="LCOL">LCOL</option>
              </select>
            </td>
            <td>
              <input
                type="number"
                className="excel-cell-input mono"
                value={plan.riskProfile.age}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: { ...p.riskProfile, age: Math.max(18, Number(e.target.value) || 18) },
                  }))
                }
              />
            </td>
            <FormulaCell
              value={`${risk.recommendedEmergencyMonths} mo target`}
              isSelected={selectedCellRef === 'Inputs!SafetyBuffer'}
              onSelect={onSelectCell}
              onHover={onHoverCell}
              meta={{
                cellRef: 'Inputs!SafetyBuffer',
                label: 'Recommended Emergency Buffer',
                formula: '=RiskScore(Age, Stability, Earners, Dependents, GeoTier)',
                substituted: `${risk.posture} → ${risk.recommendedEmergencyMonths} months = ${formatCurrency(risk.recommendedEmergencyAmount)}`,
                plainExplanation: 'Cash cushion required before investing aggressively, tuned to your life & city.',
              }}
            />
            <td className="excel-muted-cell">{risk.posture}</td>
            <td></td>
          </tr>
          <tr>
            <td className="excel-th-row">{14 + plan.assets.length + plan.liabilities.length}</td>
            <td className="excel-label-cell">Goal Target &amp; Timeline</td>
            <td>
              <select
                className="excel-cell-select"
                value={plan.goal.metric}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    goal: { ...p.goal, metric: e.target.value as GoalMetric },
                  }))
                }
              >
                <option value="net_worth">net_worth</option>
                <option value="liquid_assets">liquid_assets</option>
                <option value="invested_portfolio">invested_portfolio</option>
                <option value="debt_free">debt_free</option>
              </select>
            </td>
            <td>
              <input
                type="number"
                className="excel-cell-input mono"
                value={plan.goal.targetAmount}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    goal: { ...p.goal, targetAmount: Math.max(0, Number(e.target.value) || 0) },
                  }))
                }
              />
            </td>
            <td>
              <select
                className="excel-cell-select mono"
                value={plan.goal.targetYears}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    goal: {
                      ...p.goal,
                      targetYears: Number(e.target.value) as UserFinancialPlan['goal']['targetYears'],
                    },
                  }))
                }
              >
                <option value={1}>1 yr</option>
                <option value={2}>2 yrs</option>
                <option value={3}>3 yrs</option>
                <option value={4}>4 yrs</option>
                <option value={5}>5 yrs</option>
              </select>
            </td>
            <td>
              <input
                className="excel-cell-input"
                value={plan.goal.title}
                onChange={(e) =>
                  onUpdatePlan((p) => ({ ...p, goal: { ...p.goal, title: e.target.value } }))
                }
              />
            </td>
            <td></td>
          </tr>
          <tr>
            <td className="excel-th-row">{15 + plan.assets.length + plan.liabilities.length}</td>
            <td className="excel-label-cell">Strategy &amp; Market Levers</td>
            <td>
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
                <option value="steady_foundation">steady_foundation</option>
                <option value="tax_advantaged">tax_advantaged</option>
                <option value="debt_velocity">debt_velocity</option>
                <option value="property_path">property_path</option>
                <option value="growth_accelerator">growth_accelerator</option>
              </select>
            </td>
            <td>
              <input
                type="number"
                className="excel-cell-input mono"
                value={plan.levers.extraMonthlySavings}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    levers: { ...p.levers, extraMonthlySavings: Number(e.target.value) || 0 },
                  }))
                }
              />
            </td>
            <td>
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
                <option value="bear">bear (-2.5%)</option>
                <option value="base">base (0%)</option>
                <option value="bull">bull (+2.0%)</option>
              </select>
            </td>
            <td className="excel-muted-cell">
              Raise: {plan.levers.annualIncomeGrowthPct}% · Inflation: {plan.levers.inflationRatePct}%
            </td>
            <td></td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
