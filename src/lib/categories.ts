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
  ancestry: (slug: string | undefined) => Array<{ slug: string; label: string }>;
  resolve: (slug: string | undefined) => string[] | null;
  label: (slug: string) => string;
  /** Unit set in Admin → Categories: piece, metre or unique. */
  unitOf: (slug: string) => string;
};

export function buildCategoryTree(rows: CategoryRow[]): CategoryTree {
  const bySort = (a: CategoryRow, b: CategoryRow) => a.sort_order - b.sort_order;
  const kids = (id: string) => rows.filter((r) => r.parent_id === id).sort(bySort);
  const top = rows.filter((r) => !r.parent_id).sort(bySort);
  const categories: CategoryInfo[] = [];
  const descendants = new Map<string, string[]>();
  const groups: CategoryGroup[] = top.map((g) => {
    const children: string[] = [];
    for (const c of kids(g.id)) {
      children.push(c.slug);
      categories.push({ slug: c.slug, label: c.label, count: 0, depth: 1, parent: g.slug });
      const subs = kids(c.id).map((s) => s.slug);
      descendants.set(c.slug, subs);
      for (const s of kids(c.id)) {
        children.push(s.slug);
        categories.push({ slug: s.slug, label: s.label, count: 0, depth: 2, parent: c.slug });
      }
    }
    return { slug: g.slug, label: g.label, children };
  });
  const units = new Map(rows.map((r) => [r.slug, r.unit]));
  return fromParts(groups, categories, (s) => units.get(s) ?? "piece", descendants);
}

function fromParts(
  groups: CategoryGroup[],
  categories: CategoryInfo[],
  unitOf: (slug: string) => string = (s) => (s === "fabric-by-the-metre" ? "metre" : "piece"),
  descendants: Map<string, string[]> = new Map(),
): CategoryTree {
  const g = new Map(groups.map((x) => [x.slug, x]));
  const c = new Map(categories.map((x) => [x.slug, x]));
  return {
    groups,
    categories,
    getCategory: (s) => c.get(s),
    getGroup: (s) => g.get(s),
    ancestry: (slug) => {
      const path: Array<{ slug: string; label: string }> = [];
      const seen = new Set<string>();
      while (slug && !seen.has(slug)) {
        seen.add(slug);
        const node = c.get(slug) ?? g.get(slug);
        if (!node) break;
        path.unshift({ slug: node.slug, label: node.label });
        slug = "parent" in node ? node.parent : undefined;
      }
      return path;
    },
    resolve: (s) => (!s ? null : g.get(s)?.children ?? (c.has(s) ? [s, ...(descendants.get(s) ?? [])] : null)),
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
