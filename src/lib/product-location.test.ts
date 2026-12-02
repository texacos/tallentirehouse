import { describe, expect, it } from "vitest";
import { defaultProductLocation, productLocationValue, PRODUCT_LOCATIONS } from "./product-location";

const categories = [
  { slug: "fabric-by-the-metre", parent: "home" },
  { slug: "cotton-canvas", parent: "fabric-by-the-metre" },
  { slug: "cups", parent: "ceramics" },
];

describe("product storage", () => {
  it("offers only Studio, Mihirpenna and Shop, Galle Fort", () => {
    expect(PRODUCT_LOCATIONS.map((location) => location.label)).toEqual(["Studio, Mihirpenna", "Shop, Galle Fort"]);
  });
  it("defaults Fabrics by the Metre to Studio", () => {
    expect(defaultProductLocation(["fabric-by-the-metre"], categories)).toBe("STUDIO");
  });
  it("defaults fabric subcategories to Studio regardless of their unit", () => {
    expect(defaultProductLocation(["cotton-canvas"], categories)).toBe("STUDIO");
  });
  it("defaults all other products to Shop", () => {
    expect(defaultProductLocation(["cups"], categories)).toBe("SHOP");
    expect(defaultProductLocation([], categories)).toBe("SHOP");
  });
  it("preserves explicit storage choices", () => {
    expect(productLocationValue("SHOP", "STUDIO")).toBe("SHOP");
    expect(productLocationValue("STUDIO", "SHOP")).toBe("STUDIO");
    expect(productLocationValue("", "STUDIO")).toBe("STUDIO");
  });
});