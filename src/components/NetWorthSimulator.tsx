import { useMemo, useState } from 'react';
import { AlertOctagon, AlertTriangle, Info, ShieldAlert, Sparkles, TrendingUp } from 'lucide-react';
import { analyzeOpportunitiesAndRisks } from '../engine/recommendations';
import { simulateFiveYears } from '../engine/simulator';
import type {
  BranchStrategyId,
  MarketRegime,
  SimulationLevers,
  UserFinancialPlan,
} from '../types/finance';
import { formatCurrency, formatSignedCurrency } from '../utils/format';
import { InfoTip } from './InfoTip';

interface NetWorthSimulatorProps {
  plan: UserFinancialPlan;
  onChangeLevers: (next: SimulationLevers) => void;
  onUpdateCashApr: (targetApr: number) => void;
}

const STRATEGY_LABELS: { id: BranchStrategyId; label: string }[] = [
  { id: 'steady_foundation', label: 'Steady Foundation' },
  { id: 'tax_advantaged', label: 'Tax-Advantaged' },
  { id: 'debt_velocity', label: 'Debt-Free Velocity' },
  { id: 'property_path', label: 'Property Path' },
  { id: 'growth_accelerator', label: 'Growth Accelerator' },
];

export function NetWorthSimulator({
  plan,
  onChangeLevers,
  onUpdateCashApr,
}: NetWorthSimulatorProps) {
  const [hoverMonth, setHoverMonth] = useState<number | null>(null);
  const { levers, goal } = plan;

  const baseSim = useMemo(() => simulateFiveYears(plan), [plan]);
  const bearSim = useMemo(
    () => simulateFiveYears(plan, { marketRegime: 'bear' }),
    [plan],
  );
  const bullSim = useMemo(
    () => simulateFiveYears(plan, { marketRegime: 'bull' }),
    [plan],
  );

  const { opportunities, warnings } = useMemo(
    () => analyzeOpportunitiesAndRisks(plan),
    [plan],
  );

  const width = 760;
  const height = 270;
  const pad = { top: 24, right: 24, bottom: 34, left: 66 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const allValues = [
    ...bearSim.snapshots.map((s) => s.netWorth),
    ...bullSim.snapshots.map((s) => s.netWorth),
    ...baseSim.snapshots.map((s) => s.netWorth),
    goal.metric === 'net_worth' ? goal.targetAmount : baseSim.year5.netWorth,
  ];
  const minVal = Math.min(0, ...allValues);
  const maxVal = Math.max(10000, ...allValues) * 1.08;
  const span = Math.max(1, maxVal - minVal);

  const xAt = (m: number) => pad.left + (m / 60) * plotW;
  const yAt = (v: number) => pad.top + ((maxVal - v) / span) * plotH;

  const linePath = (snaps: typeof baseSim.snapshots) =>
    snaps
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(s.month).toFixed(1)} ${yAt(s.netWorth).toFixed(1)}`)
      .join(' ');

  const bandPath = () => {
    const upper = bullSim.snapshots
      .map((s, idx) => `${idx === 0 ? 'M' : 'L'} ${xAt(s.month).toFixed(1)} ${yAt(s.netWorth).toFixed(1)}`)
      .join(' ');
    const lower = [...bearSim.snapshots]
      .reverse()
      .map((s) => `L ${xAt(s.month).toFixed(1)} ${yAt(s.netWorth).toFixed(1)}`)
      .join(' ');
    return `${upper} ${lower} Z`;
  };

  const inspectedMonth = hoverMonth ?? 60;
  const inspected = baseSim.snapshots[inspectedMonth] ?? baseSim.year5;

  const handleApplyOpportunity = (id: string) => {
    if (id === 'boost-300') {
      onChangeLevers({ ...levers, extraMonthlySavings: levers.extraMonthlySavings + 300 });
    } else if (id === 'capture-match') {
      onChangeLevers({ ...levers, strategy: 'tax_advantaged' });
    } else if (id === 'move-to-hysa') {
      onUpdateCashApr(4.1);
    } else if (id === 'avalanche-debt') {
      onChangeLevers({ ...levers, strategy: 'debt_velocity' });
    } else if (id === 'auto-escalate') {
      onChangeLevers({ ...levers, annualIncomeGrowthPct: 3.5 });
    }
  };

  const yearlyRows = [0, 12, 24, 36, 48, 60].map((m) => baseSim.snapshots[m]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 22 }}>
      <section className="card">
        <div className="card-header">
          <div>
            <h2 className="card-title">5-Year Net Worth Simulator</h2>
            <p className="card-subtitle">
              Test what happens if you save more, get raises, or hit an early market dip—with taxes
              and debt interest modeled automatically.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              className={`btn btn-sm ${levers.crashStressTest ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onChangeLevers({ ...levers, crashStressTest: !levers.crashStressTest })}
            >
              <ShieldAlert size={14} />
              {levers.crashStressTest ? 'Year 1–2 Crash (-20%) ON' : 'Stress Test: -20% Early Crash'}
            </button>
            <button
              className={`btn btn-sm ${levers.showRealDollars ? 'btn-primary' : 'btn-secondary'}`}
              onClick={() => onChangeLevers({ ...levers, showRealDollars: !levers.showRealDollars })}
            >
              {levers.showRealDollars ? "Today's Dollars (Real)" : 'Nominal Dollars'}
            </button>
          </div>
        </div>

        <div className="sim-controls-grid">
          <div className="control-field" style={{ gridColumn: '1 / -1' }}>
            <div className="control-label">
              <span>Active Strategy Path</span>
              <InfoTip
                label="What's modeled under the hood?"
                explanation="Taxable brokerage accounts include realistic dividend/capital-gains drag (~0.55%/yr), Traditional 401(k) models pre-tax contribution shelter, and debt amortizes monthly."
              />
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {STRATEGY_LABELS.map((item) => (
                <button
                  key={item.id}
                  className={`btn btn-sm ${levers.strategy === item.id ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => onChangeLevers({ ...levers, strategy: item.id })}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="control-field">
            <div className="control-label">
              <span>Extra Monthly Savings</span>
              <span className="mono">{formatSignedCurrency(levers.extraMonthlySavings)}/mo</span>
            </div>
            <input
              type="range"
              min={-500}
              max={2500}
              step={50}
              value={levers.extraMonthlySavings}
              onChange={(e) =>
                onChangeLevers({ ...levers, extraMonthlySavings: Number(e.target.value) })
              }
            />
          </div>

          <div className="control-field">
            <div className="control-label">
              <span>Annual Raise / Growth</span>
              <span className="mono">{levers.annualIncomeGrowthPct.toFixed(1)}%/yr</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={levers.annualIncomeGrowthPct}
              onChange={(e) =>
                onChangeLevers({ ...levers, annualIncomeGrowthPct: Number(e.target.value) })
              }
            />
          </div>

          <div className="control-field">
            <div className="control-label">
              <span>Inflation Rate</span>
              <span className="mono">{levers.inflationRatePct.toFixed(1)}%/yr</span>
            </div>
            <input
              type="range"
              min={1.5}
              max={5.5}
              step={0.25}
              value={levers.inflationRatePct}
              onChange={(e) =>
                onChangeLevers({ ...levers, inflationRatePct: Number(e.target.value) })
              }
            />
          </div>

          <div className="control-field">
            <div className="control-label">
              <span>Market Return Climate</span>
            </div>
            <div className="segmented">
              {(['bear', 'base', 'bull'] as MarketRegime[]).map((reg) => (
                <button
                  key={reg}
                  className={levers.marketRegime === reg ? 'active' : ''}
                  onClick={() => onChangeLevers({ ...levers, marketRegime: reg })}
                >
                  {reg === 'bear' ? 'Bear' : reg === 'base' ? 'Base' : 'Bull'}
                </button>
              ))}
            </div>
          </div>

          {levers.strategy === 'property_path' && (
            <>
              <div className="control-field">
                <div className="control-label">
                  <span>Target Home Price</span>
                  <span className="mono">{formatCurrency(levers.propertyTargetPrice, true)}</span>
                </div>
                <input
                  type="range"
                  min={200000}
                  max={1200000}
                  step={20000}
                  value={levers.propertyTargetPrice}
                  onChange={(e) =>
                    onChangeLevers({ ...levers, propertyTargetPrice: Number(e.target.value) })
                  }
                />
              </div>
              <div className="control-field">
                <div className="control-label">
                  <span>Buy Timing</span>
                </div>
                <div className="segmented">
                  <button
                    className={levers.subChoices.propertyTiming === 'early_yr2' ? 'active' : ''}
                    onClick={() =>
                      onChangeLevers({
                        ...levers,
                        subChoices: { ...levers.subChoices, propertyTiming: 'early_yr2' },
                      })
                    }
                  >
                    Year 2
                  </button>
                  <button
                    className={levers.subChoices.propertyTiming === 'later_yr4' ? 'active' : ''}
                    onClick={() =>
                      onChangeLevers({
                        ...levers,
                        subChoices: { ...levers.subChoices, propertyTiming: 'later_yr4' },
                      })
                    }
                  >
                    Year 4
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'baseline',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 10,
          }}
        >
          <div>
            <span className="stat-label" style={{ marginRight: 10 }}>
              {inspected.month === 60 ? 'Year 5 Projected Net Worth' : `Month ${inspected.month} Snapshot`}
            </span>
            <span className="mono" style={{ fontSize: 22, fontWeight: 600 }}>
              {formatCurrency(inspected.netWorth)}
            </span>
            <span className="stat-foot" style={{ marginLeft: 10 }}>
              ({formatSignedCurrency(baseSim.netWorthDelta5Yr, true)} over 5 yrs)
            </span>
          </div>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', gap: 14 }}>
            <span>Accessible: <strong className="mono">{formatCurrency(inspected.liquidNetWorth, true)}</strong></span>
            <span>Retirement: <strong className="mono">{formatCurrency(inspected.retirement, true)}</strong></span>
            <span>Debt: <strong className="mono">{formatCurrency(inspected.totalLiabilities, true)}</strong></span>
          </div>
        </div>

        <div
          style={{
            border: '1px solid var(--border-hairline)',
            borderRadius: 10,
            padding: '10px 8px 4px',
            background: '#FFFFFF',
            overflowX: 'auto',
          }}
        >
          <svg
            viewBox={`0 0 ${width} ${height}`}
            style={{ width: '100%', minWidth: 560, height: 'auto', display: 'block' }}
            onMouseLeave={() => setHoverMonth(null)}
          >
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const v = minVal + span * t;
              const y = yAt(v);
              return (
                <g key={t}>
                  <line
                    x1={pad.left}
                    y1={y}
                    x2={width - pad.right}
                    y2={y}
                    stroke="#EFECE3"
                    strokeWidth="1"
                  />
                  <text
                    x={pad.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#84827C"
                    fontSize="10.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatCurrency(v, true)}
                  </text>
                </g>
              );
            })}

            {[0, 12, 24, 36, 48, 60].map((m) => (
              <text
                key={m}
                x={xAt(m)}
                y={height - 10}
                textAnchor="middle"
                fill="#84827C"
                fontSize="11"
              >
                {m === 0 ? 'Now' : `Year ${m / 12}`}
              </text>
            ))}

            <path d={bandPath()} fill="rgba(217, 119, 87, 0.13)" />

            {goal.metric === 'net_worth' && goal.targetAmount > 0 && (
              <g>
                <line
                  x1={pad.left}
                  y1={yAt(goal.targetAmount)}
                  x2={width - pad.right}
                  y2={yAt(goal.targetAmount)}
                  stroke="#3D6B52"
                  strokeWidth="1.5"
                  strokeDasharray="6 4"
                />
                <text
                  x={width - pad.right}
                  y={yAt(goal.targetAmount) - 6}
                  textAnchor="end"
                  fill="#3D6B52"
                  fontSize="10.5"
                  fontWeight="600"
                >
                  Goal: {formatCurrency(goal.targetAmount, true)}
                </text>
              </g>
            )}

            <path
              d={linePath(baseSim.snapshots)}
              fill="none"
              stroke="#D97757"
              strokeWidth="2.8"
              strokeLinecap="round"
            />

            <path
              d={baseSim.snapshots
                .map(
                  (s, idx) =>
                    `${idx === 0 ? 'M' : 'L'} ${xAt(s.month).toFixed(1)} ${yAt(s.liquidNetWorth).toFixed(1)}`,
                )
                .join(' ')}
              fill="none"
              stroke="#5E5D59"
              strokeWidth="1.6"
              strokeDasharray="4 4"
            />

            <line
              x1={xAt(inspectedMonth)}
              y1={pad.top}
              x2={xAt(inspectedMonth)}
              y2={height - pad.bottom}
              stroke="#CECCC2"
              strokeDasharray="3 3"
            />
            <circle
              cx={xAt(inspectedMonth)}
              cy={yAt(inspected.netWorth)}
              r="5"
              fill="#D97757"
              stroke="#FFFFFF"
              strokeWidth="2"
            />

            {baseSim.snapshots.map((s) => (
              <rect
                key={s.month}
                x={xAt(s.month) - plotW / 120}
                y={pad.top}
                width={plotW / 60}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverMonth(s.month)}
              />
            ))}
          </svg>
        </div>

        <div className="data-table-wrap" style={{ marginTop: 18 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Milestone</th>
                <th>Cash</th>
                <th>Retirement</th>
                <th>Stocks / Brok</th>
                <th>Property</th>
                <th>Debt</th>
                <th>Net Worth</th>
              </tr>
            </thead>
            <tbody>
              {yearlyRows.map((row) => (
                <tr key={row.month}>
                  <td style={{ fontWeight: 500 }}>{row.month === 0 ? 'Today' : `Year ${row.month / 12}`}</td>
                  <td className="mono">{formatCurrency(row.cash)}</td>
                  <td className="mono">{formatCurrency(row.retirement)}</td>
                  <td className="mono">{formatCurrency(row.brokerage)}</td>
                  <td className="mono">{formatCurrency(row.property)}</td>
                  <td className="mono" style={{ color: row.totalLiabilities > 0 ? 'var(--status-crimson)' : 'var(--text-muted)' }}>
                    {formatCurrency(row.totalLiabilities)}
                  </td>
                  <td className="mono" style={{ fontWeight: 600 }}>
                    {formatCurrency(row.netWorth)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <div className="insights-two-col">
        <section className="card">
          <div className="card-header" style={{ marginBottom: 12 }}>
            <div>
              <h3 className="card-title" style={{ fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="var(--status-sage)" />
                Options to Increase Net Worth
              </h3>
              <p className="card-subtitle">
                Exact 5-year impact calculated from your numbers.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {opportunities.map((op) => (
              <div className="insight-item" key={op.id}>
                <div className="insight-item-head">
                  <span className="insight-title">{op.title}</span>
                  <span className="badge badge-sage mono">
                    <TrendingUp size={12} />+{formatCurrency(op.fiveYearNetWorthLift, true)} / 5yr
                  </span>
                </div>
                <div className="insight-desc">{op.description}</div>
                {op.id !== 'check-match' && (
                  <div style={{ marginTop: 4 }}>
                    <button
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleApplyOpportunity(op.id)}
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
              <h3 className="card-title" style={{ fontSize: 20, display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertTriangle size={18} color="var(--status-amber)" />
                Things to Be Wary For
              </h3>
              <p className="card-subtitle">
                Practical guardrails for your liquidity, debt APRs, and location.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {warnings.length === 0 ? (
              <div className="insight-item">
                <div className="insight-title" style={{ color: 'var(--status-sage)' }}>
                  No major structural red flags detected
                </div>
                <div className="insight-desc">
                  Your cash buffer, debt service, and risk posture are well-aligned.
                </div>
              </div>
            ) : (
              warnings.map((w) => (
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
                    <span
                      className={`badge ${
                        w.severity === 'high'
                          ? 'badge-crimson'
                          : w.severity === 'medium'
                            ? 'badge-amber'
                            : 'badge-neutral'
                      }`}
                    >
                      {w.severity}
                    </span>
                  </div>
                  <div className="insight-desc">{w.detail}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-primary)', marginTop: 2 }}>
                    <strong>Guardrail:</strong> {w.mitigation}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
