import { describe, expect, it } from "vitest";
import { roundToIncrement } from "./rounding";

describe("roundToIncrement", () => {
  it("rounds LKR to the closest 50", () => {
    expect(roundToIncrement(6524, 50)).toBe(6500);
    expect(roundToIncrement(6526, 50)).toBe(6550);
  });
  it("rounds EUR to the closest full euro", () => {
    expect(roundToIncrement(19.49, 1)).toBe(19);
    expect(roundToIncrement(19.5, 1)).toBe(20);
  });
});
