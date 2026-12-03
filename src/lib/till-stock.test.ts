import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { validateBasket } from "./till.server";

function stockDb(shop: number, studio: number): SupabaseClient<Database> {
  const chain = (result: unknown) => {
    const query = {
      select: () => query, eq: () => query, order: () => query, in: () => query, gt: () => query,
      range: async () => result, limit: async () => result,
    };
    return query;
  };
  return { from: (table: string) => table === "stock_holds" ? chain({ data: [], error: null }) : table === "product_variants"
    ? chain({ data: [{ id: "fabric", product_id: "product", sku: "FABRIC", unit: "metre", is_default: true, price_usd: 40, products: { name: "Fabric", categories: ["cotton-canvas"], images: [], price: 40 } }], error: null, count: 1 })
    : chain({ data: [{ variant_id: "fabric", location_id: "shop", on_hand: shop, reserved: 0, damaged: 0 }, { variant_id: "fabric", location_id: "studio", on_hand: studio, reserved: 0, damaged: 0 }], error: null })
  } as unknown as SupabaseClient<Database>;
}

describe("server till basket stock validation", () => {
  it("rejects 24 m when only 23 m of 253 m is at Shop", async () => {
    await expect(validateBasket(stockDb(23, 230), "shop", [{ variantId: "fabric", quantity: 24 }])).rejects.toThrow("quantity exceeds available till stock");
  });
  it("accepts 23 m at Shop", async () => {
    const items = await validateBasket(stockDb(23, 230), "shop", [{ variantId: "fabric", quantity: 23 }]);
    expect(items[0]?.shop).toBe(23);
  });
  it("rejects Studio-only fabric, then accepts it after transfer to Shop", async () => {
    await expect(validateBasket(stockDb(0, 253), "shop", [{ variantId: "fabric", quantity: 23 }])).rejects.toThrow("quantity exceeds available till stock");
    await expect(validateBasket(stockDb(23, 230), "shop", [{ variantId: "fabric", quantity: 23 }])).resolves.toHaveLength(1);
  });
});