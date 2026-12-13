/** Round metre arithmetic immediately so binary floating-point never reaches stock displays. */
export function roundMetres(value: number): number {
  return Math.round((value + Number.EPSILON) * 10) / 10;
}

export function validStockPrecision(quantity: number, unit: string): boolean {
  return (
    Number.isFinite(quantity) &&
    (unit === "metre"
      ? Math.abs(quantity * 10 - Math.round(quantity * 10)) < 1e-8
      : Number.isInteger(quantity))
  );
}

export function formatStockQuantity(quantity: number, unit: string): string {
  const value = unit === "metre" ? roundMetres(quantity) : quantity;
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: unit === "metre" ? 1 : 0,
  }).format(value);
}
