export type RoundingMode = "nearest" | "up" | "down";

/** Rounds an amount to a currency's increment (e.g. LKR 50, EUR 1). */
export function roundToIncrement(amount: number, increment: number, mode: RoundingMode = "nearest"): number {
  if (!(increment > 0)) return amount;
  const steps = amount / increment;
  const n = mode === "up" ? Math.ceil(steps - 1e-9) : mode === "down" ? Math.floor(steps + 1e-9) : Math.round(steps);
  return Math.round(n * increment * 100) / 100;
}
