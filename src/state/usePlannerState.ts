import { useCallback, useEffect, useRef, useState } from 'react';
import { STARTER_PRESETS } from '../data/presets';
import type { UserFinancialPlan } from '../types/finance';

const STORAGE_KEY = 'roots_paths_planner_v1';

export interface SavedStoreState {
  activePlanId: string;
  hasCompletedOnboarding: boolean;
  plans: UserFinancialPlan[];
}

const DEFAULT_SUB_CHOICES = {
  propertyTiming: 'later_yr4' as const,
  retirementTaxType: 'roth' as const,
  debtAprThreshold: 8 as const,
  bufferTargetMode: 'standard' as const,
  equityTilt: 'balanced_80' as const,
};

function migratePlan(plan: UserFinancialPlan): UserFinancialPlan {
  return {
    ...plan,
    cashflow: {
      ...plan.cashflow,
      autoEstimateTakeHome: plan.cashflow.autoEstimateTakeHome ?? true,
    },
    riskProfile: {
      ...plan.riskProfile,
      cashNeedHorizon: plan.riskProfile.cashNeedHorizon ?? 'medium_3_5yr',
    },
    levers: {
      ...plan.levers,
      crashStressTest: plan.levers.crashStressTest ?? false,
      subChoices: {
        ...DEFAULT_SUB_CHOICES,
        ...(plan.levers.subChoices ?? {}),
      },
    },
  };
}

function createBlankPlan(): UserFinancialPlan {
  return {
    id: 'my-personal-plan',
    name: 'My Financial Plan',
    description: 'Your personal saved financial baseline and 5-year simulation.',
    updatedAt: new Date().toISOString(),
    cashflow: {
      annualGrossIncome: 0,
      netMonthlyIncome: 0,
      autoEstimateTakeHome: true,
      monthlyEssentialExpenses: 0,
      monthlyDiscretionaryExpenses: 0,
      employerMatchPct: 4,
    },
    assets: [
      {
        id: 'a-cash',
        name: 'Cash / High-Yield Savings',
        category: 'cash',
        balance: 0,
        annualReturnPct: 4.1,
        monthlyContribution: 0,
        isLiquid: true,
      },
      {
        id: 'a-401k',
        name: '401(k) Retirement',
        category: 'retirement_401k',
        balance: 0,
        annualReturnPct: 7.5,
        monthlyContribution: 0,
        isLiquid: false,
      },
      {
        id: 'a-ira',
        name: 'Roth / Traditional IRA',
        category: 'retirement_ira',
        balance: 0,
        annualReturnPct: 7.5,
        monthlyContribution: 0,
        isLiquid: false,
      },
      {
        id: 'a-brokerage',
        name: 'Stocks / Index Brokerage',
        category: 'brokerage',
        balance: 0,
        annualReturnPct: 7.5,
        monthlyContribution: 0,
        isLiquid: true,
      },
    ],
    liabilities: [],
    riskProfile: {
      age: 24,
      horizonYears: 25,
      cashNeedHorizon: 'medium_3_5yr',
      incomeStability: 'moderate',
      householdEarners: 1,
      dependentsCount: 0,
      upcomingObligations5Yr: 0,
      geoTier: 'MCOL',
      housingStatus: 'rent',
      geoMobility: 'flexible',
      subjectiveTolerance: 3,
    },
    goal: {
      title: 'Reach $150k Net Worth in 5 Years',
      metric: 'net_worth',
      targetAmount: 150000,
      targetYears: 5,
    },
    levers: {
      strategy: 'steady_foundation',
      extraMonthlySavings: 0,
      annualIncomeGrowthPct: 3.0,
      marketRegime: 'base',
      crashStressTest: false,
      inflationRatePct: 2.5,
      showRealDollars: false,
      propertyTargetPrice: 460000,
      propertyPurchaseMonth: 48,
      subChoices: { ...DEFAULT_SUB_CHOICES },
    },
  };
}

function createInitialStore(): SavedStoreState {
  const blankPlan = createBlankPlan();
  return {
    activePlanId: blankPlan.id,
    hasCompletedOnboarding: false,
    plans: [blankPlan],
  };
}

function normalizeStore(parsed: Partial<SavedStoreState> | null): SavedStoreState {
  if (!parsed || !Array.isArray(parsed.plans) || parsed.plans.length === 0) {
    return createInitialStore();
  }
  return {
    activePlanId: parsed.activePlanId || parsed.plans[0].id,
    hasCompletedOnboarding: parsed.hasCompletedOnboarding ?? true,
    plans: parsed.plans.map(migratePlan),
  };
}

function loadFromLocalStorage(): SavedStoreState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialStore();
    return normalizeStore(JSON.parse(raw) as Partial<SavedStoreState>);
  } catch {
    return createInitialStore();
  }
}

