import { describe, expect, it } from "vitest";
import { priceBasket } from "./checkout.server";

function productWithStatus(status: string, publishedAt: string) {
  return {
    id: "product-1",
    slug: "scheduled-piece",
    name: "Scheduled piece",
    sku: "SCHEDULED-1",
    price: 25,
    weight_kg: 0.5,
    stock: 4,
    variants: [],
    status,
    published_at: publishedAt,
    sell_online: true,
  };
}

function checkoutDb(product: ReturnType<typeof productWithStatus>) {
  let status: string | null = null;
  let visibilityClause: string | null = null;
  let sellOnline: boolean | null = null;
  const query = {
    select: () => query,
    eq: (field: string, value: string | boolean) => {
      if (field === "status") status = String(value);
      if (field === "sell_online") sellOnline = Boolean(value);
      return query;
    },
    or: (clause: string) => {
      visibilityClause = clause;
      return query;
    },
    in: async () => {
      const cutoff = visibilityClause?.match(/published_at\.lte\.([^)]+)/)?.[1];
      const visible = visibilityClause
        ? product.status === "published" ||
          (product.status === "scheduled" && cutoff !== undefined && product.published_at <= cutoff)
        : status === null || product.status === status;
      const included = visible && (sellOnline === null || product.sell_online === sellOnline);
      return { data: included ? [product] : [], error: null };
    },
  };
  return {
    from: (table: string) => {
      if (table === "product_variants") { const variants = { select: () => variants, in: async () => ({ data: [{ id: "default-variant", product_id: product.id, sku: product.sku, is_active: true, is_default: true }], error: null }) }; return variants; }
      if (table !== "products") throw new Error(`Unexpected table: ${table}`);
      return query;
    },
    rpc: async (name: string) => {
      if (name !== "catalog_availability") throw new Error(`Unexpected RPC: ${name}`);
      return { data: [{ sku: product.sku, available: product.stock }], error: null };
    },
  } as never;
}

describe("checkout website visibility", () => {
  it("accepts a scheduled product after its go-live time", async () => {
    const result = await priceBasket(
      checkoutDb(productWithStatus("scheduled", "2000-01-01T00:00:00.000Z")),
      [{ slug: "scheduled-piece", qty: 1 }],
    );
    expect(result.lines[0]).toMatchObject({ product_slug: "scheduled-piece", qty: 1 });
  });

  it("rejects a scheduled product before its go-live time", async () => {
    await expect(
      priceBasket(checkoutDb(productWithStatus("scheduled", "2999-01-01T00:00:00.000Z")), [
        { slug: "scheduled-piece", qty: 1 },
      ]),
    ).rejects.toThrow("A product in your basket is no longer available.");
  });
});
