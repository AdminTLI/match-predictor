/**
 * Prefer PropLine `price_decimal`; fall back to American `price`.
 */

export function americanToDecimal(american: number): number | null {
  if (!Number.isFinite(american) || american === 0) return null;
  if (american > 0) return american / 100 + 1;
  return 100 / Math.abs(american) + 1;
}

export function outcomeDecimalPrice(outcome: {
  price: number;
  price_decimal?: number;
}): number | null {
  const dec = outcome.price_decimal;
  if (typeof dec === "number" && Number.isFinite(dec) && dec > 1) {
    return Math.round(dec * 100) / 100;
  }
  // PropLine sometimes already sends decimal in `price` (> ~1.01 and < ~100).
  if (
    typeof outcome.price === "number" &&
    Number.isFinite(outcome.price) &&
    outcome.price > 1.01 &&
    outcome.price < 100 &&
    !Number.isInteger(outcome.price)
  ) {
    return Math.round(outcome.price * 100) / 100;
  }
  const fromAm = americanToDecimal(outcome.price);
  if (fromAm == null || !(fromAm > 1)) return null;
  return Math.round(fromAm * 100) / 100;
}
