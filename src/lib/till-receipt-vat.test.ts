import { describe, expect, it } from "vitest";
import { offersCashVatInvoice, receiptShowsVat } from "./till-sale";

describe("VAT on receipts", () => {
  it("shows VAT for a bill paid fully by card or bank transfer", () => {
    expect(receiptShowsVat(["card"], true)).toBe(true);
    expect(receiptShowsVat(["bank_transfer", "bank_transfer"], true)).toBe(true);
  });
  it("never shows VAT for combined payments", () => {
    expect(receiptShowsVat(["voucher", "cash", "bank_transfer"], true)).toBe(false);
    expect(receiptShowsVat(["card", "bank_transfer"], true)).toBe(false);
  });
  it("shows VAT on a cash-only bill only when a VAT invoice was requested", () => {
    expect(receiptShowsVat(["cash"], true)).toBe(true);
    expect(receiptShowsVat(["cash"], false)).toBe(false);
  });
  it("offers the cash VAT invoice only when everything is paid in cash", () => {
    expect(offersCashVatInvoice(["cash", "cash"])).toBe(true);
    expect(offersCashVatInvoice(["cash", "card"])).toBe(false);
    expect(offersCashVatInvoice([])).toBe(false);
  });
});
