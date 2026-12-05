import { describe, expect, it } from "vitest";
import { cashBanked, cashDifferences, expectedCardLkr, expectedCash, needsManagerApproval, summarizeDay } from "./till-day";
import type { PriceRules } from "./till.types";

const rules: PriceRules = { lkr: 300, eur: 0.9, lkrDate: null, eurDate: null, rounding: [] };

describe("daily closing", () => {
  const summary = summarizeDay(
    [
      { payments: [{ method: "cash", currency: "USD", amount: 50 }], payment_method: "cash", currency: "LKR", total: 14700, change_due: 300 },
      { payments: [{ method: "card", currency: "LKR", amount: 9300 }, { method: "cash", currency: "LKR", amount: 1000 }], payment_method: "split", currency: "LKR", total: 10300, change_due: 0 },
      { payments: [], payment_method: "bank_transfer", currency: "LKR", total: 5000, change_due: null },
    ],
    [{ payments: [{ method: "cash", currency: "EUR", amount: 42 }], payment_method: "cash", amount_lkr: 15000, change_due: 150 }],
    [{ method: "cash", currency: "LKR", total: 2000 }, { method: "card", currency: "LKR", total: 300 }],
  );

  it("expects float plus cash taken, minus cash refunds and LKR change", () => {
    expect(expectedCash({ LKR: 5000, USD: 20 }, summary)).toEqual({ LKR: 5000 + 1000 - 2000 - 450, USD: 70, EUR: 42 });
  });
  it("expects card payments minus card refunds", () => {
    expect(expectedCardLkr(summary)).toBe(9000);
  });
  it("counts old single-method sales by their full total", () => {
    expect(summary.takings.bank_transfer?.LKR).toBe(5000);
  });
  it("needs a manager when a difference is worth more than LKR 1,000", () => {
    expect(needsManagerApproval({ LKR: -1000 }, 0, rules)).toBe(false);
    expect(needsManagerApproval({ LKR: -1001 }, 0, rules)).toBe(true);
    expect(needsManagerApproval({ USD: 4 }, 0, rules)).toBe(true); // 1,200 LKR
    expect(needsManagerApproval({}, 1500, rules)).toBe(true);
  });
  it("works out cash banked and differences per currency", () => {
    expect(cashDifferences({ LKR: 100 }, { LKR: 90 }).LKR).toBe(-10);
    expect(cashBanked({ LKR: 20000, USD: 70 }, { LKR: 5000 })).toEqual({ LKR: 15000, USD: 70, EUR: 0 });
  });
});
