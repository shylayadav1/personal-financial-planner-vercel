import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, GitFork, Sprout } from 'lucide-react';
import type {
  BranchStrategyId,
  BranchSubChoices,
  FinancialTreeData,
  TreeBranchNode,
  TreeRootNode,
} from '../types/finance';
import { formatCurrency, formatSignedCurrency } from '../utils/format';

interface FinancialTreeProps {
  tree: FinancialTreeData;
  activeStrategy: BranchStrategyId;
  subChoices: BranchSubChoices;
  goalTargetAmount: number;
  goalMetric: string;
  onSelectBranch: (strategy: BranchStrategyId) => void;
  onChangeSubChoice: <K extends keyof BranchSubChoices>(
    key: K,
    value: BranchSubChoices[K],
  ) => void;
  onSimulateBranch: (strategy: BranchStrategyId) => void;
}

const BRANCH_COORDS: Record<
  BranchStrategyId,
  { endX: number; endY: number; cp1X: number; cp1Y: number; cp2X: number; cp2Y: number }
> = {
  steady_foundation: { endX: 112, endY: 128, cp1X: 350, cp1Y: 238, cp2X: 205, cp2Y: 180 },
  tax_advantaged: { endX: 256, endY: 90, cp1X: 368, cp1Y: 218, cp2X: 295, cp2Y: 150 },
  debt_velocity: { endX: 400, endY: 74, cp1X: 400, cp1Y: 198, cp2X: 400, cp2Y: 136 },
  property_path: { endX: 544, endY: 90, cp1X: 432, cp1Y: 218, cp2X: 505, cp2Y: 150 },
  growth_accelerator: { endX: 688, endY: 128, cp1X: 450, cp1Y: 238, cp2X: 595, cp2Y: 180 },
};

const ROOT_COORDS = [
  { x: 130, y: 408, cpX: 290, cpY: 342 },
  { x: 310, y: 422, cpX: 362, cpY: 352 },
  { x: 490, y: 422, cpX: 438, cpY: 352 },
  { x: 670, y: 408, cpX: 510, cpY: 342 },
];

function statusColor(status: TreeRootNode['status']): string {
  if (status === 'healthy') return '#3D6B52';
  if (status === 'caution') return '#A87022';
  return '#B84A39';
}

