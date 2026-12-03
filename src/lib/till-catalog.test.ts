import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { loadTillItems } from "./till.server";

const candidates = Array.from({ length: 61 }, (_, index) => {
  const number = index + 1;
  return {
    id: `v${number}`,
    product_id: `p${number}`,
    sku: `SKU-${String(number).padStart(3, "0")}`,
    barcode: null,
    size: null,
    colour: null,
    image: null,
    unit: "piece",
    price_usd: 10,
    is_default: true,
    products: {
      name: `Product ${number}`,
      categories: [],
      images: [],
      status: "published",
      price: 10,
      sale_price: null,
      barcode: null,
    },
  };
});

function catalogDb(): SupabaseClient<Database> {
  const levels = [
    { variant_id: "v61", location_id: "shop", on_hand: 5, reserved: 0, damaged: 0 },
    { variant_id: "v61", location_id: "studio", on_hand: 20, reserved: 0, damaged: 0 },
  ];

  return {
    from: (table: string) => {
      if (table === "inventory_levels") {
        let shopOnly = false;
        let variantIds: string[] | null = null;
        const query = {
          select: () => query,
          eq: (field: string, value: string) => {
            if (field === "location_id" && value === "shop") shopOnly = true;
            return query;
          },
          in: (field: string, values: string[]) => {
            if (field === "variant_id") variantIds = values;
            return query;
          },
          order: () => query,
          range: async (from: number, to: number) => ({
            data: levels.filter((level) => level.location_id === "shop").slice(from, to + 1),
            error: null,
          }),
          limit: async () => ({
            data: levels.filter(
              (level) => !shopOnly && (!variantIds || variantIds.includes(level.variant_id)),
            ),
            error: null,
          }),
        };
        return query;
      }

      if (table === "product_variants") {
        let variantIds: string[] | null = null;
        const query = {
          select: () => query,
          eq: () => query,
          overlaps: () => query,
          or: () => query,
          order: () => query,
          in: (field: string, values: string[]) => {
            if (field === "id") variantIds = values;
            return query;
          },
          range: async (from: number, to: number) => {
            const ids = variantIds;
            const filtered = ids
              ? candidates.filter((variant) => ids.includes(variant.id))
              : candidates;
            return {
              data: filtered.slice(from, to + 1),
              error: null,
              count: filtered.length,
            };
          },
        };
        return query;
      }

      if (table === "stock_holds") {
        const q: any = { select: () => q, in: () => q, gt: () => q, limit: async () => ({ data: [], error: null }) };
        return q;
      }
      throw new Error(`Unexpected table: ${table}`);
    },
  } as unknown as SupabaseClient<Database>;
}

describe("till catalogue Shop-stock pagination", () => {
  it("puts a stocked product from after the first 60 SKUs on page one", async () => {
    const result = await loadTillItems(catalogDb(), "shop", { page: 0 });
    expect(result.items.map((item) => item.id)).toEqual(["v61"]);
    expect(result.items[0]?.shop).toBe(5);
  });

  it("counts only stocked products so no empty second page is offered", async () => {
    const result = await loadTillItems(catalogDb(), "shop", { page: 1 });
    expect(result.total).toBe(1);
    expect(result.items).toEqual([]);
  });
});
