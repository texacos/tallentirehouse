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