export function FinancialTree({
  tree,
  activeStrategy,
  subChoices,
  goalTargetAmount,
  goalMetric,
  onSelectBranch,
  onChangeSubChoice,
  onSimulateBranch,
}: FinancialTreeProps) {
  const [selectedRootId, setSelectedRootId] = useState<string | null>(null);

  const selectedBranch: TreeBranchNode =
    tree.branches.find((b) => b.id === activeStrategy) ?? tree.branches[0];
  const selectedRoot: TreeRootNode | null =
    tree.roots.find((r) => r.id === selectedRootId) ?? null;

  const trunkX = 400;
  const groundY = 308;
  const forkY = 236;

  // Compute sub-fork coordinates for the currently active branch
  const activeCoords = BRANCH_COORDS[selectedBranch.id];
  const subMidX = (trunkX + 2 * activeCoords.cp2X + activeCoords.endX) / 4;
  const subMidY = (forkY + 2 * activeCoords.cp2Y + activeCoords.endY) / 4;
  const altEndX = Math.max(70, Math.min(730, activeCoords.endX + (activeCoords.endX >= 400 ? 52 : -52)));
  const altEndY = Math.max(24, activeCoords.endY - 48);

  const currentSubValue = subChoices[selectedBranch.subFork.choiceKey];
  const isOptionASelected = currentSubValue === selectedBranch.subFork.optionA.value;
  const altOption = isOptionASelected
    ? selectedBranch.subFork.optionB
    : selectedBranch.subFork.optionA;

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Your Financial Future Tree</h2>
          <p className="card-subtitle">
            Roots show what grounds you today. Click any path above the soil to explore—and toggle
            sub-choices to sprout alternate outcomes.
          </p>
        </div>
        <div className="badge badge-terracotta">
          <Sprout size={14} />
          5 paths · interactive sub-forks
        </div>
      </div>

      <div className="tree-workspace">
        <div className="tree-canvas-wrap">
          <svg
            viewBox="0 -10 800 490"
            className="tree-svg"
            role="img"
            aria-label="Financial Future Tree showing roots, 5 branching strategies, and sub-forks"
          >
            <line
              x1="18"
              y1={groundY}
              x2="782"
              y2={groundY}
              stroke="#D2CBB9"
              strokeWidth="1.5"
              strokeDasharray="5 5"
            />
            <text
              x="24"
              y={groundY - 9}
              fill="#84827C"
              fontSize="10.5"
              fontWeight="600"
              letterSpacing="0.06em"
            >
              5-YEAR PATHS (ABOVE GROUND)
            </text>
            <text
              x="24"
              y={groundY + 17}
              fill="#84827C"
              fontSize="10.5"
              fontWeight="600"
              letterSpacing="0.06em"
            >
              ROOTS &amp; REAL-LIFE CONSTRAINTS
            </text>

            {/* Roots */}
            {tree.roots.map((root, idx) => {
              const coord = ROOT_COORDS[idx];
              const isSelected = selectedRootId === root.id;
              const strokeCol = statusColor(root.status);
              return (
                <g
                  key={root.id}
                  className="tree-node-clickable"
                  onClick={() => setSelectedRootId(root.id)}
                >
                  <path
                    d={`M ${trunkX} ${groundY} C ${coord.cpX} ${coord.cpY}, ${coord.x} ${
                      coord.y - 34
                    }, ${coord.x} ${coord.y}`}
                    fill="none"
                    stroke={strokeCol}
                    strokeWidth={isSelected ? 4 : 2.6}
                    strokeOpacity={isSelected ? 0.95 : 0.65}
                    strokeLinecap="round"
                  />
                  <rect
                    x={coord.x - 74}
                    y={coord.y - 16}
                    width="148"
                    height="56"
                    rx="9"
                    fill="#FFFFFF"
                    stroke={isSelected ? strokeCol : '#DDD9CD'}
                    strokeWidth={isSelected ? 2 : 1}
                  />
                  <circle cx={coord.x - 58} cy={coord.y + 3} r="4.5" fill={strokeCol} />
                  <text
                    x={coord.x - 48}
                    y={coord.y + 6}
                    fill="#141413"
                    fontSize="10.5"
                    fontWeight="600"
                  >
                    {root.title}
                  </text>
                  <text
                    x={coord.x - 58}
                    y={coord.y + 24}
                    fill={strokeCol}
                    fontSize="11.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {root.metricValue}
                  </text>
                </g>
              );
            })}

            {/* Trunk */}
            <path
              d={`M ${trunkX} ${groundY} L ${trunkX} ${forkY}`}
              stroke="#5A4A3A"
              strokeWidth="12"
              strokeLinecap="round"
            />
            <rect
              x={trunkX - 84}
              y={groundY - 48}
              width="168"
              height="40"
              rx="8"
              fill="#FFFFFF"
              stroke="#CECCC2"
            />
            <text
              x={trunkX}
              y={groundY - 31}
              textAnchor="middle"
              fill="#84827C"
              fontSize="10"
              fontWeight="600"
            >
              TODAY · NET WORTH
            </text>
            <text
              x={trunkX}
              y={groundY - 15}
              textAnchor="middle"
              fill="#141413"
              fontSize="12.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
            >
              {formatCurrency(tree.trunkNetWorth)} ({formatSignedCurrency(tree.trunkMonthlySurplus, true)}/mo)
            </text>

            {/* Alternate sub-fork sprouting from active branch waypoint */}
            {!selectedRoot && (
              <g
                className="tree-node-clickable"
                onClick={() =>
                  onChangeSubChoice(
                    selectedBranch.subFork.choiceKey,
                    altOption.value as BranchSubChoices[keyof BranchSubChoices],
                  )
                }
              >
                <path
                  d={`M ${subMidX} ${subMidY} Q ${(subMidX + altEndX) / 2} ${altEndY + 18}, ${altEndX} ${altEndY}`}
                  fill="none"
                  stroke="#B67E66"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <rect
                  x={altEndX - 58}
                  y={altEndY - 22}
                  width="116"
                  height="30"
                  rx="7"
                  fill="#FAF9F5"
                  stroke="#D9B7A9"
                  strokeDasharray="3 2"
                />
                <text
                  x={altEndX}
                  y={altEndY - 9}
                  textAnchor="middle"
                  fill="#73726C"
                  fontSize="8.8"
                  fontWeight="600"
                >
                  ALT: {altOption.label}
                </text>
                <text
                  x={altEndX}
                  y={altEndY + 3}
                  textAnchor="middle"
                  fill="#C05F40"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {formatCurrency(altOption.year5NetWorth, true)}
                </text>
              </g>
            )}

            {/* 5 Branches */}
            {tree.branches.map((branch) => {
              const c = BRANCH_COORDS[branch.id];
              const isActive = branch.id === activeStrategy && !selectedRoot;
              const strokeColor = isActive
                ? '#D97757'
                : branch.goalMet
                  ? '#3D6B52'
                  : '#9A958B';

              const midX = (trunkX + 2 * c.cp2X + c.endX) / 4;
              const midY = (forkY + 2 * c.cp2Y + c.endY) / 4;

              return (
                <g
                  key={branch.id}
                  className="tree-node-clickable"
                  onClick={() => {
                    setSelectedRootId(null);
                    onSelectBranch(branch.id);
                  }}
                >
                  <path
                    d={`M ${trunkX} ${forkY} C ${c.cp1X} ${c.cp1Y}, ${c.cp2X} ${c.cp2Y}, ${c.endX} ${c.endY}`}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={isActive ? 4.5 : 2.5}
                    strokeOpacity={isActive ? 1 : 0.6}
                    strokeLinecap="round"
                  />

                  <circle
                    cx={midX}
                    cy={midY}
                    r={isActive ? 5 : 3.5}
                    fill="#FFFFFF"
                    stroke={strokeColor}
                    strokeWidth="2"
                  />

                  <rect
                    x={c.endX - 66}
                    y={c.endY - 46}
                    width="132"
                    height="62"
                    rx="10"
                    fill={isActive ? '#FFF9F6' : '#FFFFFF'}
                    stroke={isActive ? '#D97757' : '#DAD6CA'}
                    strokeWidth={isActive ? 2.2 : 1.1}
                  />
                  {branch.recommended && (
                    <>
                      <rect
                        x={c.endX - 42}
                        y={c.endY - 56}
                        width="84"
                        height="16"
                        rx="8"
                        fill="#D97757"
                      />
                      <text
                        x={c.endX}
                        y={c.endY - 45}
                        textAnchor="middle"
                        fill="#FFFFFF"
                        fontSize="9"
                        fontWeight="600"
                      >
                        BEST FIT
                      </text>
                    </>
                  )}

                  <text
                    x={c.endX}
                    y={c.endY - 26}
                    textAnchor="middle"
                    fill="#141413"
                    fontSize="10.5"
                    fontWeight="600"
                  >
                    {branch.name.split(' ')[0]} {branch.name.split(' ')[1] ?? ''}
                  </text>
                  <text
                    x={c.endX}
                    y={c.endY - 9}
                    textAnchor="middle"
                    fill={isActive ? '#C05F40' : '#141413'}
                    fontSize="13"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {formatCurrency(branch.baseResult.year5.netWorth, true)}
                  </text>
                  <text
                    x={c.endX}
                    y={c.endY + 8}
                    textAnchor="middle"
                    fill={branch.goalMet ? '#3D6B52' : '#84827C'}
                    fontSize="9.5"
                    fontWeight="500"
                  >
                    {branch.goalMet
                      ? '✓ Hits goal'
                      : `${branch.riskWarningCount} watch-out${branch.riskWarningCount === 1 ? '' : 's'}`}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Right Inspector Panel */}
        {selectedRoot ? (
          <div className="inspector-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge badge-neutral">Root Foundation</span>
              <button className="btn btn-ghost btn-sm" onClick={() => setSelectedRootId(null)}>
                Back to branch
              </button>
            </div>
            <div>
              <h3 style={{ fontSize: 20 }}>{selectedRoot.title}</h3>
              <p className="card-subtitle" style={{ marginTop: 6 }}>
                {selectedRoot.detail}
              </p>
            </div>
            <div className="mini-metric">
              <div className="mini-metric-label">Current Reading</div>
              <div className="mini-metric-val">{selectedRoot.metricValue}</div>
              <div className="stat-foot" style={{ marginTop: 4 }}>
                {selectedRoot.subtitle}
              </div>
            </div>
          </div>
        ) : (
          <div className="inspector-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="badge badge-terracotta">Selected Path</span>
              {selectedBranch.goalMet ? (
                <span className="badge badge-sage">
                  <CheckCircle2 size={13} /> Hits goal
                </span>
              ) : (
                <span className="badge badge-amber">
                  <AlertTriangle size={13} /> Short of{' '}
                  {goalMetric === 'debt_free' ? 'debt-free' : formatCurrency(goalTargetAmount, true)}
                </span>
              )}
            </div>

            <div>
              <h3 style={{ fontSize: 21 }}>{selectedBranch.name}</h3>
              <p className="card-subtitle" style={{ marginTop: 4 }}>
                {selectedBranch.summary}
              </p>
            </div>

            {/* Interactive Sub-Fork Toggle */}
            <div
              style={{
                background: '#FFFFFF',
                border: '1px solid var(--border-hairline)',
                borderRadius: 10,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                <GitFork size={14} color="var(--accent-terracotta-dark)" />
                <span>{selectedBranch.subFork.questionLabel}</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                {[selectedBranch.subFork.optionA, selectedBranch.subFork.optionB].map((opt) => {
                  const chosen = currentSubValue === opt.value;
                  return (
                    <button
                      key={String(opt.value)}
                      type="button"
                      className={`choice-tile ${chosen ? 'active' : ''}`}
                      onClick={() =>
                        onChangeSubChoice(
                          selectedBranch.subFork.choiceKey,
                          opt.value as BranchSubChoices[keyof BranchSubChoices],
                        )
                      }
                    >
                      <div style={{ fontWeight: 600, fontSize: 12.5 }}>{opt.label}</div>
                      <div className="mono" style={{ fontSize: 13.5, color: 'var(--accent-terracotta-dark)', marginTop: 2 }}>
                        {formatCurrency(opt.year5NetWorth, true)}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                        {opt.note}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="inspector-metrics">
              <div className="mini-metric">
                <div className="mini-metric-label">Year 1</div>
                <div className="mini-metric-val">
                  {formatCurrency(selectedBranch.baseResult.year1.netWorth, true)}
                </div>
              </div>
              <div className="mini-metric">
                <div className="mini-metric-label">Year 3</div>
                <div className="mini-metric-val">
                  {formatCurrency(selectedBranch.baseResult.year3.netWorth, true)}
                </div>
              </div>
              <div className="mini-metric">
                <div className="mini-metric-label">Year 5</div>
                <div className="mini-metric-val" style={{ color: 'var(--accent-terracotta-dark)' }}>
                  {formatCurrency(selectedBranch.baseResult.year5.netWorth, true)}
                </div>
              </div>
            </div>

            <div
              style={{
                background: '#FFFFFF',
                border: '1px solid var(--border-hairline)',
                borderRadius: 8,
                padding: '9px 12px',
                fontSize: 12.5,
                display: 'flex',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>Bear – Bull 5-Yr Range</span>
              <span className="mono" style={{ fontWeight: 500 }}>
                {formatCurrency(selectedBranch.bearYear5NetWorth, true)} –{' '}
                {formatCurrency(selectedBranch.bullYear5NetWorth, true)}
              </span>
            </div>

            <div>
              <div className="stat-label" style={{ marginBottom: 6 }}>
                What this path does
              </div>
              <ul className="clean-list">
                {selectedBranch.actionHighlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div>
              <div className="stat-label" style={{ marginBottom: 6, color: 'var(--status-amber)' }}>
                Things to watch out for
              </div>
              <ul className="clean-list">
                {selectedBranch.cautions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <button
              className="btn btn-primary"
              onClick={() => onSimulateBranch(selectedBranch.id)}
            >
              Open in 5-Year Simulator <ArrowRight size={15} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
