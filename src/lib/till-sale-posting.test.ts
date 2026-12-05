import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { postSale } from "./till.server";
import { saleInput } from "./till-sale";

const variantId = "11111111-1111-4111-8111-111111111111";

function fakeSaleDb(capture: { sale?: Record<string, unknown> }) {
  const query = (result: unknown) => {
    const q = {
      select: () => q,
      eq: () => q,
      in: () => q,
      gt: () => q,
      order: () => q,
      range: async () => result,
      limit: async () => result,
      maybeSingle: async () => result,
    };
    return q;
  };
  const variant = {
    id: variantId,
    product_id: "product",
    sku: "TEST-1",
    barcode: null,
    size: null,
    colour: null,
    image: null,
    unit: "piece",
    price_usd: 100 / 3,
    is_default: true,
    products: {
      name: "Test product",
      categories: [],
      images: [],
      status: "published",
      price: 100 / 3,
      sale_price: null,
      barcode: null,
    },
  };
  const db = {
    from: (table: string) => {
      if (table === "product_variants") return query({ data: [variant], error: null, count: 1 });
      if (table === "inventory_levels")
        return query({
          data: [{ variant_id: variantId, location_id: "shop", on_hand: 5, reserved: 0, damaged: 0 }],
          error: null,
        });
      if (table === "stock_holds") return query({ data: [], error: null });
      if (table === "currency_rates")
        return query({ data: [{ quote: "LKR", rate: 300, rate_date: "2026-12-03" }], error: null });
      if (table === "currency_rounding")
        return query({ data: [{ currency: "LKR", increment: 1, mode: "nearest" }], error: null });
      if (table === "till_currencies") return query({ data: [{ code: "LKR" }, { code: "USD" }, { code: "EUR" }], error: null });
      if (table === "till_sales") return query({ data: { created_at: "2026-12-03T14:00:00Z" }, error: null });
      throw new Error(`Unexpected table ${table}`);
    },
    rpc: async (name: string, args: { p_sale: Record<string, unknown> }) => {
      expect(name).toBe("post_till_sale");
      capture.sale = args.p_sale;
      return { data: "S-009999", error: null };
    },
  } as unknown as SupabaseClient<Database>;
  return db;
}

describe("till sale discount posting", () => {
  it("posts server-calculated item and bill discounts and returns them on the receipt", async () => {
    const capture: { sale?: Record<string, unknown> } = {};
    const db = fakeSaleDb(capture);
    const till = {
      db,
      register: { id: "register", location_id: "shop" },
      session: { staff_user_id: "staff" },
      staffName: "Test staff",
    } as unknown as Parameters<typeof postSale>[0];
    const input = saleInput.parse({
      token: "a".repeat(64),
      saleId: "22222222-2222-4222-8222-222222222222",
      lines: [
        { variantId, quantity: 1, discount: { type: "percent", value: 10 } },
      ],
      currency: "LKR",
      payments: [{ method: "bank_transfer", currency: "LKR", amount: 8550, confirmed: true }],
      billDiscount: { type: "percent", value: 5 },
    });

    const receipt = await postSale(till, input);

    expect(capture.sale?.total).toBe(8550);
    expect(capture.sale?.discount_total).toBe(1450);
    expect(capture.sale?.bill_discount).toEqual({ type: "percent", value: 5 });
    expect(capture.sale?.vat_amount).toBe(1304.24);
    expect(capture.sale?.lines).toMatchObject([
      { grossTotal: 10000, discountTotal: 1000, lineTotal: 9000 },
    ]);
    expect(receipt.itemDiscountTotal).toBe(1000);
    expect(receipt.basketDiscountTotal).toBe(450);
    expect(receipt.total).toBe(8550);
    expect(receipt.vatAmount).toBe(1304.24);
  });
});
