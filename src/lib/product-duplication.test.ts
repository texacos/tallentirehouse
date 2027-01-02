import { describe, expect, it } from "vitest";
import { adminProductSchema, type AdminProduct } from "./admin-products.types";
import { duplicateProductDraft, variantPriceWarnings, assertDuplicationAddress, publicationPriceReviewNeeded } from "./product-duplication";
import { suggestedTransferSource, transferableStock } from "./inventory-transfer";
import { templateRowSchema } from "./variant-templates";
import { templateDrafts } from "./variant-rules";

const source = (): AdminProduct => ({ ...adminProductSchema.parse({ id: "ca52a5ba-3703-4be0-891c-38314c6f6166", name: "Cotton cushion", slug: "cotton-cushion", sku: "CC-X-X-1", barcode: "old-barcode", categories: ["cotton-cushions"], price: 39, weight_kg: 0.5, stock: 9, images: ["/main.jpg"], status: "published", sell_online: true, variants: [{ size: '50 x 50 cm / 20" x 20"', sku: "CC-X-X-1-50X50", barcode: "old-variant-barcode", price: 39, weight_kg: 0, image: "", stock: 3 }] }), id: "ca52a5ba-3703-4be0-891c-38314c6f6166", total_stock: 3, created_at: "old", updated_at: "old" });
describe("product duplication safeguards", () => {
  it("simple copy drops identity, all stock, publication and unique barcode", () => {
    const p = source(); p.variants = [];
    const copy = duplicateProductDraft(p, "cotton-copy", true);
    expect(copy).toMatchObject({ sku: "", barcode: "", stock: 0, status: "draft", sell_online: false, published_at: null });
    expect(copy.id).toBeUndefined(); expect(copy.price).toBe(39); expect(copy.images).toEqual(p.images);
    expect(copy).not.toHaveProperty("created_at"); expect(copy).not.toHaveProperty("total_stock");
  });
  it("variable copy preserves definitions, suffix, prices, weight inheritance and order but no stock or identity", () => {
    const copy = duplicateProductDraft(source(), "cotton-copy", true);
    expect(copy.variants[0]).toMatchObject({ sku: "", barcode: "", stock: 0, duplicate_suffix: "50X50", weight_kg: 0, image: "", price: 39 });
    expect(copy.variants[0]?.original_sku).toBeUndefined();
    expect(copy.variants[0]?.size).toBe('50 x 50 cm / 20" x 20"');
  });
  it("omitting photographs clears explicit references and inherited main photographs", () => {
    const p = source(); p.variants[0]!.image = "/rectangle.jpg";
    const copy = duplicateProductDraft(p, "cotton-copy", false);
    expect(copy.images).toEqual([]); expect(copy.image_alts).toEqual([]); expect(copy.variants[0]?.image).toBe("");
  });
});
describe("stock source suggestion", () => {
  it("suggests Shop when only Shop has transferable stock", () => { expect(suggestedTransferSource(0, 3)).toBe("SHOP"); });
  it("suggests Studio when only Studio has transferable stock", () => { expect(suggestedTransferSource(3, 0, "SHOP")).toBe("STUDIO"); });
  it("keeps normal preferred direction when both or neither have stock", () => { expect(suggestedTransferSource(3, 3)).toBe("STUDIO"); expect(suggestedTransferSource(0, 0)).toBe("STUDIO"); expect(suggestedTransferSource(3, 3, "SHOP")).toBe("SHOP"); });
});
describe("template and publication price distinction", () => {
  it("blank price remains unspecified rather than explicitly zero", () => { expect(templateRowSchema.parse({ label: "S", price: "" }).price).toBeNull(); expect(templateRowSchema.parse({ label: "S", price: 0 }).price).toBe(0); });
  it("unspecified template price uses product price but explicit zero remains zero", () => {
    const rows = [templateRowSchema.parse({ label: "S" }), templateRowSchema.parse({ label: "M", price: 0 })];
    expect(templateDrafts(rows, { parentSku: "P", productPrice: 39, attributes: ["size"] }).map(v => v.price)).toEqual([39, 0]);
  });
  it("flags missing and explicit zero variant prices before publishing", () => {
    const p = source(); p.variants[0]!.price = 0;
    expect(variantPriceWarnings(p)).toEqual(['50 x 50 cm / 20" x 20": USD 0.00']);
    p.variants[0]!.attributes["price_source"] = "missing";
    expect(variantPriceWarnings(p)).toEqual(['50 x 50 cm / 20" x 20": price not specified']);
    p.variants[0]!.price = 39; p.variants[0]!.attributes = {};
    expect(variantPriceWarnings(p)).toEqual([]);
  });
});

describe("duplication address and unchanged price review", () => {
  it("refuses a duplicate address instead of overwriting the source", () => {
    expect(() => assertDuplicationAddress(true, true)).toThrow("already used");
    expect(() => assertDuplicationAddress(true, false)).not.toThrow();
    expect(() => assertDuplicationAddress(false, true)).not.toThrow();
  });
  it("does not re-confirm unchanged zero prices on an existing published product", () => {
    const p = source(); p.variants[0]!.price = 0;
    expect(publicationPriceReviewNeeded(p, { ...p, name: "Previous name" })).toBe(false);
    expect(publicationPriceReviewNeeded(p, { ...p, status: "draft" })).toBe(true);
    expect(publicationPriceReviewNeeded({ ...p, status: "draft" }, null)).toBe(false);
  });
});

describe("transferable stock", () => {
  it("subtracts reservations, damage and active checkout holds", () => {
    expect(transferableStock({onHand: 3, reserved: 1, damaged: 1, held: 1})).toBe(0);
    expect(transferableStock({onHand: 3, reserved: 1, damaged: 1, held: 0})).toBe(1);
    expect(suggestedTransferSource(transferableStock({onHand: 3, reserved: 1, damaged: 1, held: 1}), 1)).toBe("SHOP");
  });
});
