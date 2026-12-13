import { describe, expect, it } from "vitest";
import { formatStockQuantity, roundMetres, validStockPrecision } from "./stock-quantity";

describe("stock quantities", () => {
  it("rounds split metre totals to one decimal place", () => {
    expect(roundMetres(210.4 + 16.3)).toBe(226.7);
    expect(formatStockQuantity(210.4 + 16.3, "metre")).toBe("226.7");
  });

  it("formats large metre totals with a thousands separator", () => {
    expect(formatStockQuantity(1234.5, "metre")).toBe("1,234.5");
  });

  it("accepts one-decimal metres and rejects further precision", () => {
    expect(validStockPrecision(1.5, "metre")).toBe(true);
    expect(validStockPrecision(1.55, "metre")).toBe(false);
    expect(validStockPrecision(1.5, "piece")).toBe(false);
  });
});
