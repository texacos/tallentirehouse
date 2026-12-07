import { describe, it, expect } from "vitest";
import { saleVat } from "./till-sale";
describe("till sale VAT", () => {
  it("card: VAT only on 96.75% after the 3.25% bank fee", () => {
    const v = saleVat(10000, "card");
    expect(v.cardFee).toBe(325);
    expect(v.vatBase).toBe(9675);
    expect(v.vatAmount).toBe(1475.85);
  });
  it("bank transfer: VAT on full amount, no fee", () => {
    expect(saleVat(11800, "bank_transfer")).toEqual({ cardFee: 0, vatApplied: true, vatBase: 11800, vatAmount: 1800 });
  });
  it("cash: no VAT unless requested", () => {
    expect(saleVat(11800, "cash").vatAmount).toBe(0);
    expect(saleVat(11800, "cash", true).vatAmount).toBe(1800);
  });
  it("calculates VAT on the discounted amount actually paid", () => {
    expect(saleVat(8100, "bank_transfer")).toEqual({
      cardFee: 0,
      vatApplied: true,
      vatBase: 8100,
      vatAmount: 1235.59,
    });
  });
});

import { outstandingPaymentAmount, settlePayments } from "./till-sale";
const rules = { lkr: 300, eur: 0.9, lkrDate: null, eurDate: null, rounding: [{ currency: "LKR", increment: 50, mode: "nearest" as const }] };
describe("outstanding payment entry", () => {
  it("fills the full bill for the first payment", () => {
    expect(outstandingPaymentAmount(13300, "LKR", "LKR", rules)).toBe(13300);
  });
  it("fills the remaining balance after each partial payment", () => {
    const payments = [{ method: "cash" as const, currency: "LKR", amount: 3300 }];
    const first = settlePayments(13300, "LKR", payments, rules);
    if ("error" in first) throw new Error(first.error);
    expect(outstandingPaymentAmount(first.remaining, "LKR", "LKR", rules)).toBe(10000);
    const second = settlePayments(13300, "LKR", [...payments, { method: "bank_transfer", currency: "LKR", amount: 4000, confirmed: true }], rules);
    if ("error" in second) throw new Error(second.error);
    expect(outstandingPaymentAmount(second.remaining, "LKR", "LKR", rules)).toBe(6000);
  });
  it("uses the selected foreign cash currency", () => {
    expect(outstandingPaymentAmount(15000, "LKR", "USD", rules)).toBe(50);
    expect(outstandingPaymentAmount(15000, "LKR", "EUR", rules)).toBe(45);
  });
  it("cannot fill an amount without the required exchange rate", () => {
    expect(outstandingPaymentAmount(15000, "LKR", "EUR", { ...rules, eur: null })).toBeNull();
    expect(outstandingPaymentAmount(15000, "LKR", "USD", null)).toBeNull();
  });
});
describe("split payments", () => {
  it("foreign cash overpayment gives change in LKR, rounded down to LKR 50", () => {
    // bill USD 21.50, customer pays USD 30 → USD 8.50 = LKR 2,550
    const r = settlePayments(21.5, "USD", [{ method: "cash", currency: "USD", amount: 30 }], rules);
    expect("error" in r ? r.error : r.change).toBe(2550);
    const e = settlePayments(10, "EUR", [{ method: "cash", currency: "EUR", amount: 11 }], rules);
    // EUR 1 = USD 1.111 = LKR 333.33 → LKR 300
    expect("error" in e ? e.error : e.change).toBe(300);
  });
  it("card + cash: card fee and VAT only on the card part; cash VAT only if requested", () => {
    const r = settlePayments(
      10000,
      "LKR",
      [
        { method: "card", currency: "LKR", amount: 6000, confirmed: true },
        { method: "cash", currency: "USD", amount: 20 },
      ],
      rules,
    );
    if ("error" in r) throw new Error(r.error);
    expect(r.paid).toBe(12000);
    expect(r.change).toBe(2000);
    expect(r.cardFee).toBe(195);
    expect(r.vatBase).toBe(5805);
    const withVat = settlePayments(10000, "LKR", [
      { method: "card", currency: "LKR", amount: 6000, confirmed: true },
      { method: "cash", currency: "LKR", amount: 4000 },
    ], rules, true);
    expect("error" in withVat ? 0 : withVat.vatBase).toBe(9805);
  });
  it("card or bank cannot overpay, and a short payment leaves an amount remaining", () => {
    expect("error" in settlePayments(1000, "LKR", [{ method: "card", currency: "LKR", amount: 1200, confirmed: true }], rules)).toBe(true);
    const r = settlePayments(1000, "LKR", [{ method: "cash", currency: "LKR", amount: 400 }], rules);
    expect("error" in r ? -1 : r.remaining).toBe(600);
  });
});
