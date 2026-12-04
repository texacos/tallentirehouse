import { describe, expect, it } from "vitest";
import { settlePayments } from "./till-sale";
import type { PriceRules } from "./till.types";

const rules: PriceRules = {
  lkr: 300,
  eur: 0.9,
  lkrDate: null,
  eurDate: null,
  rounding: [{ currency: "LKR", increment: 50, mode: "nearest" }],
};

describe("paying with a gift voucher or store credit", () => {
  it("takes the voucher out of the amount still to pay", () => {
    const r = settlePayments(
      10000,
      "LKR",
      [
        { method: "voucher", currency: "LKR", amount: 4000, code: "GV-AAAA-BBBB-CCCC" },
        { method: "cash", currency: "LKR", amount: 6000 },
      ],
      rules,
    );
    if ("error" in r) throw new Error(r.error);
    expect(r.remaining).toBe(0);
    expect(r.paid).toBe(10000);
    expect(r.change).toBe(0);
  });
  it("charges no VAT on the voucher part, and still charges it on the card part", () => {
    const r = settlePayments(
      10000,
      "LKR",
      [
        { method: "voucher", currency: "LKR", amount: 4000, code: "GV-AAAA-BBBB-CCCC" },
        { method: "card", currency: "LKR", amount: 6000, confirmed: true },
      ],
      rules,
    );
    if ("error" in r) throw new Error(r.error);
    expect(r.cardFee).toBe(195);
    expect(r.vatBase).toBe(5805);
  });
  it("refuses to spend more voucher or credit than the bill", () => {
    expect(
      settlePayments(
        10000,
        "LKR",
        [{ method: "store_credit", currency: "LKR", amount: 11000 }],
        rules,
      ),
    ).toMatchObject({ error: expect.stringContaining("cannot add up to more") });
  });
  it("gives change in LKR when cash overpays on top of a voucher", () => {
    const r = settlePayments(
      10000,
      "LKR",
      [
        { method: "store_credit", currency: "LKR", amount: 4000 },
        { method: "cash", currency: "LKR", amount: 7000 },
      ],
      rules,
    );
    if ("error" in r) throw new Error(r.error);
    expect(r.change).toBe(1000);
  });
  it("values store credit against a foreign bill", () => {
    // bill USD 20, customer holds LKR 3000 = USD 10, then pays USD 10 cash
    const r = settlePayments(
      20,
      "USD",
      [
        { method: "store_credit", currency: "LKR", amount: 3000 },
        { method: "cash", currency: "USD", amount: 10 },
      ],
      rules,
    );
    if ("error" in r) throw new Error(r.error);
    expect(r.remaining).toBe(0);
    expect(r.change).toBe(0);
  });
});
