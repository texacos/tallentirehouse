import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { loadTillItems } from "./till.server";

const stockedItem = {
  id: "v61",
  productId: "p61",
  name: "Product 61",
  sku: "SKU-061",
  barcode: "SKU-061",
  size: null,
  colour: null,
  image: null,
  categories: ["home"],
  unit: "piece",
  usd: 10,
  shop: 5,
  studio: 20,
};

function catalogDb(
  result: { items: unknown[]; total: number },
  capture: { name?: string; args?: Record<string, unknown>; tableReads: number },
): SupabaseClient<Database> {
  return {
    from: () => {
      capture.tableReads += 1;
      throw new Error("Catalogue browsing must not download stock or variant tables");
    },
    rpc: async (name: string, args: Record<string, unknown>) => {
      capture.name = name;
      capture.args = args;
      return { data: result, error: null };
    },
  } as unknown as SupabaseClient<Database>;
}

describe("till catalogue database pagination", () => {
  it("loads one database page without downloading the full stock list", async () => {
    const capture = { tableReads: 0 } as { name?: string; args?: Record<string, unknown>; tableReads: number };
    const result = await loadTillItems(catalogDb({ items: [stockedItem], total: 1 }, capture), "shop", { page: 0 });

    expect(capture.name).toBe("till_catalog");
    expect(capture.tableReads).toBe(0);
    expect(capture.args).toMatchObject({ p_shop: "shop", p_page: 0, p_include_unstocked: false });
    expect(result.items.map((item) => item.id)).toEqual(["v61"]);
    expect(result.items[0]?.shop).toBe(5);
    expect(result.total).toBe(1);
  });

  it("passes the requested page so an empty later page keeps the real total", async () => {
    const capture = { tableReads: 0 } as { name?: string; args?: Record<string, unknown>; tableReads: number };
    const result = await loadTillItems(catalogDb({ items: [], total: 1 }, capture), "shop", { page: 1 });

    expect(capture.args).toMatchObject({ p_page: 1 });
    expect(result.total).toBe(1);
    expect(result.items).toEqual([]);
  });

  it("passes cleaned search text, categories and the unstocked-return option to the database", async () => {
    const capture = { tableReads: 0 } as { name?: string; args?: Record<string, unknown>; tableReads: number };
    await loadTillItems(catalogDb({ items: [], total: 0 }, capture), "shop", {
      search: "  Stem%_  ",
      categories: ["home", "fabrics"],
      includeUnstocked: true,
    });

    expect(capture.args).toMatchObject({
      p_search: "Stem",
      p_categories: ["home", "fabrics"],
      p_include_unstocked: true,
    });
  });
});
