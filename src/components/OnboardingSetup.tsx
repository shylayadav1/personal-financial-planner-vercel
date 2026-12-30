import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import { STARTER_PRESETS } from '../data/presets';
import { GEO_TIER_INFO, resolveMonthlyTakeHome, scoreRiskProfile } from '../engine/riskProfile';
import { getBaselineMonthlySurplus } from '../engine/simulator';
import { estimateMonthlyTakeHome } from '../engine/taxEstimator';
import type {
  AssetCategory,
  GeoTier,
  GoalMetric,
  LiabilityCategory,
  UserFinancialPlan,
} from '../types/finance';
import { formatCurrency } from '../utils/format';
import { InfoTip } from './InfoTip';

interface OnboardingSetupProps {
  plan: UserFinancialPlan;
  onUpdatePlan: (updater: (prev: UserFinancialPlan) => UserFinancialPlan) => void;
  onComplete: () => void;
  onUsePreset: (presetId: string) => void;
}

const STEPS = [
  { id: 0, label: '1. Pay & Spending' },
  { id: 1, label: '2. Savings & Debt' },
  { id: 2, label: '3. Life & Comfort' },
  { id: 3, label: '4. Your Goal' },
];

const TOLERANCE_CHOICES: { value: 1 | 2 | 3 | 4 | 5; label: string; sub: string }[] = [
  { value: 1, label: 'Protect it all', sub: 'I’d lose sleep and want to sell right away' },
  { value: 2, label: 'Mostly cautious', sub: 'Small dips are fine, big swings stress me out' },
  { value: 3, label: 'Stay calm & wait', sub: 'I can ignore dips and wait for recovery' },
  { value: 4, label: 'Comfortable with growth', sub: 'Short-term drops don’t bother me much' },
  { value: 5, label: 'Buy more on sale', sub: 'I’d happily invest extra during a downturn' },
];

