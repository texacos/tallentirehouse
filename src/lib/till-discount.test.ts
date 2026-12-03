import { describe, expect, it } from "vitest";
import { calculateTillBasket } from "./till-discount";
import { basketSchema, type PriceRules, type TillItem } from "./till.types";

const rules: PriceRules = {
  lkr: 300,
  eur: 0.9,
  lkrDate: "2026-12-03",
  eurDate: "2026-12-03",
  rounding: [{ currency: "LKR", increment: 1, mode: "nearest" }],
};
const item: TillItem = {
  id: "11111111-1111-4111-8111-111111111111",
  productId: "product",
  name: "Test product",
  sku: "TEST-1",
  barcode: null,
  size: null,
  colour: null,
  image: null,
  categories: [],
  unit: "piece",
  usd: 100 / 3,
  shop: 10,
  studio: 0,
};
const line = { variantId: item.id, quantity: 1 };

describe("till item discounts", () => {
  it.each([
    [5, 500, 9500],
    [10, 1000, 9000],
    [20, 2000, 8000],
  ])("applies a %i%% quick discount to the item total", (percent, discount, total) => {
    const result = calculateTillBasket(
      [{ ...line, discount: { type: "percent", value: percent } }],
      [item],
      "LKR",
      rules,
    );
    expect(result?.itemDiscountTotal).toBe(discount);
    expect(result?.total).toBe(total);
  });

  it("subtracts a custom amount in the currency entered", () => {
    const result = calculateTillBasket(
      [{ ...line, discount: { type: "amount", value: 500, currency: "LKR" } }],
      [item],
      "LKR",
      rules,
    );
    expect(result?.total).toBe(9500);
  });

  it("converts a custom amount when another currency was entered", () => {
    const result = calculateTillBasket(
      [{ ...line, discount: { type: "amount", value: 1, currency: "USD" } }],
      [item],
      "LKR",
      rules,
    );
    expect(result?.total).toBe(9700);
  });
});

describe("till whole-bill discounts", () => {
  it("applies a percentage after item discounts", () => {
    const result = calculateTillBasket(
      [{ ...line, discount: { type: "percent", value: 10 } }],
      [item],
      "LKR",
      rules,
      { type: "percent", value: 10 },
    );
    expect(result?.subtotal).toBe(9000);
    expect(result?.basketDiscountTotal).toBe(900);
    expect(result?.total).toBe(8100);
  });

  it("subtracts a custom whole-bill amount", () => {
    const result = calculateTillBasket([line], [item], "LKR", rules, {
      type: "amount",
      value: 500,
      currency: "LKR",
    });
    expect(result?.discountTotal).toBe(500);
    expect(result?.total).toBe(9500);
  });

  it("never makes an item or bill negative", () => {
    const result = calculateTillBasket(
      [{ ...line, discount: { type: "amount", value: 20000, currency: "LKR" } }],
      [item],
      "LKR",
      rules,
      { type: "amount", value: 20000, currency: "LKR" },
    );
    expect(result?.total).toBe(0);
    expect(result?.discountTotal).toBe(10000);
  });
});

describe("discount validation", () => {
  it("rejects percentages above 100 and negative custom amounts", () => {
    expect(
      basketSchema.safeParse([{ ...line, discount: { type: "percent", value: 101 } }]).success,
    ).toBe(false);
    expect(
      basketSchema.safeParse([
        { ...line, discount: { type: "amount", value: -1, currency: "LKR" } },
      ]).success,
    ).toBe(false);
  });

  it("keeps existing saved baskets without discounts valid", () => {
    expect(basketSchema.parse([line])).toEqual([line]);
  });
});
