export function validTransferQuantity(quantity: number, unit: string, available: number): boolean {
  return Number.isFinite(quantity) && quantity > 0 && quantity <= available &&
    (unit === "metre" ? Math.abs(quantity * 1000 - Math.round(quantity * 1000)) < 1e-8 : Number.isInteger(quantity));
}