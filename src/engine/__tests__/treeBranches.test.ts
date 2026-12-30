import { describe, expect, it } from 'vitest';
import { STARTER_PRESETS } from '../../data/presets';
import { buildFinancialTree } from '../treeBranches';

describe('buildFinancialTree', () => {
  it('produces 4 foundational roots and 5 distinct 5-year strategy branches', () => {
    const plan = structuredClone(STARTER_PRESETS[1]);
    const tree = buildFinancialTree(plan);

    expect(tree.roots).toHaveLength(4);
    expect(tree.branches).toHaveLength(5);
    expect(tree.branches.filter((b) => b.recommended)).toHaveLength(1);

    for (const branch of tree.branches) {
      expect(branch.bearYear5NetWorth).toBeLessThanOrEqual(branch.bullYear5NetWorth);
      expect(branch.baseResult.snapshots).toHaveLength(61);
      expect(branch.subFork.optionA.label).not.toBe(branch.subFork.optionB.label);
      expect(branch.subFork.optionA.year5NetWorth).toBeGreaterThan(0);
      expect(branch.subFork.optionB.year5NetWorth).toBeGreaterThan(0);
    }
  });
});
