export type PriceVariant = { price?: number | null; size?: string; sku?: string; weight_kg?: number | null; attributes?: Record<string, string>; is_active?: boolean };
export function validVariantPrice(v: PriceVariant): boolean {
  return v.is_active !== false && typeof v.price === "number" && Number.isFinite(v.price) && v.price >= 0 && v.attributes?.["price_source"] !== "missing" && (v.price > 0 || v.attributes?.["zero_price_confirmed"] === "true");
}
export function variantCalculations(variants: PriceVariant[]) {
  const active = variants.filter(v => v.is_active !== false);
  const priced = active.filter(validVariantPrice);
  const lowest = [...priced].sort((a,b) => a.price! - b.price!)[0];
  const highest = [...priced].sort((a,b) => b.price! - a.price!)[0];
  const weighted = active.filter(v => Number.isFinite(v.weight_kg) && Number(v.weight_kg) > 0);
  const heaviest = [...weighted].sort((a,b) => Number(b.weight_kg) - Number(a.weight_kg))[0];
  return { minimum: lowest ? Math.round(lowest.price! * 100) / 100 : null, maximum: highest?.price ?? null, lowest, heaviest, weight: heaviest?.weight_kg ?? null, missing: active.filter(v => !validVariantPrice(v)), inherited: active.length - weighted.length };
}
export function calculatedProduct<T extends { variants: PriceVariant[]; price: number; weight_kg: number; price_mode?: string; weight_mode?: string }>(p: T): T {
  if (!p.variants.length) return p;
  const c = variantCalculations(p.variants);
  return { ...p, price: p.price_mode === "automatic" && c.minimum != null ? c.minimum : p.price, weight_kg: p.weight_mode === "automatic" && c.weight != null ? c.weight : p.weight_kg };
}