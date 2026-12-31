import { describe, expect, it } from "vitest";
import { productGalleryImages, shippingWeightFor } from "./products";

describe("variant product presentation", () => {
  it("uses the selected variant weight for shipping", () => {
    expect(shippingWeightFor({ weight_kg: 0.5 }, { weight_kg: 0.17 })).toBe(0.17);
  });

  it("uses the product weight when a variant weight is zero or missing", () => {
    expect(shippingWeightFor({ weight_kg: 0.5 }, { weight_kg: 0 })).toBe(0.5);
    expect(shippingWeightFor({ weight_kg: 0.5 }, {})).toBe(0.5);
  });

  it("adds variant photos to the product gallery without duplicates", () => {
    expect(productGalleryImages({
      images: ["/main.jpg"],
      variants: [{ image: "/50.jpg" }, { image: "/60.jpg" }, { image: "/main.jpg" }, { image: "" }],
    })).toEqual(["/main.jpg", "/50.jpg", "/60.jpg"]);
  });

  it("shows variant photos even when the product has no main photos", () => {
    expect(productGalleryImages({ images: [], variants: [{ image: "/50.jpg" }] })).toEqual(["/50.jpg"]);
  });
});
