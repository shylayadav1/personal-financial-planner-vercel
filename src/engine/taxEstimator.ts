import type { GeoTier } from '../types/finance';

export interface TakeHomeEstimate {
  estimatedMonthlyTakeHome: number;
  estimatedAnnualTax: number;
  effectiveTaxRatePct: number;
  marginalFederalPct: number;
}

const FEDERAL_BRACKETS_SINGLE: [number, number][] = [
  [11925, 0.10],
  [48475, 0.12],
  [103350, 0.22],
  [197300, 0.24],
  [250525, 0.32],
  [626350, 0.35],
  [Infinity, 0.37],
];

const STANDARD_DEDUCTION_SINGLE = 15000;

const GEO_STATE_TAX_RATE: Record<GeoTier, number> = {
  HCOL: 0.065,
  MCOL: 0.042,
  LCOL: 0.025,
};

export function estimateMonthlyTakeHome(
  annualGrossIncome: number,
  geoTier: GeoTier,
  householdEarners: 1 | 2 = 1,
): TakeHomeEstimate {
  const gross = Math.max(0, annualGrossIncome);
  if (gross <= 0) {
    return {
      estimatedMonthlyTakeHome: 0,
      estimatedAnnualTax: 0,
      effectiveTaxRatePct: 0,
      marginalFederalPct: 10,
    };
  }

  // Scale brackets by 1.85x as a practical approximation when dual-income joint filing
  const filingScale = householdEarners === 2 ? 1.85 : 1;
  const taxableIncome = Math.max(0, gross - STANDARD_DEDUCTION_SINGLE * filingScale);

  let federalTax = 0;
  let prevCap = 0;
  let marginalFederalPct = 10;

  for (const [rawCap, rate] of FEDERAL_BRACKETS_SINGLE) {
    const cap = rawCap === Infinity ? Infinity : rawCap * filingScale;
    if (taxableIncome <= prevCap) break;
    const slice = Math.min(taxableIncome, cap) - prevCap;
    if (slice > 0) {
      federalTax += slice * rate;
      marginalFederalPct = Math.round(rate * 100);
    }
    prevCap = cap;
  }

  // FICA: 6.2% Social Security up to $176,100 per earner + 1.45% Medicare
  const ssCap = 176100 * householdEarners;
  const socialSecurity = Math.min(gross, ssCap) * 0.062;
  const medicare = gross * 0.0145 + Math.max(0, gross - 200000 * householdEarners) * 0.009;
  const stateTax = Math.max(0, gross - 8000 * filingScale) * GEO_STATE_TAX_RATE[geoTier];

  const estimatedAnnualTax = Math.round(federalTax + socialSecurity + medicare + stateTax);
  const netAnnual = Math.max(0, gross - estimatedAnnualTax);
  const estimatedMonthlyTakeHome = Math.round(netAnnual / 12);
  const effectiveTaxRatePct = Math.round((estimatedAnnualTax / gross) * 1000) / 10;

  return {
    estimatedMonthlyTakeHome,
    estimatedAnnualTax,
    effectiveTaxRatePct,
    marginalFederalPct,
  };
}
