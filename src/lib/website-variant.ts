import { validVariantPrice } from "./variant-calculations";
export type VariantIdentity = { id?: string; sku?: string; size: string; colour?: string; material?: string; price: number; weight_kg?: number; attributes?: Record<string,string>; stock?: number };
export function resolveWebsiteVariant<T extends VariantIdentity>(variants: T[], item: { variantId?: string; size?: string }): T | undefined {
  if (item.variantId) return variants.find(v => v.id === item.variantId);
  if (!item.size) return undefined;
  const matches = variants.filter(v => v.size === item.size);
  return matches.length === 1 ? matches[0] : undefined;
}
export function variantOptionName(v: VariantIdentity): string { return [v.size,v.colour,v.material].filter(Boolean).join(" · "); }
export function purchasableVariant(v: VariantIdentity): boolean { return validVariantPrice(v) && (v.stock ?? 0) > 0; }
export function sameBasketLine(a: { slug: string; variantId?: string; size?: string }, slug: string, size?: string, variantId?: string): boolean {
  return a.slug === slug && (variantId || a.variantId ? !!variantId && a.variantId === variantId : (a.size ?? "") === (size ?? ""));
}