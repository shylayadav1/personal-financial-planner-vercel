import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Compass,
  Info,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import type {
  FinancialGoal,
  GoalEvaluation,
  GoalMetric,
  OpportunityLever,
  RiskWarning,
} from '../types/finance';
import { formatCurrency } from '../utils/format';
import { InfoTip } from './InfoTip';

interface GoalAndInvestmentCardProps {
  goal: FinancialGoal;
  evaluation: GoalEvaluation;
  opportunities: OpportunityLever[];
  warnings: RiskWarning[];
  onChangeGoal: (next: FinancialGoal) => void;
  onApplyOpportunity: (id: string) => void;
  onGoToTree: () => void;
}

const STATUS_META: Record<
  GoalEvaluation['status'],
  { label: string; className: string }
> = {
  ahead: { label: 'Ahead of Track', className: 'badge-sage' },
  on_track: { label: 'On Track', className: 'badge-sage' },
  slightly_behind: { label: 'Slightly Behind', className: 'badge-amber' },
  at_risk: { label: 'Needs Adjustment', className: 'badge-crimson' },
};

export function GoalAndInvestmentCard({
  goal,
  evaluation,
  opportunities,
  warnings,
  onChangeGoal,
  onApplyOpportunity,
  onGoToTree,
}: GoalAndInvestmentCardProps) {
  const badge = STATUS_META[evaluation.status];
  const totalWaterfall = Math.max(
    1,
    evaluation.waterfall.reduce((s, step) => s + step.monthlyAmount, 0),
  );

  const topMoves = opportunities.slice(0, 3);
  const topWarnings = warnings.slice(0, 2);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      {/* Main Calm Goal & Waterfall Card */}
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">Your Goal &amp; Monthly Plan</h2>
            <p className="card-subtitle">
              See whether your current saving pace gets you there—and where each dollar goes first.
            </p>
          </div>
          <span className={`badge ${badge.className}`}>
            {evaluation.status === 'ahead' || evaluation.status === 'on_track' ? (
              <CheckCircle2 size={14} />
            ) : (
              <Compass size={14} />
            )}
            {badge.label}
          </span>
        </div>

        <div className="goal-grid">
          {/* Left: Goal + Required Monthly/Annual */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 12,
                padding: 16,
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ fontSize: 14.5, color: 'var(--text-primary)', lineHeight: 1.55 }}>
                {evaluation.summary}
              </div>

              <div className="inspector-metrics">
                <div className="mini-metric">
                  <div className="mini-metric-label">Invest / Month</div>
                  <div className="mini-metric-val" style={{ color: 'var(--accent-terracotta-dark)' }}>
                    {formatCurrency(evaluation.requiredMonthlyInvestment)}
                  </div>
                </div>
                <div className="mini-metric">
                  <div className="mini-metric-label">Invest / Year</div>
                  <div className="mini-metric-val">
                    {formatCurrency(evaluation.requiredAnnualInvestment)}
                  </div>
                </div>
                <div className="mini-metric">
                  <div className="mini-metric-label">Your Surplus</div>
                  <div className="mini-metric-val" style={{ color: 'var(--status-sage)' }}>
                    {formatCurrency(evaluation.currentMonthlyCapacity)}/mo
                  </div>
                </div>
              </div>
            </div>

            <div className="form-grid-2">
              <div className="field-group" style={{ gridColumn: '1 / -1' }}>
                <label className="field-label" htmlFor="goal-title">
                  Goal Name
                </label>
                <input
                  id="goal-title"
                  className="input-text"
                  value={goal.title}
                  onChange={(e) => onChangeGoal({ ...goal, title: e.target.value })}
                />
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="goal-metric">
                  What You&apos;re Measuring
                </label>
                <select
                  id="goal-metric"
                  className="input-select"
                  value={goal.metric}
                  onChange={(e) => {
                    const metric = e.target.value as GoalMetric;
                    onChangeGoal({
                      ...goal,
                      metric,
                      targetAmount: metric === 'debt_free' ? 0 : goal.targetAmount || 150000,
                    });
                  }}
                >
                  <option value="net_worth">Total Net Worth</option>
                  <option value="liquid_assets">Accessible Cash &amp; Stocks</option>
                  <option value="invested_portfolio">Invested Portfolio</option>
                  <option value="debt_free">Non-Mortgage Debt Free ($0)</option>
                </select>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="goal-years">
                  Timeline
                </label>
                <select
                  id="goal-years"
                  className="input-select"
                  value={goal.targetYears}
                  onChange={(e) =>
                    onChangeGoal({
                      ...goal,
                      targetYears: Number(e.target.value) as FinancialGoal['targetYears'],
                    })
                  }
                >
                  <option value={1}>1 Year</option>
                  <option value={2}>2 Years</option>
                  <option value={3}>3 Years</option>
                  <option value={4}>4 Years</option>
                  <option value={5}>5 Years</option>
                </select>
              </div>

              {goal.metric !== 'debt_free' && (
                <div className="field-group" style={{ gridColumn: '1 / -1' }}>
                  <label className="field-label" htmlFor="goal-amount">
                    Target Amount ($)
                  </label>
                  <input
                    id="goal-amount"
                    type="number"
                    step={5000}
                    className="input-num"
                    value={goal.targetAmount}
                    onChange={(e) =>
                      onChangeGoal({
                        ...goal,
                        targetAmount: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right: Priority Waterfall */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <TrendingUp size={16} color="var(--accent-terracotta-dark)" />
                <h3 style={{ fontSize: 18 }}>Where Your Next Dollar Should Go</h3>
              </div>
              <InfoTip
                label="Why this order?"
                explanation="Capturing an employer match gives an instant 100% return, an emergency cushion keeps you out of credit card debt, and paying high-APR loans beats average stock returns."
              />
            </div>
            <p className="card-subtitle" style={{ marginBottom: 12, marginTop: 0 }}>
              Suggested monthly split for your{' '}
              <span className="mono">{formatCurrency(evaluation.currentMonthlyCapacity)}</span>{' '}
              surplus:
            </p>

            <div className="waterfall-list">
              {evaluation.waterfall.map((step) => {
                const pct = Math.min(100, Math.round((step.monthlyAmount / totalWaterfall) * 100));
                return (
                  <div className="waterfall-row" key={step.id}>
                    <div className="waterfall-top">
                      <span>{step.label}</span>
                      <span className="mono" style={{ fontWeight: 600 }}>
                        {step.status === 'not_needed'
                          ? 'Done'
                          : `${formatCurrency(step.monthlyAmount)}/mo`}
                      </span>
                    </div>
                    <div className="waterfall-bar-track">
                      <div
                        className={`waterfall-bar-fill ${step.status === 'funded' || step.status === 'not_needed' ? 'funded' : ''}`}
                        style={{
                          width:
                            step.status === 'not_needed'
                              ? '100%'
                              : `${Math.max(step.monthlyAmount > 0 ? 8 : 0, pct)}%`,
                        }}
                      />
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{step.note}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Top 3 Next Moves & Top 2 Watch Out For */}
      <div className="insights-two-col">
        <section className="card">
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div>
              <h3 className="card-title" style={{ fontSize: 19, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={17} color="var(--status-sage)" />
                Top 3 Moves to Grow Faster
              </h3>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {topMoves.map((op) => (
              <div className="insight-item" key={op.id}>
                <div className="insight-item-head">
                  <span className="insight-title">{op.title}</span>
                  <span className="badge badge-sage mono">
                    +{formatCurrency(op.fiveYearNetWorthLift, true)} / 5yr
                  </span>
                </div>
                <div className="insight-desc">{op.description}</div>
                {op.id !== 'check-match' && (
                  <div style={{ marginTop: 4 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => onApplyOpportunity(op.id)}
                    >
                      {op.actionLabel}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="card">
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div>
              <h3 className="card-title" style={{ fontSize: 19, display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertTriangle size={17} color="var(--status-amber)" />
                Things to Watch Out For
              </h3>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {topWarnings.length === 0 ? (
              <div className="insight-item">
                <div className="insight-title" style={{ color: 'var(--status-sage)' }}>
                  Your foundation looks healthy
                </div>
                <div className="insight-desc">
                  Your cash cushion, debt costs, and risk posture line up well. Next, explore your
                  5-year strategy paths on the Future Tree.
                </div>
              </div>
            ) : (
              topWarnings.map((w) => (
                <div className="insight-item" key={w.id}>
                  <div className="insight-item-head">
                    <span className="insight-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {w.severity === 'high' ? (
                        <AlertOctagon size={15} color="var(--status-crimson)" />
                      ) : w.severity === 'medium' ? (
                        <AlertTriangle size={15} color="var(--status-amber)" />
                      ) : (
                        <Info size={15} color="var(--text-muted)" />
                      )}
                      {w.title}
                    </span>
                  </div>
                  <div className="insight-desc">{w.detail}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>
                    <strong>Tip:</strong> {w.mitigation}
                  </div>
                </div>
              ))
            )}
            <div style={{ marginTop: 4 }}>
              <button className="btn btn-primary" onClick={onGoToTree}>
                Explore Your 5-Year Future Tree <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
