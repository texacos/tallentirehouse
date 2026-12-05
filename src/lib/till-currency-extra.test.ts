import { describe, expect, it } from "vitest";
import { convertTillMoney } from "./till-discount";
import { settlePayments } from "./till-sale";
import { expectedCash, summarizeDay } from "./till-day";
import type { PriceRules } from "./till.types";

const rules: PriceRules = {
  lkr: 300, eur: 0.9, lkrDate: null, eurDate: null,
  rates: { LKR: { rate: 300, date: null }, EUR: { rate: 0.9, date: null }, AUD: { rate: 1.5, date: "2026-12-05" } },
  cashCurrencies: ["LKR", "USD", "EUR", "AUD"],
  rounding: [{ currency: "LKR", increment: 50, mode: "nearest" }, { currency: "AUD", increment: 1, mode: "nearest" }],
};

describe("extra till cash currencies", () => {
  it("converts an added currency through its USD rate", () => {
    expect(convertTillMoney(15, "AUD", "LKR", rules)).toBe(3000);
  });
  it("keeps a currency with no saved rate unavailable", () => {
    expect(convertTillMoney(10, "GBP", "LKR", rules)).toBeNull();
    expect(settlePayments(3000, "LKR", [{ method: "cash", currency: "GBP", amount: 10 }], rules)).toEqual({ error: "No exchange rate saved for GBP." });
  });
  it("gives change in LKR when paid with AUD cash", () => {
    const s = settlePayments(2800, "LKR", [{ method: "cash", currency: "AUD", amount: 15 }], rules);
    expect("error" in s ? s : s.change).toBe(200);
  });
  it("expects AUD cash in the drawer at closing", () => {
    const sum = summarizeDay([{ payments: [{ method: "cash", currency: "AUD", amount: 15 }], payment_method: "cash", currency: "LKR", total: 2800, change_due: 200 }], [], []);
    expect(expectedCash({ LKR: 1000 }, sum)).toEqual({ LKR: 800, USD: 0, EUR: 0, AUD: 15 });
  });
});
