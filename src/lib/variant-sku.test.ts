import { describe, expect, it } from "vitest";
import { variantSkus } from "./variant-sku";

describe("variantSkus", () => {
  it("adds the size initial to the product SKU", () => {
    expect(
      variantSkus("PSA-SS-V-1", "Vetiver", [
        { size: "Small (18x11x2cm)", colour: "Vetiver" },
        { size: "Large (21x15x2cm)", colour: "Vetiver" },
      ]),
    ).toEqual(["PSA-SS-V-1-S", "PSA-SS-V-1-L"]);
  });
  it("adds colour when it differs and keeps codes unique", () => {
    expect(
      variantSkus("C-X-B-2", "Blue", [
        { size: "Small", colour: "Red" },
        { size: "Small", colour: "Blue" },
        { size: "Standard", colour: "Blue" },
      ]),
    ).toEqual(["C-X-B-2-SR", "C-X-B-2-S", "C-X-B-2-S2"]);
  });
});
