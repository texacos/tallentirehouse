import { validStockPrecision } from "./stock-quantity";

export function validTransferQuantity(quantity: number, unit: string, available: number): boolean {
  return quantity > 0 && quantity <= available && validStockPrecision(quantity, unit);
}

export function suggestedTransferSource(studio: number, shop: number, preferred: "STUDIO" | "SHOP" = "STUDIO"): "STUDIO" | "SHOP" {
  return shop > 0 && studio <= 0 ? "SHOP" : studio > 0 && shop <= 0 ? "STUDIO" : preferred;
}

export function transferableStock(level: { onHand: number; reserved: number; damaged: number; held?: number }): number {
  return Math.max(0, level.onHand - level.reserved - level.damaged - (level.held ?? 0));
}