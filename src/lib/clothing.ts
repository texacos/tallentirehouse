import type { CategoryTree } from "./categories";
import type { Product } from "./products";
import type { GarmentStyle } from "./garment-styles";

export const CLOTHING_GROUP = "group-clothing";

/** Combined page drawing from both Loungewear categories (not a category itself). */
export const LOUNGEWEAR = {
  slug: "loungewear",
  label: "Loungewear",
  parts: [
    { slug: "women-loungewear", label: "Women" },
    { slug: "men-loungewear", label: "Men" },
  ],
} as const;

export type ClothingPage = {
  slug: string;
  label: string;
  /** Category slugs whose products belong on the page. */
  slugs: string[];
  /** Sub-pages shown as tiles (e.g. Women → Dresses). */
  children: Array<{ slug: string; label: string; slugs: string[] }>;
  parent?: { slug: string; label: string };
};

/** Resolves a /clothing/$category address. Undefined when it is not a clothing category. */
export function clothingPage(slug: string, tree: CategoryTree): ClothingPage | undefined {
  const group = tree.getGroup(CLOTHING_GROUP);
  if (!group) return undefined;
  const inClothing = new Set(group.children);
  if (slug === LOUNGEWEAR.slug) {
    return {
      slug,
      label: LOUNGEWEAR.label,
      slugs: LOUNGEWEAR.parts.map((p) => p.slug).filter((s) => inClothing.has(s)),
      children: LOUNGEWEAR.parts.filter((p) => inClothing.has(p.slug)).map((p) => ({ slug: p.slug, label: p.label, slugs: [p.slug] })),
    };
  }
  if (!inClothing.has(slug)) return undefined;
  const cat = tree.getCategory(slug);
  if (!cat) return undefined;
  const slugs = tree.resolve(slug) ?? [slug];
  const children = tree.categories
    .filter((c) => c.parent === slug)
    .map((c) => ({ slug: c.slug, label: c.label, slugs: tree.resolve(c.slug) ?? [c.slug] }));
  const parentCat = cat.depth === 2 && cat.parent ? tree.getCategory(cat.parent) : undefined;
  return {
    slug,
    label: cat.label,
    slugs,
    children,
    parent: parentCat ? { slug: parentCat.slug, label: parentCat.label } : undefined,
  };
}

/** Products in any of the given categories; a product listed in two categories appears once. */
export function productsIn(products: Product[], slugs: readonly string[]): Product[] {
  const set = new Set(slugs);
  return products.filter((p) => p.categories.some((c) => set.has(c)));
}

export function productsForStyle(products: Product[], styleId: string): Product[] {
  return products.filter((p) => p.garment_style_id === styleId);
}

/** Styles that belong on a page and have at least one product there (empty ones stay hidden). */
export function visibleStyles(styles: GarmentStyle[], products: Product[], slugs: readonly string[], showEmpty = false): GarmentStyle[] {
  const set = new Set(slugs);
  return styles.filter(
    (s) => s.category_slugs.some((c) => set.has(c)) && (showEmpty || products.some((p) => p.garment_style_id === s.id)),
  );
}
