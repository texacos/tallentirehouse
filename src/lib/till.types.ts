import { z } from "zod";
import { roundToIncrement, type RoundingMode } from "./rounding";
export const TILL_IDLE_MS = 5 * 60 * 1000;
export const TILL_ROLES = ["admin", "owner", "manager", "assistant"];
export const canUseTill = (roles: string[], active: boolean) =>
  active && roles.some((r) => TILL_ROLES.includes(r));
/** Built-in till currencies; owners can add more cash currencies in Admin → Currencies. */
export const BUILTIN_CURRENCIES = ["LKR", "USD", "EUR"] as const;
export const tillCurrencySchema = z.string().regex(/^[A-Z]{3}$/);
export type TillCurrency = string;
export const discountSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("percent"),
    value: z.number().finite().min(0).max(100),
  }),
  z.object({
    type: z.literal("amount"),
    value: z.number().finite().positive().max(1e9),
    currency: tillCurrencySchema,
  }),
]);
export type TillDiscount = z.infer<typeof discountSchema>;
export type PriceRules = {
  lkr: number | null;
  eur: number | null;
  lkrDate: string | null;
  eurDate: string | null;
  rounding: { currency: string; increment: number; mode: RoundingMode }[];
  /** Units per 1 USD for every active till currency that has a saved rate. */
  rates?: Record<string, { rate: number; date: string | null }>;
  /** Active cash currencies in display order (LKR, USD, EUR first). */
  cashCurrencies?: string[];
};
/** Units of `currency` per 1 USD, or null when no usable rate is saved. */
export function tillRate(currency: TillCurrency, rules: PriceRules): number | null {
  const rate =
    currency === "USD" ? 1 : currency === "LKR" ? rules.lkr : currency === "EUR" ? rules.eur : (rules.rates?.[currency]?.rate ?? null);
  return rate !== null && Number.isFinite(rate) && rate > 0 ? rate : null;
}
export const cashCurrenciesOf = (rules: PriceRules | null | undefined): string[] =>
  rules?.cashCurrencies?.length ? rules.cashCurrencies : [...BUILTIN_CURRENCIES];
export function tillPrice(usd: number, currency: TillCurrency, rules: PriceRules): number | null {
  const rate = tillRate(currency, rules);
  if (rate === null || !Number.isFinite(usd) || usd < 0)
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
/** Scanners type the stored code verbatim; tolerate stray whitespace and lower-case keyboard layouts. */
export function normalizeScannedCode(raw: string): string {
  return raw.replace(/\s+/g, "").toUpperCase().slice(0, 100);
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
export const basketLineSchema = z.object({
  variantId: z.string().uuid(),
  quantity: z.number().finite().positive().max(100000),
  discount: discountSchema.nullable().optional(),
});
export type BasketLine = z.infer<typeof basketLineSchema>;
export const basketSchema = z
  .array(basketLineSchema)
  .min(1)
  .max(200)
  .refine(
    (lines) => new Set(lines.map((l) => l.variantId)).size === lines.length,
    "Duplicate basket items",
  );
export const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