export function usePlannerState() {
  const wasLocalEmptyOnInitRef = useRef<boolean>(
    (() => {
      try {
        return !window.localStorage.getItem(STORAGE_KEY);
      } catch {
        return true;
      }
    })(),
  );
  const [store, setStore] = useState<SavedStoreState>(() => loadFromLocalStorage());
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'local-only'>('saved');
  const [lastSavedAt, setLastSavedAt] = useState<string>(() => new Date().toISOString());
  const [hydrationDone, setHydrationDone] = useState<boolean>(false);
  const syncTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/profiles')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload: { exists?: boolean; data?: Partial<SavedStoreState> } | null) => {
        if (cancelled) return;
        if (wasLocalEmptyOnInitRef.current && payload?.exists && payload.data?.plans?.length) {
          const normalized = normalizeStore(payload.data);
          setStore(normalized);
          window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setHydrationDone(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrationDone) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
    } catch {}

    setSaveStatus('saving');
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      fetch('/api/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(store),
      })
        .then((res) => {
          if (res.ok) {
            setSaveStatus('saved');
            setLastSavedAt(new Date().toISOString());
          } else {
            setSaveStatus('local-only');
          }
        })
        .catch(() => {
          setSaveStatus('local-only');
          setLastSavedAt(new Date().toISOString());
        });
    }, 350);

    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [store, hydrationDone]);

  const activePlan =
    store.plans.find((p) => p.id === store.activePlanId) ?? store.plans[0];

  const updateActivePlan = useCallback(
    (updater: (prev: UserFinancialPlan) => UserFinancialPlan) => {
      setStore((prev) => ({
        ...prev,
        plans: prev.plans.map((p) =>
          p.id === prev.activePlanId
            ? { ...updater(p), updatedAt: new Date().toISOString() }
            : p,
        ),
      }));
    },
    [],
  );

  const completeOnboarding = useCallback((finalPlan?: UserFinancialPlan) => {
    setStore((prev) => ({
      ...prev,
      hasCompletedOnboarding: true,
      plans: finalPlan
        ? prev.plans.map((p) =>
            p.id === prev.activePlanId
              ? { ...finalPlan, updatedAt: new Date().toISOString() }
              : p,
          )
        : prev.plans,
    }));
  }, []);

  const useSamplePresetOnboard = useCallback((presetId: string) => {
    const preset = STARTER_PRESETS.find((p) => p.id === presetId) ?? STARTER_PRESETS[0];
    setStore((prev) => ({
      ...prev,
      hasCompletedOnboarding: true,
      plans: prev.plans.map((p) =>
        p.id === prev.activePlanId
          ? migratePlan({
              ...structuredClone(preset),
              id: p.id,
              name: preset.name,
              updatedAt: new Date().toISOString(),
            })
          : p,
      ),
    }));
  }, []);

  const reopenOnboarding = useCallback(() => {
    setStore((prev) => ({ ...prev, hasCompletedOnboarding: false }));
  }, []);

  const selectPlan = useCallback((planId: string) => {
    setStore((prev) => ({ ...prev, activePlanId: planId }));
  }, []);

  const createProfileFromPreset = useCallback((presetId: string, customName?: string) => {
    const preset = STARTER_PRESETS.find((p) => p.id === presetId) ?? STARTER_PRESETS[0];
    const newId = `plan-${Date.now()}`;
    const newPlan: UserFinancialPlan = migratePlan({
      ...structuredClone(preset),
      id: newId,
      name: customName?.trim() || `${preset.name} (Copy)`,
      updatedAt: new Date().toISOString(),
    });
    setStore((prev) => ({
      ...prev,
      hasCompletedOnboarding: true,
      activePlanId: newId,
      plans: [...prev.plans, newPlan],
    }));
  }, []);

  const applyPresetToCurrent = useCallback((presetId: string) => {
    const preset = STARTER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setStore((prev) => ({
      ...prev,
      plans: prev.plans.map((p) =>
        p.id === prev.activePlanId
          ? migratePlan({
              ...structuredClone(preset),
              id: p.id,
              name: p.name,
              updatedAt: new Date().toISOString(),
            })
          : p,
      ),
    }));
  }, []);

  const duplicateActivePlan = useCallback(() => {
    setStore((prev) => {
      const current = prev.plans.find((p) => p.id === prev.activePlanId) ?? prev.plans[0];
      const newId = `plan-${Date.now()}`;
      const copy: UserFinancialPlan = {
        ...structuredClone(current),
        id: newId,
        name: `${current.name} · Scenario`,
        updatedAt: new Date().toISOString(),
      };
      return {
        ...prev,
        activePlanId: newId,
        plans: [...prev.plans, copy],
      };
    });
  }, []);

  const deletePlan = useCallback((planId: string) => {
    setStore((prev) => {
      if (prev.plans.length <= 1) return prev;
      const remaining = prev.plans.filter((p) => p.id !== planId);
      const nextActive =
        prev.activePlanId === planId ? remaining[0].id : prev.activePlanId;
      return {
        ...prev,
        activePlanId: nextActive,
        plans: remaining,
      };
    });
  }, []);

  const importPlanJson = useCallback((jsonText: string): boolean => {
    try {
      const parsed = JSON.parse(jsonText) as UserFinancialPlan | SavedStoreState;
      if ('plans' in parsed && Array.isArray(parsed.plans) && parsed.plans.length > 0) {
        setStore({ ...normalizeStore(parsed), hasCompletedOnboarding: true });
        return true;
      }
      if ('cashflow' in parsed && 'assets' in parsed && 'liabilities' in parsed) {
        const importedId = `imported-${Date.now()}`;
        const importedPlan: UserFinancialPlan = migratePlan({
          ...parsed,
          id: importedId,
          name: parsed.name || 'Imported Financial Plan',
          updatedAt: new Date().toISOString(),
        });
        setStore((prev) => ({
          ...prev,
          hasCompletedOnboarding: true,
          activePlanId: importedId,
          plans: [...prev.plans, importedPlan],
        }));
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  return {
    store,
    activePlan,
    saveStatus,
    lastSavedAt,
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
  };
}
