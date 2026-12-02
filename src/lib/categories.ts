import { queryOptions, useQuery } from "@tanstack/react-query";
import { fetchCategories } from "./catalog.functions";
import { CATEGORIES, CATEGORY_GROUPS, type CategoryGroup, type CategoryInfo } from "./products";

export type CategoryRow = {
  id: string;
  slug: string;
  label: string;
  parent_id: string | null;
  sort_order: number;
  image_url: string | null;
  unit: string;
};

export type CategoryTree = {
  groups: CategoryGroup[];
  categories: CategoryInfo[];
  getCategory: (slug: string) => CategoryInfo | undefined;
  getGroup: (slug: string) => CategoryGroup | undefined;
  resolve: (slug: string | undefined) => string[] | null;
  label: (slug: string) => string;
  /** Unit set in Admin → Categories: piece, metre or unique. */
  unitOf: (slug: string) => string;
};

export function buildCategoryTree(rows: CategoryRow[]): CategoryTree {
  const top = rows.filter((r) => !r.parent_id).sort((a, b) => a.sort_order - b.sort_order);
  const groups: CategoryGroup[] = top.map((g) => ({
    slug: g.slug,
    label: g.label,
    children: rows
      .filter((r) => r.parent_id === g.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((r) => r.slug),
  }));
  const categories: CategoryInfo[] = rows
    .filter((r) => r.parent_id)
    .map((r) => ({ slug: r.slug, label: r.label, count: 0 }));
  const units = new Map(rows.map((r) => [r.slug, r.unit]));
  return fromParts(groups, categories, (s) => units.get(s) ?? "piece");
}

function fromParts(
  groups: CategoryGroup[],
  categories: CategoryInfo[],
  unitOf: (slug: string) => string = (s) => (s === "fabric-by-the-metre" ? "metre" : "piece"),
): CategoryTree {
  const g = new Map(groups.map((x) => [x.slug, x]));
  const c = new Map(categories.map((x) => [x.slug, x]));
  return {
    groups,
    categories,
    getCategory: (s) => c.get(s),
    getGroup: (s) => g.get(s),
    resolve: (s) => (!s ? null : g.get(s)?.children ?? (c.has(s) ? [s] : null)),
    label: (s) => g.get(s)?.label ?? c.get(s)?.label ?? s,
    unitOf,
  };
}

/** Used only while the database copy is loading. */
const FALLBACK = fromParts(CATEGORY_GROUPS, CATEGORIES);

export const categoriesQueryOptions = queryOptions({
  queryKey: ["categories"],
  queryFn: () => fetchCategories(),
  staleTime: 60_000,
});

export function useCategoryTree(): CategoryTree {
  const { data } = useQuery(categoriesQueryOptions);
  return data ? buildCategoryTree(data) : FALLBACK;
}
