export function formatCurrency(value: number, compact = false): string {
  const rounded = Math.round(value);
  if (compact) {
    const abs = Math.abs(rounded);
    const sign = rounded < 0 ? '-' : '';
    if (abs >= 1_000_000) {
      return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 1_000) {
      return `${sign}$${(abs / 1_000).toFixed(abs >= 100_000 ? 0 : 1)}k`;
    }
  }
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(rounded);
}

export function formatSignedCurrency(value: number, compact = false): string {
  const prefix = value > 0 ? '+' : '';
  return `${prefix}${formatCurrency(value, compact)}`;
}

export function formatPercent(value: number, decimals = 1): string {
  return `${value.toFixed(decimals)}%`;
}
