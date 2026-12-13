import { describe, expect, it } from "vitest";
import { validTransferQuantity } from "./inventory-transfer";

describe("split stock transfers", () => {
  it("allows transferring 23 m from 253 m, leaving 230 m", () => {
    expect(validTransferQuantity(23, "metre", 253)).toBe(true);
  });
  it("rejects insufficient, negative and zero transfers", () => {
    expect(validTransferQuantity(254, "metre", 253)).toBe(false);
    expect(validTransferQuantity(0, "metre", 253)).toBe(false);
    expect(validTransferQuantity(-23, "metre", 253)).toBe(false);
  });
  it("allows one-decimal fabric lengths but only whole pieces", () => {
    expect(validTransferQuantity(0.5, "metre", 23)).toBe(true);
    expect(validTransferQuantity(0.55, "metre", 23)).toBe(false);
    expect(validTransferQuantity(0.5, "piece", 23)).toBe(false);
  });
});