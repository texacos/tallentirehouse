import { z } from "zod";
import { roundToIncrement, type RoundingMode } from "./rounding";
export const TILL_IDLE_MS = 5 * 60 * 1000;
export const TILL_ROLES = ["admin", "owner", "manager", "assistant"];
export const canUseTill = (roles: string[], active: boolean) =>
  active && roles.some((r) => TILL_ROLES.includes(r));
export type TillCurrency = "LKR" | "USD" | "EUR";
export type PriceRules = {
  lkr: number | null;
  eur: number | null;
  lkrDate: string | null;
  eurDate: string | null;
  rounding: { currency: string; increment: number; mode: RoundingMode }[];
};
export function tillPrice(usd: number, currency: TillCurrency, rules: PriceRules): number | null {
  const rate = currency === "USD" ? 1 : currency === "LKR" ? rules.lkr : rules.eur;
  if (rate === null || !Number.isFinite(rate) || rate <= 0 || !Number.isFinite(usd) || usd < 0)
    return null;
  const rule = rules.rounding.find((r) => r.currency === currency);
  return roundToIncrement(
    usd * rate,
    rule?.increment ?? (currency === "LKR" ? 50 : currency === "EUR" ? 1 : 0.01),
    rule?.mode ?? "nearest",
  );
}
export function validTillQuantity(quantity: number, unit: string, available: number): boolean {
  return (
    Number.isFinite(quantity) &&
    quantity > 0 &&
    quantity <= available &&
    (unit === "metre"
      ? Math.abs(quantity * 100 - Math.round(quantity * 100)) < 1e-8
      : Number.isInteger(quantity))
  );
}
export function tillAvailable(item: { unit: string; shop: number; studio: number }): number {
  return item.shop;
}
export function stockedTillItems<T extends { unit: string; shop: number; studio: number }>(items: T[]): T[] {
  return items.filter((item) => tillAvailable(item) > 0);
}
export type TillItem = {
  id: string;
  productId: string;
  name: string;
  sku: string;
  barcode: string | null;
  size: string | null;
  colour: string | null;
  image: string | null;
  categories: string[];
  unit: string;
  usd: number;
  shop: number;
  studio: number;
};
export type BasketLine = { variantId: string; quantity: number };
export const basketSchema = z
  .array(
    z.object({
      variantId: z.string().uuid(),
      quantity: z.number().finite().positive().max(100000),
    }),
  )
  .min(1)
  .max(200)
  .refine(
    (lines) => new Set(lines.map((l) => l.variantId)).size === lines.length,
    "Duplicate basket items",
  );
export const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
