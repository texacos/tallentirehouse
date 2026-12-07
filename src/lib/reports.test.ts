import { describe, expect, it } from "vitest";
import { buildReport, previousMonth, rangeBounds, vatByPayment, type ReportInput } from "./reports";

const base = (over: Partial<ReportInput> = {}): ReportInput => ({
  sales: [], refunds: [], voucherSales: [], orders: [], days: [], products: {}, variantProduct: {}, skuProduct: {},
  rates: { USD: 1, LKR: 300 }, vouchers: { issuedLkr: 0, outstandingLkr: 0 }, credit: { issuedLkr: 0, spentLkr: 0, outstandingLkr: 0 }, ...over,
});
const sale = (o: Partial<ReportInput["sales"][number]>) => ({
  id: "s", receipt_no: "S-1", created_at: "2026-12-01T06:00:00Z", staff_name: "Duminda", currency: "LKR", total: 11800,
  discount_total: 0, card_fee: 0, vat_amount: 0, payment_method: "cash", payments: [], lines: [], till_day_id: null, ...o,
});

describe("VAT by payment type", () => {
  it("card VAT is on the 96.75% left after the bank fee", () => {
    expect(vatByPayment(11800, 1741.5, [{ method: "card", currency: "LKR", amount: 11800, value: 11800 }], "card").card).toBe(1741.5);
  });
  it("bank transfer VAT is on the full amount", () => {
    expect(vatByPayment(11800, 1800, [], "bank_transfer").bank_transfer).toBe(1800);
  });
  it("cash VAT is kept separate when a VAT invoice was requested", () => {
    const v = vatByPayment(11800, 1800, [], "cash");
    expect(v).toEqual({ cash: 1800, card: 0, bank_transfer: 0 });
  });
  it("a cash sale without a VAT invoice has no VAT", () => {
    expect(vatByPayment(11800, 0, [], "cash")).toEqual({ cash: 0, card: 0, bank_transfer: 0 });
  });
});

describe("profit and loss", () => {
  it("subtracts VAT, card fees and cost price × quantity", () => {
    const r = buildReport(base({
      sales: [sale({ total: 11800, vat_amount: 1741.5, card_fee: 383.5, payment_method: "card", lines: [{ variantId: "v", quantity: 2, lineTotal: 11800, unit: "piece" }] })],
      variantProduct: { v: "p" }, products: { p: { name: "Purse", costUsd: 5, category: "Bags" } },
    }));
    expect(r.profitAndLoss.cogs).toBe(3000);
    expect(r.profitAndLoss.grossProfit).toBe(11800 - 1741.5 - 383.5 - 3000);
    expect(r.profitAndLoss.missingCost).toEqual([]);
  });
  it("lists products without a cost price", () => {
    const r = buildReport(base({ sales: [sale({ lines: [{ variantId: "v", quantity: 1, lineTotal: 11800 }] })], variantProduct: { v: "p" }, products: { p: { name: "Scarf", costUsd: null, category: "Clothing" } } }));
    expect(r.profitAndLoss.missingCost).toEqual(["Scarf"]);
  });
  it("gift vouchers sold are not sales", () => {
    const r = buildReport(base({ voucherSales: [{ id: "g", created_at: "2026-12-01T06:00:00Z", amount_lkr: 15000, currency: "LKR", payment_method: "cash", payments: [], card_fee: 0, vat_amount: 0 }] }));
    expect(r.summary.net).toBe(0);
    expect(r.vouchers.sold.lkr).toBe(15000);
  });
  it("refunds reduce net sales and returned stock gives its cost back", () => {
    const r = buildReport(base({
      sales: [sale({ lines: [{ variantId: "v", quantity: 2, lineTotal: 11800 }] })],
      refunds: [{ id: "r", created_at: "2026-12-02T06:00:00Z", method: "cash", currency: "LKR", total: 5900, card_fee: 0, vat_amount: 0, restock: "sellable", lines: [{ variantId: "v", quantity: 1, refund: 5900 }] }],
      variantProduct: { v: "p" }, products: { p: { name: "Purse", costUsd: 5, category: "Bags" } },
    }));
    expect(r.summary.netAfterRefunds).toBe(5900);
    expect(r.profitAndLoss.cogs).toBe(1500);
  });
});

describe("dates", () => {
  it("uses Sri Lanka days", () => {
    expect(rangeBounds("2026-12-01", "2026-12-01")).toEqual({ start: "2026-11-30T18:30:00.000Z", end: "2026-12-01T18:30:00.000Z" });
  });
  it("previous month", () => {
    expect(previousMonth(new Date("2026-12-01T00:30:00Z"))).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });
});

describe("website sales (UAE company)", () => {
  const order = { id: "o", order_number: "W-1", paid_at: "2026-12-01T06:00:00Z", created_at: "2026-12-01T06:00:00Z", currency: "USD", total: 100, shipping_amount: 10, items: [{ product_id: "p", qty: 1, line_total: 90 }] };
  const products = { p: { name: "Bag", costUsd: 30, category: "Bags" } };
  it("are kept out of Shop sales, VAT and profit", () => {
    const r = buildReport(base({ orders: [order], products }));
    expect(r.summary.net).toBe(0);
    expect(r.profitAndLoss.cogs).toBe(0);
    expect(r.website.salesUsd).toBe(100);
    expect(r.website.vatUsd).toBe(0);
    expect(r.website.grossProfitUsd).toBe(70);
  });
  it("flag the UAE VAT threshold only above USD 102,000", () => {
    expect(buildReport(base({ websiteRolling12Usd: 102000 })).website.uaeVat.crossed).toBe(false);
    expect(buildReport(base({ websiteRolling12Usd: 102000.01 })).website.uaeVat.crossed).toBe(true);
  });
});

describe("UAE financial year", () => {
  it("starts on 1 January UAE time", async () => {
    const { uaeYearStart } = await import("./reports.server");
    expect(uaeYearStart(new Date("2026-12-07T12:00:00Z"))).toBe("2025-12-31T20:00:00.000Z");
    expect(uaeYearStart(new Date("2026-12-31T21:00:00Z"))).toBe("2026-12-31T20:00:00.000Z");
  });
});
