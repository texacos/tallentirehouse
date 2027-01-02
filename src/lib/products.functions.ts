import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Product, ProductVariant } from "./products";
import { applyAvailability, fetchAvailability } from "./catalog.server";

// Public catalog reader. Uses the server publishable key + the anon SELECT
// policy on public.products, so it's safe on every route (including SSR
// prerender) without a signed-in user.
export const fetchAllProducts = createServerFn({ method: "GET" }).handler(
  async (): Promise<Product[]> => {
    const supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_PUBLISHABLE_KEY!,
      {
        auth: {
          storage: undefined,
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );
    const { data, error } = await supabase
      .from("products")
      .select(
        "id,slug,name,sku,price,track_inventory,backorders,weight_kg,colour,description,care_instructions,dimensions,how_we_make_it,categories,garment_style_id,images,variants,stock,created_at",
      )
      .eq("sell_online", true)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    const avail = await fetchAvailability();
    const { data: identities, error: identityError } = await supabase.rpc("catalog_variant_identities");
    if (identityError) throw new Error("Could not load product choices.");
    const ids = new Map<string, string>((identities ?? []).map((v: { sku: string; id: string }) => [v.sku, v.id] as const));
    return (data ?? []).map((row: Record<string, unknown>) => applyAvailability({
      id: row.id as string,
      track_inventory: row.track_inventory !== false,
      backorders: row.backorders === true,
      slug: row.slug as string,
      name: row.name as string,
      sku: (row.sku as string | null) ?? "",
      price: Number(row.price ?? 0),
      weight_kg: Number(row.weight_kg ?? 0.5),
      colour: (row.colour as string | null) ?? "",
      description: (row.description as string | null) ?? "",
      care_instructions: (row.care_instructions as string | null) ?? "",
      dimensions: (row.dimensions as string | null) ?? "",
      how_we_make_it: (row.how_we_make_it as string | null) ?? "",
      categories: ((row.categories as string[] | null) ?? []) as string[],
      images: ((row.images as string[] | null) ?? []) as string[],
      variants: ((Array.isArray(row.variants) ? row.variants : []) as ProductVariant[]).map(v => ({ ...v, ...(v.sku && ids.has(v.sku) ? { id: ids.get(v.sku)! } : {}) })),
      stock: Number(row.stock ?? 0),
      garment_style_id: (row.garment_style_id as string | null) ?? null,
    }, avail));
  },
);
