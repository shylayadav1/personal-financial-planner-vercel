import { describe, expect, it } from 'vitest';
import { STARTER_PRESETS } from '../../data/presets';
import { simulateFiveYears } from '../simulator';
import { buildSummaryRowFormulas, buildWorkingRowFormulas } from '../workbookFormulas';

describe('workbookFormulas', () => {
  it('populates monthly audit details on all 61 snapshots and builds accurate summary & working formulas', () => {
    const plan = structuredClone(STARTER_PRESETS[0]);
    const sim = simulateFiveYears(plan);

    expect(sim.snapshots).toHaveLength(61);
    for (const snap of sim.snapshots) {
      expect(snap.audit).toBeDefined();
      expect(snap.totalAssets - snap.totalLiabilities).toBe(snap.netWorth);
    }

    const yr5Summary = buildSummaryRowFormulas(sim.snapshots, 5, plan);
    expect(yr5Summary.netWorth.cellRef).toBe('SimSummary!H7');
    expect(yr5Summary.netWorth.formula).toBe('=F7 - G7');
    expect(yr5Summary.netWorth.substituted).toContain('=');
    expect(yr5Summary.netWorth.plainExplanation.length).toBeGreaterThan(10);

    const mo12Working = buildWorkingRowFormulas(sim.snapshots, 12, plan);
    expect(mo12Working.netWorth.cellRef).toBe('Working!Q14');
    expect(mo12Working.netWorth.formula).toBe('=O14 - P14');
    expect(mo12Working.takeHomeIncome.substituted).toContain('=');
    expect(mo12Working.cash.formula).toContain('K13');
  });
});
