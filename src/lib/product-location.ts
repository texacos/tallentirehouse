export const PRODUCT_LOCATIONS = [
  { value: "STUDIO", label: "Studio, Mihirpenna" },
  { value: "SHOP", label: "Shop, Galle Fort" },
] as const;

type CategoryLink = { slug: string; parent?: string };

export function defaultProductLocation(slugs: string[], categories: CategoryLink[]): "STUDIO" | "SHOP" {
  const parents = new Map(categories.map((category) => [category.slug, category.parent]));
  for (const slug of slugs) {
    const seen = new Set<string>();
    let current: string | undefined = slug;
    while (current && !seen.has(current)) {
      if (current === "fabric-by-the-metre") return "STUDIO";
      seen.add(current);
      current = parents.get(current);
    }
  }
  return "SHOP";
}

export function productLocationValue(location: string, fallback: "STUDIO" | "SHOP"): "STUDIO" | "SHOP" {
  if (location === "STUDIO" || location === "Studio, Mihirpenna") return "STUDIO";
  if (location === "SHOP" || location === "Shop, Galle Fort") return "SHOP";
  return fallback;
}