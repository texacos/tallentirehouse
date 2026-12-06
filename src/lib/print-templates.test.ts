import { describe, expect, it } from "vitest";
import { defaultLabelQuantity, labelLkr, normalizeReceipt, shortDate } from "./print-templates";

describe("label price", () => {
  it("converts USD with the saved rate and rounds to the LKR increment", () => {
    expect(labelLkr(44.5, { lkr: 300, lkrDate: "2026-12-06", increment: 50, mode: "nearest" })).toBe(13350);
  });
  it("prints no LKR price without a saved rate", () => {
    expect(labelLkr(10, { lkr: null, lkrDate: null, increment: 50, mode: "nearest" })).toBeNull();
  });
  it("shows the rate date as numbers only", () => {
    expect(shortDate("2026-12-06")).toBe("6/12/26");
  });
});

describe("label quantity", () => {
  it("defaults to one label per Shop unit", () => expect(defaultLabelQuantity(3, "piece")).toBe(3));
  it("prints at least one label when nothing is in the Shop", () => expect(defaultLabelQuantity(0, "piece")).toBe(1));
  it("prints one label for fabric by the metre", () => expect(defaultLabelQuantity(23, "metre")).toBe(1));
});

describe("receipt design", () => {
  it("keeps the saved order and adds blocks missing from older designs", () => {
    const s = normalizeReceipt({ blocks: [{ id: "total", show: true }, { id: "logo", show: false }] });
    expect(s.blocks[0]).toEqual({ id: "total", show: true });
    expect(s.blocks[1]).toEqual({ id: "logo", show: false });
    expect(s.blocks.length).toBe(13);
  });
});