export function OnboardingSetup({
  plan,
  onUpdatePlan,
  onComplete,
  onUsePreset,
}: OnboardingSetupProps) {
  const [step, setStep] = useState(0);
  const [showCustomRates, setShowCustomRates] = useState(false);

  const surplusInfo = getBaselineMonthlySurplus(plan);
  const takeHomeEstimate = estimateMonthlyTakeHome(
    plan.cashflow.annualGrossIncome,
    plan.riskProfile.geoTier,
    plan.riskProfile.householdEarners,
  );
  const effectiveNetMonthly = resolveMonthlyTakeHome(plan.cashflow, plan.riskProfile);
  const totalAssets = plan.assets.reduce((s, a) => s + Math.max(0, a.balance), 0);
  const totalDebt = plan.liabilities.reduce((s, l) => s + Math.max(0, l.balance), 0);
  const currentNetWorth = totalAssets - totalDebt;
  const riskPreview = scoreRiskProfile(
    plan.riskProfile,
    plan.cashflow,
    plan.assets,
    plan.liabilities,
  );

  const getAssetBalance = (cat: AssetCategory) =>
    plan.assets.find((a) => a.category === cat)?.balance ?? 0;

  const getAssetReturn = (cat: AssetCategory, fallback: number) =>
    plan.assets.find((a) => a.category === cat)?.annualReturnPct ?? fallback;

  const setBucketAsset = (
    cat: AssetCategory,
    defaultName: string,
    balance: number,
    annualReturnPct: number,
    isLiquid: boolean,
  ) => {
    onUpdatePlan((p) => {
      const idx = p.assets.findIndex((a) => a.category === cat);
      if (idx >= 0) {
        return {
          ...p,
          assets: p.assets.map((a, i) =>
            i === idx ? { ...a, balance, annualReturnPct } : a,
          ),
        };
      }
      return {
        ...p,
        assets: [
          ...p.assets,
          {
            id: `a-${cat}-${Date.now()}`,
            name: defaultName,
            category: cat,
            balance,
            annualReturnPct,
            monthlyContribution: 0,
            isLiquid,
          },
        ],
      };
    });
  };

  const getDebt = (cat: LiabilityCategory) =>
    plan.liabilities.find((l) => l.category === cat);

  const toggleOrUpdateDebt = (
    cat: LiabilityCategory,
    defaultName: string,
    defaultApr: number,
    enabled: boolean,
    patch?: { balance?: number; aprPct?: number; monthlyPayment?: number },
  ) => {
    onUpdatePlan((p) => {
      const existing = p.liabilities.find((l) => l.category === cat);
      if (!enabled) {
        return { ...p, liabilities: p.liabilities.filter((l) => l.category !== cat) };
      }
      if (existing) {
        return {
          ...p,
          liabilities: p.liabilities.map((l) =>
            l.category === cat ? { ...l, ...patch } : l,
          ),
        };
      }
      return {
        ...p,
        liabilities: [
          ...p.liabilities,
          {
            id: `l-${cat}-${Date.now()}`,
            name: defaultName,
            category: cat,
            balance: patch?.balance ?? 0,
            aprPct: patch?.aprPct ?? defaultApr,
            monthlyPayment: patch?.monthlyPayment ?? 0,
          },
        ],
      };
    });
  };

  const ccDebt = getDebt('credit_card');
  const studentDebt = getDebt('student_loan');
  const autoDebt = getDebt('auto');

  return (
    <div className="onboarding-shell">
      <div className="onboarding-intro">
        <div className="badge badge-terracotta">
          <Sparkles size={13} /> First-Time Setup · Saved Automatically
        </div>
        <h1 className="onboarding-title">
          Let&apos;s map your financial starting point in 4 simple steps.
        </h1>
        <p className="card-subtitle" style={{ fontSize: 15, maxWidth: 640 }}>
          No finance degree needed—just share your ballpark numbers. We handle taxes, compounding,
          and risk math under the hood, and save everything automatically.
        </p>
      </div>

      <div className="stepper" role="tablist" aria-label="Setup steps">
        {STEPS.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={step === s.id}
            className={`step-pill ${step === s.id ? 'active' : step > s.id ? 'completed' : ''}`}
            onClick={() => setStep(s.id)}
          >
            {step > s.id ? <Check size={13} /> : null}
            {s.label}
          </button>
        ))}
      </div>

      <div className="onboarding-live-strip">
        <div>
          <span className="stat-label" style={{ marginRight: 8 }}>Net Worth Today</span>
          <strong className="mono">{formatCurrency(currentNetWorth)}</strong>
        </div>
        <div>
          <span className="stat-label" style={{ marginRight: 8 }}>Est. Monthly Surplus</span>
          <strong
            className="mono"
            style={{
              color:
                surplusInfo.investableSurplus >= 0 ? 'var(--status-sage)' : 'var(--status-crimson)',
            }}
          >
            {formatCurrency(surplusInfo.investableSurplus)}/mo
          </strong>
        </div>
        <div>
          <span className="stat-label" style={{ marginRight: 8 }}>Fit</span>
          <strong>{riskPreview.posture}</strong>
        </div>
      </div>

      <section className="card">
        {step === 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <h2 className="card-title">1. Income &amp; Everyday Spending</h2>
              <p className="card-subtitle">
                Enter your pre-tax salary and city tier—we&apos;ll estimate taxes and take-home pay
                automatically.
              </p>
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label" htmlFor="ob-gross">
                  Annual Salary Before Taxes ($)
                </label>
                <input
                  id="ob-gross"
                  type="number"
                  className="input-num"
                  placeholder="e.g. 85000"
                  value={plan.cashflow.annualGrossIncome || ''}
                  onChange={(e) => {
                    const annualGrossIncome = Math.max(0, Number(e.target.value) || 0);
                    const est = estimateMonthlyTakeHome(
                      annualGrossIncome,
                      plan.riskProfile.geoTier,
                      plan.riskProfile.householdEarners,
                    ).estimatedMonthlyTakeHome;
                    onUpdatePlan((p) => ({
                      ...p,
                      cashflow: {
                        ...p.cashflow,
                        annualGrossIncome,
                        netMonthlyIncome: p.cashflow.autoEstimateTakeHome
                          ? est
                          : p.cashflow.netMonthlyIncome,
                      },
                    }));
                  }}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ob-geo-step1">
                  Where You Live (Cost of Living)
                </label>
                <select
                  id="ob-geo-step1"
                  className="input-select"
                  value={plan.riskProfile.geoTier}
                  onChange={(e) => {
                    const geoTier = e.target.value as GeoTier;
                    const est = estimateMonthlyTakeHome(
                      plan.cashflow.annualGrossIncome,
                      geoTier,
                      plan.riskProfile.householdEarners,
                    ).estimatedMonthlyTakeHome;
                    onUpdatePlan((p) => ({
                      ...p,
                      riskProfile: { ...p.riskProfile, geoTier },
                      cashflow: {
                        ...p.cashflow,
                        netMonthlyIncome: p.cashflow.autoEstimateTakeHome
                          ? est
                          : p.cashflow.netMonthlyIncome,
                      },
                      levers: {
                        ...p.levers,
                        propertyTargetPrice: GEO_TIER_INFO[geoTier].defaultHomePrice,
                      },
                    }));
                  }}
                >
                  <option value="HCOL">Big / High-Cost City (NYC, SF, Seattle, Boston)</option>
                  <option value="MCOL">Mid-Cost City (Austin, Denver, Chicago, Atlanta)</option>
                  <option value="LCOL">Lower-Cost City / Remote-Flexible</option>
                </select>
              </div>

              {/* Auto-estimated Take-Home banner */}
              <div
                style={{
                  gridColumn: '1 / -1',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 10,
                  padding: '12px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 10,
                }}
              >
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500 }}>
                    Monthly Take-Home Pay:{' '}
                    <span className="mono" style={{ color: 'var(--accent-terracotta-dark)' }}>
                      {formatCurrency(effectiveNetMonthly)}/mo
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {plan.cashflow.autoEstimateTakeHome
                      ? `Auto-estimated (~${takeHomeEstimate.effectiveTaxRatePct}% federal, FICA & ${plan.riskProfile.geoTier} state taxes)`
                      : 'Using your exact entered take-home paycheck'}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    onUpdatePlan((p) => ({
                      ...p,
                      cashflow: {
                        ...p.cashflow,
                        autoEstimateTakeHome: !p.cashflow.autoEstimateTakeHome,
                        netMonthlyIncome: !p.cashflow.autoEstimateTakeHome
                          ? takeHomeEstimate.estimatedMonthlyTakeHome
                          : effectiveNetMonthly,
                      },
                    }))
                  }
                >
                  {plan.cashflow.autoEstimateTakeHome
                    ? 'Enter exact paycheck instead'
                    : 'Auto-estimate from salary'}
                </button>
              </div>

              {!plan.cashflow.autoEstimateTakeHome && (
                <div className="field-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="field-label" htmlFor="ob-net-manual">
                    Exact Monthly Take-Home Pay ($)
                  </label>
                  <input
                    id="ob-net-manual"
                    type="number"
                    className="input-num"
                    value={plan.cashflow.netMonthlyIncome || ''}
                    onChange={(e) =>
                      onUpdatePlan((p) => ({
                        ...p,
                        cashflow: {
                          ...p.cashflow,
                          netMonthlyIncome: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                  />
                </div>
              )}

              <div className="field-group">
                <label className="field-label" htmlFor="ob-ess">
                  Monthly Must-Pay Bills ($)
                </label>
                <input
                  id="ob-ess"
                  type="number"
                  className="input-num"
                  placeholder="Rent, groceries, utilities, transit"
                  value={plan.cashflow.monthlyEssentialExpenses || ''}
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
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ob-disc">
                  Monthly Fun &amp; Flexible Spending ($)
                </label>
                <input
                  id="ob-disc"
                  type="number"
                  className="input-num"
                  placeholder="Dining out, travel, shopping"
                  value={plan.cashflow.monthlyDiscretionaryExpenses || ''}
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
              </div>

              <div className="field-group" style={{ gridColumn: '1 / -1' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <label className="field-label" htmlFor="ob-match">
                    Employer 401(k) Match (% of Salary)
                  </label>
                  <InfoTip
                    label="What is a 401(k) match?"
                    explanation="Many employers put free extra money into your retirement account when you contribute (e.g., 4% match = an instant 100% bonus return on up to 4% of your salary)."
                  />
                </div>
                <input
                  id="ob-match"
                  type="number"
                  step={0.5}
                  className="input-num"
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
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <h2 className="card-title">2. What You Have &amp; What You Owe</h2>
                <p className="card-subtitle">
                  Just fill in ballpark balances—we apply realistic interest &amp; growth assumptions
                  automatically.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setShowCustomRates((v) => !v)}
              >
                {showCustomRates ? 'Hide growth rates' : 'Customize growth rates'}
              </button>
            </div>

            <div className="form-grid-2">
              <div className="question-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="field-label" htmlFor="card-cash">Cash, Checking &amp; Savings ($)</label>
                  <InfoTip
                    label="HYSA vs checking"
                    explanation="Regular checking pays ~0.1–0.5%, whereas a High-Yield Savings Account (HYSA) pays ~4% while staying 100% accessible."
                  />
                </div>
                <input
                  id="card-cash"
                  type="number"
                  className="input-num"
                  placeholder="0"
                  value={getAssetBalance('cash') || ''}
                  onChange={(e) =>
                    setBucketAsset(
                      'cash',
                      'Cash / High-Yield Savings',
                      Math.max(0, Number(e.target.value) || 0),
                      getAssetReturn('cash', 4.1),
                      true,
                    )
                  }
                />
                {showCustomRates && (
                  <div className="field-help">
                    Annual yield %:{' '}
                    <input
                      type="number"
                      step={0.2}
                      className="input-num"
                      style={{ width: 78, display: 'inline-block', padding: '3px 6px' }}
                      value={getAssetReturn('cash', 4.1)}
                      onChange={(e) =>
                        setBucketAsset('cash', 'Cash / High-Yield Savings', getAssetBalance('cash'), Number(e.target.value) || 0, true)
                      }
                    />
                  </div>
                )}
              </div>

              <div className="question-card">
                <label className="field-label" htmlFor="card-401k">Workplace 401(k) / 403(b) ($)</label>
                <input
                  id="card-401k"
                  type="number"
                  className="input-num"
                  placeholder="0"
                  value={getAssetBalance('retirement_401k') || ''}
                  onChange={(e) =>
                    setBucketAsset(
                      'retirement_401k',
                      '401(k) Retirement',
                      Math.max(0, Number(e.target.value) || 0),
                      getAssetReturn('retirement_401k', 7.5),
                      false,
                    )
                  }
                />
                {showCustomRates && (
                  <div className="field-help">
                    Est. annual growth %:{' '}
                    <input
                      type="number"
                      step={0.2}
                      className="input-num"
                      style={{ width: 78, display: 'inline-block', padding: '3px 6px' }}
                      value={getAssetReturn('retirement_401k', 7.5)}
                      onChange={(e) =>
                        setBucketAsset('retirement_401k', '401(k) Retirement', getAssetBalance('retirement_401k'), Number(e.target.value) || 0, false)
                      }
                    />
                  </div>
                )}
              </div>

              <div className="question-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <label className="field-label" htmlFor="card-ira">Roth or Traditional IRA ($)</label>
                  <InfoTip
                    label="What's an IRA?"
                    explanation="An Individual Retirement Account you open yourself. Roth IRA growth is 100% tax-free in retirement."
                  />
                </div>
                <input
                  id="card-ira"
                  type="number"
                  className="input-num"
                  placeholder="0"
                  value={getAssetBalance('retirement_ira') || ''}
                  onChange={(e) =>
                    setBucketAsset(
                      'retirement_ira',
                      'Roth / Traditional IRA',
                      Math.max(0, Number(e.target.value) || 0),
                      getAssetReturn('retirement_ira', 7.5),
                      false,
                    )
                  }
                />
              </div>

              <div className="question-card">
                <label className="field-label" htmlFor="card-brok">Stocks, ETFs &amp; Brokerage ($)</label>
                <input
                  id="card-brok"
                  type="number"
                  className="input-num"
                  placeholder="0"
                  value={getAssetBalance('brokerage') || ''}
                  onChange={(e) =>
                    setBucketAsset(
                      'brokerage',
                      'Stocks / Index Brokerage',
                      Math.max(0, Number(e.target.value) || 0),
                      getAssetReturn('brokerage', 7.5),
                      true,
                    )
                  }
                />
              </div>
            </div>

            <div style={{ marginTop: 4 }}>
              <h3 style={{ fontSize: 18, marginBottom: 8 }}>Do you have any debt or loans?</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <button
                  type="button"
                  className={`btn btn-sm ${ccDebt ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() =>
                    toggleOrUpdateDebt('credit_card', 'Credit Card Balance', 20.0, !ccDebt, {
                      balance: 2000,
                      monthlyPayment: 100,
                    })
                  }
                >
                  {ccDebt ? '✓ Credit Card Debt' : '+ Credit Card Debt'}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${studentDebt ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() =>
                    toggleOrUpdateDebt('student_loan', 'Student Loans', 5.8, !studentDebt, {
                      balance: 20000,
                      monthlyPayment: 250,
                    })
                  }
                >
                  {studentDebt ? '✓ Student Loans' : '+ Student Loans'}
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${autoDebt ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() =>
                    toggleOrUpdateDebt('auto', 'Car Loan', 6.5, !autoDebt, {
                      balance: 12000,
                      monthlyPayment: 320,
                    })
                  }
                >
                  {autoDebt ? '✓ Car / Personal Loan' : '+ Car / Personal Loan'}
                </button>
              </div>

              {plan.liabilities.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {plan.liabilities.map((debt) => (
                    <div className="question-card" key={debt.id}>
                      <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>
                        {debt.name}
                      </div>
                      <div className="form-grid-3">
                        <div className="field-group">
                          <label className="field-label">Balance ($)</label>
                          <input
                            type="number"
                            className="input-num"
                            value={debt.balance || ''}
                            onChange={(e) =>
                              toggleOrUpdateDebt(debt.category, debt.name, debt.aprPct, true, {
                                balance: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </div>
                        <div className="field-group">
                          <label className="field-label">Interest Rate (APR %)</label>
                          <input
                            type="number"
                            step={0.1}
                            className="input-num"
                            value={debt.aprPct}
                            onChange={(e) =>
                              toggleOrUpdateDebt(debt.category, debt.name, debt.aprPct, true, {
                                aprPct: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </div>
                        <div className="field-group">
                          <label className="field-label">Monthly Payment ($)</label>
                          <input
                            type="number"
                            className="input-num"
                            value={debt.monthlyPayment || ''}
                            onChange={(e) =>
                              toggleOrUpdateDebt(debt.category, debt.name, debt.aprPct, true, {
                                monthlyPayment: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 2 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <h2 className="card-title">3. Real-Life Context &amp; Risk Comfort</h2>
              <p className="card-subtitle">
                Everyday questions so we recommend a cash cushion and growth path that actually fits
                your life.
              </p>
            </div>

            <div className="form-grid-2">
              <div className="field-group">
                <label className="field-label" htmlFor="ob-age">Your Age</label>
                <input
                  id="ob-age"
                  type="number"
                  className="input-num"
                  value={plan.riskProfile.age}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      riskProfile: {
                        ...p.riskProfile,
                        age: Math.max(18, Number(e.target.value) || 18),
                      },
                    }))
                  }
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ob-stability">How secure is your job right now?</label>
                <select
                  id="ob-stability"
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
                  <option value="high">Very steady (government, healthcare, tenured)</option>
                  <option value="moderate">Normal salaried job (corporate / tech)</option>
                  <option value="variable">Variable (freelance, commission, early startup)</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ob-earners">Do you split bills or support anyone?</label>
                <select
                  id="ob-earners"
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
                  <option value={1}>Just my income</option>
                  <option value={2}>Dual-income household</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ob-deps">People depending on your income</label>
                <input
                  id="ob-deps"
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
                <label className="field-label" htmlFor="ob-cash-need">How soon might you need a big chunk of this cash?</label>
                <select
                  id="ob-cash-need"
                  className="input-select"
                  value={plan.riskProfile.cashNeedHorizon}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({
                      ...p,
                      riskProfile: {
                        ...p.riskProfile,
                        cashNeedHorizon: e.target.value as UserFinancialPlan['riskProfile']['cashNeedHorizon'],
                      },
                    }))
                  }
                >
                  <option value="soon_1_2yr">Within 1–2 years (move, wedding, car, home)</option>
                  <option value="medium_3_5yr">In 3–5 years</option>
                  <option value="long_5plus">Not for 5+ years (pure wealth building)</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ob-housing">Thinking about buying a home in 5 years?</label>
                <select
                  id="ob-housing"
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
                  <option value="rent">No, planning to keep renting</option>
                  <option value="planning_to_buy">Yes, hoping to buy within 5 years</option>
                  <option value="own">Already own a home</option>
                </select>
              </div>

              <div className="field-group" style={{ gridColumn: '1 / -1' }}>
                <label className="field-label">
                  If your investments dropped 20% tomorrow, what would you do?
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8, marginTop: 4 }}>
                  {TOLERANCE_CHOICES.map((c) => {
                    const active = plan.riskProfile.subjectiveTolerance === c.value;
                    return (
                      <button
                        key={c.value}
                        type="button"
                        className={`choice-tile ${active ? 'active' : ''}`}
                        onClick={() =>
                          onUpdatePlan((p) => ({
                            ...p,
                            riskProfile: { ...p.riskProfile, subjectiveTolerance: c.value },
                          }))
                        }
                      >
                        <div style={{ fontWeight: 600, fontSize: 13 }}>{c.label}</div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                          {c.sub}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <h2 className="card-title">4. Pick Your Main Financial Goal</h2>
              <p className="card-subtitle">
                We&apos;ll show whether you&apos;re on track and the exact monthly &amp; yearly
                amount to invest.
              </p>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {[
                { label: '$150k Net Worth (5 yr)', title: 'Reach $150k Net Worth in 5 Years', metric: 'net_worth' as GoalMetric, amount: 150000, years: 5 as const },
                { label: '$60k Home Down Payment (3 yr)', title: 'Save $60k Liquid for a Home', metric: 'liquid_assets' as GoalMetric, amount: 60000, years: 3 as const },
                { label: 'Debt-Free (3 yr)', title: 'Pay Off All Non-Mortgage Debt', metric: 'debt_free' as GoalMetric, amount: 0, years: 3 as const },
              ].map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() =>
                    onUpdatePlan((p) => ({
                      ...p,
                      goal: {
                        title: tpl.title,
                        metric: tpl.metric,
                        targetAmount: tpl.amount,
                        targetYears: tpl.years,
                      },
                    }))
                  }
                >
                  {tpl.label}
                </button>
              ))}
            </div>

            <div className="form-grid-2">
              <div className="field-group" style={{ gridColumn: '1 / -1' }}>
                <label className="field-label" htmlFor="ob-goal-title">Goal Name</label>
                <input
                  id="ob-goal-title"
                  className="input-text"
                  value={plan.goal.title}
                  onChange={(e) =>
                    onUpdatePlan((p) => ({ ...p, goal: { ...p.goal, title: e.target.value } }))
                  }
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ob-goal-metric">What are we measuring?</label>
                <select
                  id="ob-goal-metric"
                  className="input-select"
                  value={plan.goal.metric}
                  onChange={(e) => {
                    const metric = e.target.value as GoalMetric;
                    onUpdatePlan((p) => ({
                      ...p,
                      goal: {
                        ...p.goal,
                        metric,
                        targetAmount: metric === 'debt_free' ? 0 : p.goal.targetAmount || 150000,
                      },
                    }));
                  }}
                >
                  <option value="net_worth">Total Net Worth (Everything owned minus debt)</option>
                  <option value="liquid_assets">Accessible Cash &amp; Stocks (Not locked in 401k)</option>
                  <option value="invested_portfolio">Total Invested Portfolio</option>
                  <option value="debt_free">Become Debt-Free ($0 loans)</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="ob-goal-years">Timeline</label>
                <select
                  id="ob-goal-years"
                  className="input-select"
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
                  <option value={1}>1 Year</option>
                  <option value={2}>2 Years</option>
                  <option value={3}>3 Years</option>
                  <option value={4}>4 Years</option>
                  <option value={5}>5 Years</option>
                </select>
              </div>

              {plan.goal.metric !== 'debt_free' && (
                <div className="field-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="field-label" htmlFor="ob-goal-amt">Target Amount ($)</label>
                  <input
                    id="ob-goal-amt"
                    type="number"
                    step={5000}
                    className="input-num"
                    value={plan.goal.targetAmount}
                    onChange={(e) =>
                      onUpdatePlan((p) => ({
                        ...p,
                        goal: {
                          ...p.goal,
                          targetAmount: Math.max(0, Number(e.target.value) || 0),
                        },
                      }))
                    }
                  />
                </div>
              )}
            </div>
          </div>
        )}

        <div className="onboarding-footer">
          <div>
            {step > 0 ? (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                <ArrowLeft size={15} /> Back
              </button>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                  Just browsing? Load sample:
                </span>
                {STARTER_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => onUsePreset(preset.id)}
                  >
                    {preset.name.split(' ')[0]} {preset.name.split(' ')[1]}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div>
            {step < STEPS.length - 1 ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
              >
                Continue <ArrowRight size={15} />
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={onComplete}>
                See My Plan &amp; Future Tree <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
