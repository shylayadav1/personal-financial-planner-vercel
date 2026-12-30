import { useMemo, useState } from 'react';
import {
  Check,
  Compass,
  FileSpreadsheet,
  GitBranch,
  LineChart,
  SlidersHorizontal,
  Trees,
} from 'lucide-react';
import { EditDetailsDrawer } from './components/EditDetailsDrawer';
import { FinancialTree } from './components/FinancialTree';
import { GoalAndInvestmentCard } from './components/GoalAndInvestmentCard';
import { NetWorthSimulator } from './components/NetWorthSimulator';
import { OnboardingSetup } from './components/OnboardingSetup';
import { ExcelWorkbook } from './components/workbook/ExcelWorkbook';
import { evaluateGoal } from './engine/goalPlanner';
import { analyzeOpportunitiesAndRisks } from './engine/recommendations';
import { simulateFiveYears } from './engine/simulator';
import { buildFinancialTree } from './engine/treeBranches';
import { usePlannerState } from './state/usePlannerState';
import { formatCurrency } from './utils/format';

type ActiveTab = 'goal' | 'tree' | 'simulator';
type ViewMode = 'simple' | 'excel';

export function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('goal');
  const [viewMode, setViewMode] = useState<ViewMode>('simple');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const {
    store,
    activePlan,
    saveStatus,
    updateActivePlan,
    completeOnboarding,
    useSamplePresetOnboard,
    reopenOnboarding,
    selectPlan,
    createProfileFromPreset,
    applyPresetToCurrent,
    duplicateActivePlan,
    deletePlan,
    importPlanJson,
  } = usePlannerState();

  const goalEval = useMemo(() => evaluateGoal(activePlan), [activePlan]);
  const treeData = useMemo(() => buildFinancialTree(activePlan), [activePlan]);
  const activeSim = useMemo(() => simulateFiveYears(activePlan), [activePlan]);
  const { opportunities, warnings } = useMemo(
    () => analyzeOpportunitiesAndRisks(activePlan),
    [activePlan],
  );

  const handleApplyOpportunity = (id: string) => {
    updateActivePlan((p) => {
      if (id === 'boost-300') {
        return {
          ...p,
          levers: { ...p.levers, extraMonthlySavings: p.levers.extraMonthlySavings + 300 },
        };
      }
      if (id === 'capture-match') {
        return { ...p, levers: { ...p.levers, strategy: 'tax_advantaged' } };
      }
      if (id === 'move-to-hysa') {
        return {
          ...p,
          assets: p.assets.map((a) =>
            a.category === 'cash' && a.annualReturnPct < 4.1 ? { ...a, annualReturnPct: 4.1 } : a,
          ),
        };
      }
      if (id === 'avalanche-debt') {
        return { ...p, levers: { ...p.levers, strategy: 'debt_velocity' } };
      }
      if (id === 'auto-escalate') {
        return { ...p, levers: { ...p.levers, annualIncomeGrowthPct: 3.5 } };
      }
      return p;
    });
  };

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand-group">
            <div className="brand-mark">
              <Trees size={18} />
            </div>
            <div>
              <div className="brand-title">Roots &amp; Paths</div>
              <div className="brand-subtitle">5-Year Practical Financial Planner</div>
            </div>
          </div>

          {store.hasCompletedOnboarding && viewMode === 'simple' && (
            <nav className="nav-tabs" aria-label="Workspace sections">
              <button
                className={`nav-tab ${activeTab === 'goal' ? 'active' : ''}`}
                onClick={() => setActiveTab('goal')}
              >
                <Compass size={15} /> 1. Your Goal &amp; Plan
              </button>
              <button
                className={`nav-tab ${activeTab === 'tree' ? 'active' : ''}`}
                onClick={() => setActiveTab('tree')}
              >
                <GitBranch size={15} /> 2. Future Tree
              </button>
              <button
                className={`nav-tab ${activeTab === 'simulator' ? 'active' : ''}`}
                onClick={() => setActiveTab('simulator')}
              >
                <LineChart size={15} /> 3. 5-Yr Simulator
              </button>
            </nav>
          )}

          <div className="topbar-meta">
            {store.hasCompletedOnboarding && (
              <>
                <div className="segmented" role="group" aria-label="Interface mode">
                  <button
                    type="button"
                    className={viewMode === 'simple' ? 'active' : ''}
                    onClick={() => setViewMode('simple')}
                  >
                    Simple View
                  </button>
                  <button
                    type="button"
                    className={viewMode === 'excel' ? 'active' : ''}
                    onClick={() => setViewMode('excel')}
                  >
                    <FileSpreadsheet size={13} style={{ marginRight: 4, verticalAlign: '-2px' }} />
                    Excel Workbook
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setDrawerOpen(true)}
                >
                  <SlidersHorizontal size={14} /> Edit My Details
                </button>
              </>
            )}
            <span className={`save-pill ${saveStatus === 'saving' ? 'saving' : ''}`}>
              <Check size={12} />
              {saveStatus === 'saving' ? 'Saving...' : 'Auto-saved'}
            </span>
          </div>
        </div>
      </header>

      <main className="main-content">
        {!store.hasCompletedOnboarding ? (
          <OnboardingSetup
            plan={activePlan}
            onUpdatePlan={updateActivePlan}
            onComplete={() => {
              completeOnboarding();
              setActiveTab('goal');
            }}
            onUsePreset={(presetId) => {
              useSamplePresetOnboard(presetId);
              setActiveTab('goal');
            }}
          />
        ) : viewMode === 'excel' ? (
          <ExcelWorkbook plan={activePlan} onUpdatePlan={updateActivePlan} />
        ) : (
          <>
            {/* Quiet 1-line orientation bar */}
            <div className="quiet-ribbon">
              <span>
                <strong>{activePlan.name}</strong> · Net Worth{' '}
                <span className="mono">{formatCurrency(treeData.trunkNetWorth)}</span>
              </span>
              <span>
                5-Yr Projection:{' '}
                <strong className="mono" style={{ color: 'var(--accent-terracotta-dark)' }}>
                  {formatCurrency(activeSim.year5.netWorth)}
                </strong>
              </span>
              <span>
                Surplus:{' '}
                <strong className="mono">{formatCurrency(goalEval.currentMonthlyCapacity)}/mo</strong>
              </span>
            </div>

            {activeTab === 'goal' && (
              <GoalAndInvestmentCard
                goal={activePlan.goal}
                evaluation={goalEval}
                opportunities={opportunities}
                warnings={warnings}
                onChangeGoal={(goal) => updateActivePlan((p) => ({ ...p, goal }))}
                onApplyOpportunity={handleApplyOpportunity}
                onGoToTree={() => setActiveTab('tree')}
              />
            )}

            {activeTab === 'tree' && (
              <FinancialTree
                tree={treeData}
                activeStrategy={activePlan.levers.strategy}
                subChoices={activePlan.levers.subChoices}
                goalTargetAmount={activePlan.goal.targetAmount}
                goalMetric={activePlan.goal.metric}
                onSelectBranch={(strategy) =>
                  updateActivePlan((p) => ({
                    ...p,
                    levers: { ...p.levers, strategy },
                  }))
                }
                onChangeSubChoice={(key, value) =>
                  updateActivePlan((p) => ({
                    ...p,
                    levers: {
                      ...p.levers,
                      subChoices: { ...p.levers.subChoices, [key]: value },
                    },
                  }))
                }
                onSimulateBranch={(strategy) => {
                  updateActivePlan((p) => ({
                    ...p,
                    levers: { ...p.levers, strategy },
                  }));
                  setActiveTab('simulator');
                }}
              />
            )}

            {activeTab === 'simulator' && (
              <NetWorthSimulator
                plan={activePlan}
                onChangeLevers={(levers) => updateActivePlan((p) => ({ ...p, levers }))}
                onUpdateCashApr={(targetApr) =>
                  updateActivePlan((p) => ({
                    ...p,
                    assets: p.assets.map((a) =>
                      a.category === 'cash' && a.annualReturnPct < targetApr
                        ? { ...a, annualReturnPct: targetApr }
                        : a,
                    ),
                  }))
                }
              />
            )}
          </>
        )}
      </main>

      <EditDetailsDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        store={store}
        plan={activePlan}
        onUpdatePlan={updateActivePlan}
        onReopenOnboarding={reopenOnboarding}
        onSelectPlan={selectPlan}
        onCreateFromPreset={createProfileFromPreset}
        onApplyPresetToCurrent={applyPresetToCurrent}
        onDuplicateActive={duplicateActivePlan}
        onDeletePlan={deletePlan}
        onImportJson={importPlanJson}
      />
    </div>
  );
}

export default App;
