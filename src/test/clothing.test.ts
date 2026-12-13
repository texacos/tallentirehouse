import { describe, expect, it } from "vitest";
import { buildCategoryTree, type CategoryRow } from "@/lib/categories";
import { clothingPage, productsIn, visibleStyles } from "@/lib/clothing";
import type { Product } from "@/lib/products";
import type { GarmentStyle } from "@/lib/garment-styles";

const row = (id: string, slug: string, parent: string | null, sort = 0): CategoryRow => ({ id, slug, label: slug, parent_id: parent, sort_order: sort, image_url: null, unit: "piece" });
const tree = buildCategoryTree([
  row("g", "group-clothing", null),
  row("w", "women", "g", 1),
  row("m", "men", "g", 2),
  row("wl", "women-loungewear", "w"),
  row("wd", "women-dresses", "w"),
  row("ml", "men-loungewear", "m"),
]);
const product = (slug: string, categories: string[], garment_style_id: string | null = null): Product => ({
  slug, name: slug, sku: slug, price: 1, weight_kg: 1, description: "", colour: "", care_instructions: "", dimensions: "", how_we_make_it: "",
  categories, images: [], variants: [], stock: 1, garment_style_id,
});
const style = (id: string, category_slugs: string[]): GarmentStyle => ({
  id, slug: id, name: id, image_url: "", description: "", name_story: "", size_fit: "", measurements: { columns: [], rows: [] }, category_slugs, is_active: true, sort_order: 0,
});

describe("clothing pages", () => {
  const norman = product("norman", ["men-loungewear", "women-loungewear"], "s-norman");

  it("shows one product in both Men's and Women's Loungewear without duplicating it", () => {
    expect(productsIn([norman], clothingPage("women-loungewear", tree)!.slugs)).toEqual([norman]);
    expect(productsIn([norman], clothingPage("men-loungewear", tree)!.slugs)).toEqual([norman]);
    expect(productsIn([norman], clothingPage("loungewear", tree)!.slugs)).toHaveLength(1);
  });

  it("includes sub-category products on the Women page", () => {
    const dress = product("esme", ["women-dresses"]);
    expect(productsIn([dress, norman], clothingPage("women", tree)!.slugs).map((p) => p.slug)).toEqual(["esme", "norman"]);
  });

  it("hides styles with no products", () => {
    const styles = [style("s-norman", ["women-loungewear"]), style("s-empty", ["women-loungewear"])];
    expect(visibleStyles(styles, [norman], ["women-loungewear"]).map((s) => s.id)).toEqual(["s-norman"]);
  });

  it("does not treat non-clothing categories as clothing pages", () => {
    expect(clothingPage("cushions", tree)).toBeUndefined();
  });
});
