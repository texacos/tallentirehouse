import { describe, expect, it } from "vitest";
import {
  daysSince,
  refundMethodFor,
  refundQuote,
  refundedQuantities,
  withinReturnWindow,
  type SaleForRefund,
} from "./till-refund";

const DAY = 24 * 60 * 60 * 1000;

const sale: SaleForRefund = {
  id: "sale-1",
  receiptNo: "S-001001",
  createdAt: new Date("2026-12-01T09:00:00Z").toISOString(),
  total: 2700,
  currency: "LKR",
  paymentMethod: "card",
  staffName: "Duminda",
  customerName: "",
  customerId: null,
  vatApplied: true,
  lines: [
    { variantId: "a", sku: "CC-1", name: "Cotton Canvas", detail: "", unit: "metre", quantity: 2, lineTotal: 2000 },
    { variantId: "b", sku: "TP-1", name: "Travel Purse", detail: "Small", unit: "piece", quantity: 1, lineTotal: 1000 },
  ],
};

describe("return window", () => {
  const now = new Date("2026-12-04T09:00:00Z").getTime();
  it("accepts a sale from 14 days ago and refuses anything older", () => {
    expect(withinReturnWindow(new Date(now - 13 * DAY).toISOString(), now)).toBe(true);
    expect(withinReturnWindow(new Date(now - 14 * DAY + 60 * 1000).toISOString(), now)).toBe(true);
    expect(withinReturnWindow(new Date(now - 15 * DAY).toISOString(), now)).toBe(false);
  });
  it("counts whole days for the message", () => {
    expect(daysSince(new Date(now - 15 * DAY).toISOString(), now)).toBe(15);
  });
});

describe("refund quote", () => {
  it("prices a partial return at the unit price and shares the bill discount out", () => {
    const q = refundQuote(sale, [{ variantId: "a", quantity: 1 }]);
    if ("error" in q) throw new Error(q.error);
    // 2000 for 2 m is 1000 a metre; the 300 bill discount is shared across the lines.
    expect(q.total).toBe(900);
    expect(q.lines[0]).toMatchObject({ variantId: "a", quantity: 1, refund: 900 });
  });
  it("refunds the whole sale total when every line comes back", () => {
    const q = refundQuote(sale, [
      { variantId: "a", quantity: 2 },
      { variantId: "b", quantity: 1 },
    ]);
    if ("error" in q) throw new Error(q.error);
    expect(q.total).toBe(2700);
  });
  it("refuses more than was sold, and more than is left after an earlier refund", () => {
    expect(refundQuote(sale, [{ variantId: "a", quantity: 3 }])).toMatchObject({
      error: expect.stringContaining("Only 2"),
    });
    expect(
      refundQuote(sale, [{ variantId: "a", quantity: 2 }], { a: 1 }),
    ).toMatchObject({ error: expect.stringContaining("Only 1") });
  });
  it("never refunds more than the sale total", () => {
    const q = refundQuote(sale, [{ variantId: "a", quantity: 2 }], {}, 2600);
    if ("error" in q) throw new Error(q.error);
    expect(q.total).toBe(100);
  });
  it("limits fabric returns to one decimal place", () => {
    expect(refundQuote(sale, [{ variantId: "a", quantity: 1.25 }])).toMatchObject({
      error: "Fabric quantities must use at most one decimal place.",
    });
    const q = refundQuote(sale, [{ variantId: "a", quantity: 1.2 }]);
    if ("error" in q) throw new Error(q.error);
    expect(q.lines[0]?.quantity).toBe(1.2);
  });
  it("needs an item", () => {
    expect(refundQuote(sale, [])).toMatchObject({ error: expect.any(String) });
    expect(refundQuote(sale, [{ variantId: "zz", quantity: 1 }])).toMatchObject({
      error: expect.stringContaining("not on this receipt"),
    });
  });
});

describe("refunded quantities", () => {
  it("adds up what earlier refunds already took back", () => {
    expect(
      refundedQuantities([
        { lines: [{ variantId: "a", quantity: 1 }, { variantId: "b", quantity: 1 }] },
        { lines: [{ variantId: "a", quantity: 0.5 }] },
      ]),
    ).toEqual({ a: 1.5, b: 1 });
  });
});

describe("where the money goes back to", () => {
  it("pays a card sale back by card, and store credit by store credit", () => {
    expect(refundMethodFor(sale, "original")).toBe("card");
    expect(refundMethodFor(sale, "store_credit")).toBe("store_credit");
    expect(refundMethodFor(null, "original")).toBe("cash");
  });
});
