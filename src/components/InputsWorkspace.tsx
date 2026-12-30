import { useRef, useState } from 'react';
import { Copy, Download, Plus, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { STARTER_PRESETS } from '../data/presets';
import { GEO_TIER_INFO, resolveMonthlyTakeHome, scoreRiskProfile } from '../engine/riskProfile';
import { estimateMonthlyTakeHome } from '../engine/taxEstimator';
import type { SavedStoreState } from '../state/usePlannerState';
import type {
  AssetCategory,
  AssetItem,
  GeoTier,
  LiabilityCategory,
  LiabilityItem,
  UserFinancialPlan,
} from '../types/finance';
import { formatCurrency } from '../utils/format';

interface InputsWorkspaceProps {
  store: SavedStoreState;
  plan: UserFinancialPlan;
  onUpdatePlan: (updater: (prev: UserFinancialPlan) => UserFinancialPlan) => void;
  onReopenOnboarding: () => void;
  onSelectPlan: (id: string) => void;
  onCreateFromPreset: (presetId: string) => void;
  onApplyPresetToCurrent: (presetId: string) => void;
  onDuplicateActive: () => void;
  onDeletePlan: (id: string) => void;
  onImportJson: (json: string) => boolean;
}

export function InputsWorkspace({
  store,
  plan,
  onUpdatePlan,
  onReopenOnboarding,
  onSelectPlan,
  onCreateFromPreset,
  onApplyPresetToCurrent,
  onDuplicateActive,
  onDeletePlan,
  onImportJson,
}: InputsWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  const riskAssessment = scoreRiskProfile(
    plan.riskProfile,
    plan.cashflow,
    plan.assets,
    plan.liabilities,
  );
  const takeHomeEstimate = estimateMonthlyTakeHome(
    plan.cashflow.annualGrossIncome,
    plan.riskProfile.geoTier,
    plan.riskProfile.householdEarners,
  );
  const resolvedTakeHome = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);

  const addAsset = () => {
    const newAsset: AssetItem = {
      id: `asset-${Date.now()}`,
      name: 'New Investment Account',
      category: 'brokerage',
      balance: 5000,
      annualReturnPct: 7.0,
      monthlyContribution: 200,
      isLiquid: true,
    };
    onUpdatePlan((p) => ({ ...p, assets: [...p.assets, newAsset] }));
  };

  const updateAsset = (id: string, patch: Partial<AssetItem>) => {
    onUpdatePlan((p) => ({
      ...p,
      assets: p.assets.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  };

  const removeAsset = (id: string) => {
    onUpdatePlan((p) => ({ ...p, assets: p.assets.filter((a) => a.id !== id) }));
  };

  const addLiability = () => {
    const newDebt: LiabilityItem = {
      id: `debt-${Date.now()}`,
      name: 'New Loan / Card',
      category: 'student_loan',
      balance: 5000,
      aprPct: 6.5,
      monthlyPayment: 150,
    };
    onUpdatePlan((p) => ({ ...p, liabilities: [...p.liabilities, newDebt] }));
  };

  const updateLiability = (id: string, patch: Partial<LiabilityItem>) => {
    onUpdatePlan((p) => ({
      ...p,
      liabilities: p.liabilities.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const removeLiability = (id: string) => {
    onUpdatePlan((p) => ({ ...p, liabilities: p.liabilities.filter((l) => l.id !== id) }));
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${plan.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    file.text().then((txt) => {
      const ok = onImportJson(txt);
      setImportFeedback(ok ? 'Imported profile successfully.' : 'Invalid JSON profile file.');
      window.setTimeout(() => setImportFeedback(null), 3500);
    });
    e.target.value = '';
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      {/* Saved Profiles & Presets Bar */}
      <section className="card">
        <div className="card-header" style={{ marginBottom: 12 }}>
          <div>
            <h2 className="card-title">Saved Profiles &amp; Backups</h2>
            <p className="card-subtitle">
              All changes auto-save continuously to your browser and local `.local-data/profiles.json`
              so you never lose your entries.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button className="btn btn-secondary btn-sm" onClick={onReopenOnboarding}>
              Guided Setup
            </button>
            <button className="btn btn-secondary btn-sm" onClick={onDuplicateActive}>
              <Copy size={14} /> Duplicate Plan
            </button>
            <button className="btn btn-secondary btn-sm" onClick={handleExport}>
              <Download size={14} /> Export JSON
            </button>
            <button
              className="btn btn-secondary btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={14} /> Import JSON
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleFileChange}
            />
          </div>
        </div>

        {importFeedback && (
          <div className="badge badge-sage" style={{ marginBottom: 12 }}>
            {importFeedback}
          </div>
        )}

        <div className="form-grid-3" style={{ alignItems: 'end' }}>
          <div className="field-group">
            <label className="field-label" htmlFor="plan-name">
              Current Profile Name
            </label>
            <input
              id="plan-name"
              className="input-text"
              value={plan.name}
              onChange={(e) => onUpdatePlan((p) => ({ ...p, name: e.target.value }))}
            />
          </div>

          <div className="field-group">
            <label className="field-label">Switch Saved Profile</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <select
                className="input-select"
                value={store.activePlanId}
                onChange={(e) => onSelectPlan(e.target.value)}
              >
                {store.plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {store.plans.length > 1 && (
                <button
                  className="btn btn-secondary btn-sm"
                  title="Delete selected profile"
                  onClick={() => onDeletePlan(plan.id)}
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="field-group">
            <label className="field-label">Try a Starter Preset</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {STARTER_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  className="btn btn-secondary btn-sm"
                  onClick={() => onCreateFromPreset(preset.id)}
                  title={`Create new profile from ${preset.name}`}
                >
                  + {preset.name.split(' ')[0]}
                </button>
              ))}
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => onApplyPresetToCurrent(STARTER_PRESETS[0].id)}
              >
                Reset
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Cash Flow Parameters */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Monthly Cash Flow &amp; Employer Match</h2>
            <p className="card-subtitle">
              Enter monthly take-home pay (after taxes) and spending to compute your real investable
              surplus.
            </p>
          </div>
        </div>

        <div className="form-grid-3">
          <div className="field-group">
            <label className="field-label" htmlFor="cf-gross">
              Annual Gross Income ($)
            </label>
            <input
              id="cf-gross"
              type="number"
              className="input-num"
              value={plan.cashflow.annualGrossIncome}
              onChange={(e) =>
                onUpdatePlan((p) => ({
                  ...p,
                  cashflow: { ...p.cashflow, annualGrossIncome: Math.max(0, Number(e.target.value) || 0) },
                }))
              }
            />
            <span className="field-help">Used to calculate employer 401(k) match cap</span>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="cf-net">
              Monthly Take-Home Pay ($)
            </label>
            <input
              id="cf-net"
              type="number"
              className="input-num"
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
            <span className="field-help">
              <label style={{ cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <input
                  type="checkbox"
                  checked={plan.cashflow.autoEstimateTakeHome}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      cashflow: {
                        ...p.cashflow,
                        autoEstimateTakeHome: e.target.checked,
                        netMonthlyIncome: e.target.checked
                          ? takeHomeEstimate.estimatedMonthlyTakeHome
                          : resolvedTakeHome,
                      },
                    }))
                  }
                />
                Auto-estimate from salary (~{takeHomeEstimate.effectiveTaxRatePct}% tax)
              </label>
            </span>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="cf-match">
              Employer 401(k) Match (% of Gross)
            </label>
            <input
              id="cf-match"
              type="number"
              step={0.5}
              className="input-num"
              value={plan.cashflow.employerMatchPct}
              onChange={(e) =>
                onUpdatePlan((p) => ({
                  ...p,
                  cashflow: { ...p.cashflow, employerMatchPct: Math.max(0, Number(e.target.value) || 0) },
                }))
              }
            />
            <span className="field-help">e.g. 4% match adds {formatCurrency((plan.cashflow.annualGrossIncome * (plan.cashflow.employerMatchPct / 100)) / 12)}/mo</span>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="cf-essential">
              Monthly Essential Expenses ($)
            </label>
            <input
              id="cf-essential"
              type="number"
              className="input-num"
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
            <span className="field-help">Rent/utilities, groceries, healthcare, childcare</span>
          </div>

          <div className="field-group">
            <label className="field-label" htmlFor="cf-disc">
              Monthly Discretionary Spend ($)
            </label>
            <input
              id="cf-disc"
              type="number"
              className="input-num"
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
            <span className="field-help">Dining, travel, subscriptions, hobbies</span>
          </div>
        </div>
      </section>

      {/* Assets Table */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Assets</h2>
            <p className="card-subtitle">
              Cash, retirement accounts, brokerage stocks/ETFs, and property equity.
            </p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={addAsset}>
            <Plus size={14} /> Add Asset
          </button>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Account / Asset</th>
                <th>Category</th>
                <th>Balance ($)</th>
                <th>Est. Return (% / yr)</th>
                <th>Liquid?</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {plan.assets.map((asset) => (
                <tr key={asset.id}>
                  <td>
                    <input
                      className="input-text"
                      value={asset.name}
                      onChange={(e) => updateAsset(asset.id, { name: e.target.value })}
                    />
                  </td>
                  <td>
                    <select
                      className="input-select"
                      value={asset.category}
                      onChange={(e) => {
                        const category = e.target.value as AssetCategory;
                        updateAsset(asset.id, {
                          category,
                          isLiquid: category === 'cash' || category === 'brokerage',
                        });
                      }}
                    >
                      <option value="cash">Cash / HYSA</option>
                      <option value="retirement_401k">401(k)</option>
                      <option value="retirement_ira">Roth / Trad IRA</option>
                      <option value="brokerage">Taxable Stocks / ETFs</option>
                      <option value="property">Property / Real Estate</option>
                      <option value="other">Other Asset</option>
                    </select>
                  </td>
                  <td>
                    <input
                      type="number"
                      className="input-num"
                      value={asset.balance}
                      onChange={(e) =>
                        updateAsset(asset.id, { balance: Math.max(0, Number(e.target.value) || 0) })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step={0.2}
                      className="input-num"
                      value={asset.annualReturnPct}
                      onChange={(e) =>
                        updateAsset(asset.id, { annualReturnPct: Number(e.target.value) || 0 })
                      }
                    />
                  </td>
                  <td>
                    <input
                      type="checkbox"
                      checked={asset.isLiquid}
                      onChange={(e) => updateAsset(asset.id, { isLiquid: e.target.checked })}
                    />
                  </td>
                  <td>
                    <button
                      className="btn btn-ghost btn-sm"
                      onClick={() => removeAsset(asset.id)}
                      aria-label={`Remove ${asset.name}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Liabilities Table */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Liabilities &amp; Debt</h2>
            <p className="card-subtitle">
              Include credit cards, student loans, auto loans, and mortgages so interest drag is
              accurately modeled.
            </p>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={addLiability}>
            <Plus size={14} /> Add Liability
          </button>
        </div>

        <div className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Liability</th>
                <th>Category</th>
                <th>Balance ($)</th>
                <th>APR (%)</th>
                <th>Monthly Payment ($)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {plan.liabilities.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 18 }}>
                    No liabilities added. Click &ldquo;Add Liability&rdquo; if you carry loans or card balances.
                  </td>
                </tr>
              ) : (
                plan.liabilities.map((debt) => (
                  <tr key={debt.id}>
                    <td>
                      <input
                        className="input-text"
                        value={debt.name}
                        onChange={(e) => updateLiability(debt.id, { name: e.target.value })}
                      />
                    </td>
                    <td>
                      <select
                        className="input-select"
                        value={debt.category}
                        onChange={(e) =>
                          updateLiability(debt.id, { category: e.target.value as LiabilityCategory })
                        }
                      >
                        <option value="credit_card">Credit Card</option>
                        <option value="student_loan">Student Loan</option>
                        <option value="auto">Auto Loan</option>
                        <option value="mortgage">Mortgage</option>
                        <option value="other">Personal / Other</option>
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        className="input-num"
                        value={debt.balance}
                        onChange={(e) =>
                          updateLiability(debt.id, {
                            balance: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step={0.1}
                        className="input-num"
                        value={debt.aprPct}
                        onChange={(e) =>
                          updateLiability(debt.id, {
                            aprPct: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        className="input-num"
                        value={debt.monthlyPayment}
                        onChange={(e) =>
                          updateLiability(debt.id, {
                            monthlyPayment: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                      />
                    </td>
                    <td>
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => removeLiability(debt.id)}
                        aria-label={`Remove ${debt.name}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Risk & Geographic Profile */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Practical Risk &amp; Geographic Profile</h2>
            <p className="card-subtitle">
              Balances your age, income stability, dependents, and regional cost of living to set
              realistic cash buffers and investment guardrails.
            </p>
          </div>
          <span className="badge badge-terracotta">
            <ShieldAlert size={14} /> {riskAssessment.posture}
          </span>
        </div>

        <div className="goal-grid">
          <div className="form-grid-2">
            <div className="field-group">
              <label className="field-label" htmlFor="rp-age">
                Age
              </label>
              <input
                id="rp-age"
                type="number"
                className="input-num"
                value={plan.riskProfile.age}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: { ...p.riskProfile, age: Math.max(18, Number(e.target.value) || 18) },
                  }))
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label" htmlFor="rp-horizon">
                Long-Term Horizon (Years)
              </label>
              <input
                id="rp-horizon"
                type="number"
                className="input-num"
                value={plan.riskProfile.horizonYears}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: {
                      ...p.riskProfile,
                      horizonYears: Math.max(1, Number(e.target.value) || 5),
                    },
                  }))
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label">Socio-Economic Income Stability</label>
              <select
                className="input-select"
                value={plan.riskProfile.incomeStability}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: {
                      ...p.riskProfile,
                      incomeStability: e.target.value as UserFinancialPlan['riskProfile']['incomeStability'],
                    },
                  }))
                }
              >
                <option value="high">High (Tenured / Stable Salaried)</option>
                <option value="moderate">Moderate (Corporate / Tech Salaried)</option>
                <option value="variable">Variable (Commission / Freelance / Startup)</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">Household Earners</label>
              <select
                className="input-select"
                value={plan.riskProfile.householdEarners}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: {
                      ...p.riskProfile,
                      householdEarners: Number(e.target.value) as 1 | 2,
                    },
                  }))
                }
              >
                <option value={1}>Single Income</option>
                <option value={2}>Dual Income</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">Dependents (Children / Family)</label>
              <input
                type="number"
                min={0}
                className="input-num"
                value={plan.riskProfile.dependentsCount}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: {
                      ...p.riskProfile,
                      dependentsCount: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
              />
            </div>

            <div className="field-group">
              <label className="field-label">Upcoming 5-Yr Fixed Obligations ($)</label>
              <input
                type="number"
                step={1000}
                className="input-num"
                value={plan.riskProfile.upcomingObligations5Yr}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: {
                      ...p.riskProfile,
                      upcomingObligations5Yr: Math.max(0, Number(e.target.value) || 0),
                    },
                  }))
                }
              />
              <span className="field-help">Wedding, tuition, family support, relocation</span>
            </div>

            <div className="field-group">
              <label className="field-label">Geographic Cost-of-Living Tier</label>
              <select
                className="input-select"
                value={plan.riskProfile.geoTier}
                onChange={(e) => {
                  const geoTier = e.target.value as GeoTier;
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: { ...p.riskProfile, geoTier },
                    levers: {
                      ...p.levers,
                      propertyTargetPrice: GEO_TIER_INFO[geoTier].defaultHomePrice,
                    },
                  }));
                }}
              >
                <option value="HCOL">HCOL — High Cost (NYC, SF, Seattle)</option>
                <option value="MCOL">MCOL — Moderate Cost (Austin, Denver, Chicago)</option>
                <option value="LCOL">LCOL — Low Cost / Remote-Flexible</option>
              </select>
            </div>

            <div className="field-group">
              <label className="field-label">Housing &amp; Geo Constraint</label>
              <select
                className="input-select"
                value={plan.riskProfile.housingStatus}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: {
                      ...p.riskProfile,
                      housingStatus: e.target.value as UserFinancialPlan['riskProfile']['housingStatus'],
                    },
                  }))
                }
              >
                <option value="rent">Renting (Flexible)</option>
                <option value="planning_to_buy">Planning to Buy within 5 Years</option>
                <option value="own">Current Homeowner</option>
              </select>
            </div>

            <div className="field-group" style={{ gridColumn: '1 / -1' }}>
              <div className="control-label">
                <span>Subjective Drawdown Comfort (1 = Cautious, 5 = Aggressive)</span>
                <span className="mono">{plan.riskProfile.subjectiveTolerance} / 5</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                step={1}
                value={plan.riskProfile.subjectiveTolerance}
                onChange={(e) =>
                  onUpdatePlan((p) => ({
                    ...p,
                    riskProfile: {
                      ...p.riskProfile,
                      subjectiveTolerance: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                    },
                  }))
                }
              />
            </div>
          </div>

          {/* Right: Live Practical Assessment */}
          <div className="inspector-panel">
            <div>
              <div className="stat-label">Composite Risk Posture</div>
              <h3 style={{ fontSize: 22, marginTop: 2 }}>{riskAssessment.posture}</h3>
              <p className="card-subtitle">{riskAssessment.summary}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div className="control-label">
                  <span>Structural Risk Capacity</span>
                  <span className="mono">{riskAssessment.capacityScore} / 100</span>
                </div>
                <div className="risk-meter-track">
                  <div
                    className="risk-meter-fill"
                    style={{ width: `${riskAssessment.capacityScore}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="control-label">
                  <span>Psychological Risk Tolerance</span>
                  <span className="mono">{riskAssessment.toleranceScore} / 100</span>
                </div>
                <div className="risk-meter-track">
                  <div
                    className="risk-meter-fill"
                    style={{ width: `${riskAssessment.toleranceScore}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="inspector-metrics">
              <div className="mini-metric">
                <div className="mini-metric-label">Target Runway</div>
                <div className="mini-metric-val">{riskAssessment.recommendedEmergencyMonths} mo</div>
              </div>
              <div className="mini-metric">
                <div className="mini-metric-label">Target Cash</div>
                <div className="mini-metric-val">
                  {formatCurrency(riskAssessment.recommendedEmergencyAmount, true)}
                </div>
              </div>
              <div className="mini-metric">
                <div className="mini-metric-label">Target Mix</div>
                <div className="mini-metric-val">
                  {riskAssessment.targetEquitiesPct}/{riskAssessment.targetFixedCashPct}
                </div>
              </div>
            </div>

            <div>
              <div className="stat-label" style={{ marginBottom: 6 }}>
                Practical Guardrails
              </div>
              <ul className="clean-list">
                {riskAssessment.constraints.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
