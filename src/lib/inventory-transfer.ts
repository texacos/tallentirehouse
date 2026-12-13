import { validStockPrecision } from "./stock-quantity";

export function validTransferQuantity(quantity: number, unit: string, available: number): boolean {
  return quantity > 0 && quantity <= available && validStockPrecision(quantity, unit);
}