import { describe, expect, it } from "vitest";
import { adminProductSchema, emptyProduct, validSimpleProductStock, type AdminProduct } from "./admin-products.types";
import { bulkPatch, mapRow, toRow } from "./admin-products.server";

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

  it("writes exact metres alongside the rounded compatibility stock", () => {
    const row = toRow({ ...emptyProduct(), categories: ["cotton-canvas"], stock: 23.5 });
    expect(row["stock"]).toBe(24);
    expect(row["stock_exact"]).toBe(23.5);
  });

  it("reads exact metres instead of truncating them", () => {
    const product = mapRow({
      id: "a0c7afd2-634a-4616-b248-9c96b20183ff",
      variants: [],
      stock: 24,
      stock_exact: "23.500",
      total_stock: "23.500",
    });
    expect(product.stock).toBe(23.5);
    expect(product.total_stock).toBe(23.5);
  });

  it("accepts fractional stock on fabric variants", () => {
    const values = adminProductSchema.parse({
      ...emptyProduct(),
      categories: ["cotton-canvas"],
      stock: 0,
      variants: [{ size: "Remnant", price: 40, stock: 1.5 }],
    });
    expect(values.variants[0]?.stock).toBe(1.5);
  });

  it("bulk editing adds exact metres without truncating", () => {
    const product: AdminProduct = {
      ...emptyProduct(),
      id: "a0c7afd2-634a-4616-b248-9c96b20183ff",
      categories: ["cotton-canvas"],
      stock: 23.4,
      total_stock: 23.4,
      created_at: "",
      updated_at: "",
    };
    const patch = bulkPatch(product, { type: "inventory", mode: "increase", value: 0.2 }, "metre");
    expect(patch?.["stock"]).toBe(24);
    expect(patch?.["stock_exact"]).toBeCloseTo(23.6);
  });

  it("bulk editing rejects fractional piece stock before saving", () => {
    const product: AdminProduct = {
      ...emptyProduct(),
      id: "a0c7afd2-634a-4616-b248-9c96b20183ff",
      categories: ["travel-purses"],
      stock: 3,
      total_stock: 3,
      created_at: "",
      updated_at: "",
    };
    expect(() => bulkPatch(product, { type: "inventory", mode: "increase", value: 0.5 }, "piece")).toThrow(
      "piece stock must be a whole number",
    );
  });
});
