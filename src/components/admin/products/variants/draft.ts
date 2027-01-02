import type { AdminVariant } from "@/lib/admin-products.types";

export const newKey = (): string => crypto.randomUUID().slice(0, 12);
export const rowKey = (v: AdminVariant, index: number): string => v.key ?? `row-${index}`;

/** A new, unsaved variant: no identity, no stock, main image inherited. */
export function draftVariant(over: Partial<AdminVariant> = {}): AdminVariant {
  return { size: "", colour: "", material: "", sku: "", barcode: "", price: 0, stock: 0, weight_kg: 0, image: "", attributes: { price_source: "missing" }, original_sku: "", key: newKey(), ...over };
}

export type InactiveVariant = { sku: string; size: string; colour: string; material: string; price: number; weight_kg: number; image: string; onHand: number; attributes?: Record<string, string> };

/** Brings an inactive variant back with its original identity (same SKU, stock record and history). */
export const reactivated = (v: InactiveVariant): AdminVariant =>
  draftVariant({ size: v.size || v.sku, colour: v.colour, material: v.material, sku: v.sku, original_sku: v.sku, reactivate: true, price: v.price, weight_kg: v.weight_kg, image: v.image, stock: v.onHand, attributes: v.attributes ?? {} });

export const variantLabel = (v: { size: string; colour: string; material: string }): string =>
  [v.size, v.colour, v.material].map((x) => x.trim()).filter(Boolean).join(" · ") || "New variant";
