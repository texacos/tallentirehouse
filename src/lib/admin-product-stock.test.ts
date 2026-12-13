import { describe, expect, it } from "vitest";
import { adminProductSchema, emptyProduct, validSimpleProductStock } from "./admin-products.types";

describe("simple product stock", () => {
  it("opens a fabric product whose available stock is fractional metres", () => {
    const values = adminProductSchema.parse({
      ...emptyProduct(),
      categories: ["cotton-canvas"],
      stock: 23.5,
    });
    expect(values.stock).toBe(23.5);
  });

  it("allows fractional metres with up to three decimal places", () => {
    expect(validSimpleProductStock(23.5, "metre")).toBe(true);
    expect(validSimpleProductStock(23.125, "metre")).toBe(true);
    expect(validSimpleProductStock(23.1234, "metre")).toBe(false);
  });

  it("requires whole units for non-fabric products", () => {
    expect(validSimpleProductStock(23, "piece")).toBe(true);
    expect(validSimpleProductStock(23.5, "piece")).toBe(false);
  });
});
