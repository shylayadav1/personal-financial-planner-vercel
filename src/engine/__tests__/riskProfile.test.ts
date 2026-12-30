import { describe, expect, it } from 'vitest';
import { STARTER_PRESETS } from '../../data/presets';
import { scoreRiskProfile } from '../riskProfile';

describe('scoreRiskProfile', () => {
  it('requires deeper emergency buffer and lowers capacity for single-earner HCOL with dependents and variable income', () => {
    const base = structuredClone(STARTER_PRESETS[0]);

    const vulnerable = scoreRiskProfile(
      {
        ...base.riskProfile,
        age: 35,
        incomeStability: 'variable',
        householdEarners: 1,
        dependentsCount: 2,
        geoTier: 'HCOL',
        housingStatus: 'planning_to_buy',
        subjectiveTolerance: 5,
      },
      base.cashflow,
      base.assets,
      base.liabilities,
    );

    const resilient = scoreRiskProfile(
      {
        ...base.riskProfile,
        age: 28,
        incomeStability: 'high',
        householdEarners: 2,
        dependentsCount: 0,
        geoTier: 'LCOL',
        housingStatus: 'rent',
        subjectiveTolerance: 4,
      },
      base.cashflow,
      [
        {
          id: 'cash-big',
          name: 'HYSA',
          category: 'cash',
          balance: 45000,
          annualReturnPct: 4,
          monthlyContribution: 0,
          isLiquid: true,
        },
      ],
      [],
    );

    expect(vulnerable.recommendedEmergencyMonths).toBeGreaterThan(resilient.recommendedEmergencyMonths);
    expect(vulnerable.capacityScore).toBeLessThan(resilient.capacityScore);
    expect(vulnerable.constraints.length).toBeGreaterThan(0);
  });
});
