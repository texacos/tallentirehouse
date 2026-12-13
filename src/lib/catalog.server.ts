// Server-only catalogue helpers: categories and per-location stock from the database.
import { createClient } from "@supabase/supabase-js";
import type { CategoryRow } from "./categories";
import type { Product, ProductVariant } from "./products";

function publicClient() {
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
  });
}

export async function fetchCategoryRows(): Promise<CategoryRow[]> {
  const { data, error } = await publicClient()
    .from("categories")
    .select("id,slug,label,parent_id,sort_order,image_url,unit")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => ({
    id: r.id,
    slug: r.slug,
    label: r.label,
    parent_id: r.parent_id,
    sort_order: r.sort_order,
    image_url: r.image_url,
    unit: r.unit,
  }));
}

/** Available stock by SKU, summed over locations that count towards the webshop. */
export async function fetchAvailability(): Promise<Map<string, number>> {
  const { data, error } = await publicClient().rpc("catalog_availability");
  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((r: { sku: string; available: number }) => [r.sku, Number(r.available)]));
}

/** Replace product/variant stock with per-location inventory. */
export function applyAvailability<T extends Pick<Product, "sku" | "stock" | "variants">>(
  p: T,
  avail: Map<string, number>,
): T {
  if (p.variants.length > 0) {
    const variants = p.variants.map((v: ProductVariant) =>
      v.sku && avail.has(v.sku) ? { ...v, stock: avail.get(v.sku)! } : v,
    );
    return { ...p, variants };
  }
  return p.sku && avail.has(p.sku) ? { ...p, stock: avail.get(p.sku)! } : p;
}

/** Visible garment styles for the clothing pages. */
export async function fetchStyleRows() {
  const { mapStyleRow } = await import("./garment-styles");
  const { data, error } = await publicClient()
    .from("garment_styles")
    .select("id,slug,name,image_url,description,name_story,size_fit,measurements,category_slugs,is_active,sort_order")
    .eq("is_active", true)
    .order("sort_order");
  if (error) throw new Error(error.message);
  return ((data ?? []) as Array<Record<string, unknown>>).map(mapStyleRow);
}
