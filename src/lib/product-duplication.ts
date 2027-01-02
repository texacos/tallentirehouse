import { adminProductSchema, type AdminProduct, type AdminProductValues } from "./admin-products.types";
import { validVariantPrice } from "./variant-calculations";
import { positionalImageAlts } from "./product-image-alts";
import { suffixOf } from "./variant-rules";

/** An unsaved copy contains reusable information only, never inventory or historical identity. */
export function duplicateProductDraft(source: AdminProduct, slug: string, includeImages: boolean): AdminProductValues {
  return adminProductSchema.parse({
    ...source, id: undefined, slug, name: `${source.name} (copy)`, sku: "", barcode: "",
    stock: 0, status: "draft", sell_online: false, published_at: null, duplication_draft: true,
    images: includeImages ? source.images : [], image_alts: includeImages ? positionalImageAlts(source.images, source.image_alts) : [],
    variants: source.variants.map((v) => ({
      size: v.size, colour: v.colour, material: v.material, price: v.price, weight_kg: v.weight_kg,
      attributes: { ...v.attributes }, image: includeImages ? v.image : "", stock: 0, sku: "", barcode: "",
      duplicate_suffix: suffixOf(source.sku, v.sku),
    })),
  });
}

export function variantPriceWarnings(values: Pick<AdminProductValues, "variants">): string[] {
  return values.variants.filter(v => !validVariantPrice(v))
    .map(v => `${v.size}: ${v.attributes["price_source"] === "missing" ? "price not specified" : "USD 0.00"}`);
}
export function assertDuplicationAddress(isDuplicate: boolean, addressExists: boolean): void {
  if (isDuplicate && addressExists) throw new Error("This web address is already used by another product. Choose a new address for the copy.");
}

export function publicationPriceReviewNeeded(current: AdminProductValues, previous: AdminProductValues | null): boolean {
  if (!["published", "scheduled"].includes(current.status)) return false;
  const basis = (p: AdminProductValues) => JSON.stringify([p.status, p.sell_online, p.variants.map(v => [v.sku, v.price, v.attributes["price_source"]])]);
  return previous === null || basis(current) !== basis(previous);
}
