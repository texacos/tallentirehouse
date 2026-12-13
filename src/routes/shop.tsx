import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { z } from "zod";
import {
  type CategoryGroup,
  isOutOfStock,
} from "@/lib/products";
import { productsQueryOptions, useProducts } from "@/lib/products-store";
import { useSiteSettings } from "@/lib/site-settings";
import { useCategoryTree } from "@/lib/categories";
import { ProductCard } from "@/components/site/ProductCard";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";


const PAGE_SIZE = 48;

const searchSchema = z.object({
  category: z.string().optional(),
  colour: z.string().optional(),
  page: z.coerce.number().int().min(1).optional(),
});

export const Route = createFileRoute("/shop")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "Shop — Tallentire House" },
      {
        name: "description",
        content:
          "Browse cushions, silk, ceramics, fabrics and homewares — each piece made by hand in small batches.",
      },
      { property: "og:title", content: "Shop the collection — Tallentire House" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(productsQueryOptions),
  component: Shop,
});

// Leaf slugs that belong to any group, so we can list "uncategorised" leaves separately.

function Shop() {
  const { category, colour, page = 1 } = Route.useSearch();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const { resolve: resolveCategoryFilter, label: getCategoryLabel } = useCategoryTree();
  const allProductsRaw = useProducts();
  const { hideOutOfStock } = useSiteSettings();

  const allProducts = useMemo(
    () => (hideOutOfStock ? allProductsRaw.filter((p) => !isOutOfStock(p)) : allProductsRaw),
    [allProductsRaw, hideOutOfStock],
  );

  const byCategory = useMemo(() => {
    const leaves = resolveCategoryFilter(category);
    if (!leaves) return allProducts;
    return allProducts.filter((p) => p.categories.some((c) => leaves.includes(c)));
  }, [category, allProducts, resolveCategoryFilter]);

  const filtered = useMemo(() => {
    if (!colour) return byCategory;
    const want = colour.trim().toLowerCase();
    return byCategory.filter((p) => (p.colour ?? "").trim().toLowerCase() === want);
  }, [byCategory, colour]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pageCount);
  const items = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const heading = category ? getCategoryLabel(category) : "The Collection";

  return (
    <div>
      <section className="border-b border-border">
        <div className="mx-auto max-w-7xl px-6 lg:px-10 py-14 lg:py-20 text-center">
          <p className="eyebrow text-foreground/60">
            {category ? "Category" : `${allProducts.length} products`}
          </p>
          <h1 className="mt-4 font-display text-5xl md:text-6xl">{heading}</h1>
          <p className="mx-auto mt-5 max-w-xl text-sm text-muted-foreground leading-relaxed">
            Every piece is made by hand in small batches in our workshops.
          </p>
        </div>
      </section>


      <section className="mx-auto max-w-7xl px-6 lg:px-10 py-10 lg:py-14">
        <div className="grid lg:grid-cols-[240px_1fr] gap-10 lg:gap-14">
          {/* SIDEBAR / MOBILE ACCORDION */}
          <aside className="lg:sticky lg:top-28 lg:self-start">
            <div className="lg:hidden">
              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                aria-expanded={filtersOpen}
                aria-controls="shop-filters"
                className="inline-flex items-center gap-2 text-[12px] uppercase tracking-[0.18em] text-foreground/80 hover:text-foreground transition"
              >
                <SlidersHorizontal size={16} strokeWidth={1.5} />
                {filtersOpen ? "Close filters" : "Filters"}
              </button>
              {filtersOpen && (
                <div id="shop-filters" className="mt-6">
                  <CategoryHierarchy activeSlug={category} activeColour={colour} />
                  <ColourFilter
                    products={byCategory}
                    activeCategory={category}
                    activeColour={colour}
                  />
                </div>
              )}
            </div>
            <div className="hidden lg:block">
              <CategoryHierarchy activeSlug={category} activeColour={colour} />
              <ColourFilter
                products={byCategory}
                activeCategory={category}
                activeColour={colour}
              />
            </div>
          </aside>

          {/* GRID */}
          <div>
            <CategoryBreadcrumbs activeSlug={category} />
            <p className="eyebrow text-foreground/60 mb-6 mt-4">
              {filtered.length} {filtered.length === 1 ? "product" : "products"}
            </p>
            {items.length === 0 ? (
              <div className="text-center py-24">
                <p className="font-display text-2xl">Nothing here yet.</p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-14">
                  {items.map((p) => (
                    <ProductCard key={p.slug} product={p} />
                  ))}
                </div>

                {pageCount > 1 && (
                  <div className="mt-16 flex items-center justify-center gap-2 text-[11px] uppercase tracking-[0.2em]">
                    {current > 1 && (
                      <Link
                        to="/shop"
                        search={{ category, colour, page: current - 1 }}
                        className="border border-foreground/30 px-4 py-2 hover:border-foreground"
                      >
                        Prev
                      </Link>
                    )}
                    <span className="px-3 text-foreground/60">
                      Page {current} of {pageCount}
                    </span>
                    {current < pageCount && (
                      <Link
                        to="/shop"
                        search={{ category, colour, page: current + 1 }}
                        className="border border-foreground/30 px-4 py-2 hover:border-foreground"
                      >
                        Next
                      </Link>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function ColourFilter({
  products,
  activeCategory,
  activeColour,
}: {
  products: Array<{ colour?: string }>;
  activeCategory?: string;
  activeColour?: string;
}) {
  const colours = useMemo(() => {
    const map = new Map<string, { label: string; count: number }>();
    for (const p of products) {
      const label = (p.colour ?? "").trim();
      if (!label) continue;
      const key = label.toLowerCase();
      const entry = map.get(key);
      if (entry) entry.count += 1;
      else map.set(key, { label, count: 1 });
    }
    return [...map.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [products]);

  if (colours.length === 0) return null;

  return (
    <nav aria-label="Colours" className="mt-10 text-sm">
      <p className="eyebrow text-foreground/60 mb-4">Colour</p>
      <ul>
        <li className="border-b border-border/50">
          <Link
            to="/shop"
            search={{ category: activeCategory }}
            className={`block py-2 ${
              !activeColour ? "text-foreground font-medium" : "text-foreground/70 hover:text-foreground"
            }`}
          >
            All colours
          </Link>
        </li>
        {colours.map((c) => {
          const isActive = (activeColour ?? "").toLowerCase() === c.label.toLowerCase();
          return (
            <li key={c.label} className="border-b border-border/50">
              <Link
                to="/shop"
                search={{ category: activeCategory, colour: c.label }}
                className={`block py-2 ${
                  isActive ? "text-foreground font-medium" : "text-foreground/70 hover:text-foreground"
                }`}
              >
                {c.label}
                <span className="ml-2 text-foreground/40 tabular-nums text-xs">{c.count}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function CategoryHierarchy({
  activeSlug,
  activeColour,
}: {
  activeSlug?: string;
  activeColour?: string;
}) {
  const allProducts = useProducts();
  const {
    groups: CATEGORY_GROUPS,
    categories: CATEGORIES,
    resolve: resolveCategoryFilter,
  } = useCategoryTree();
  const GROUPED_LEAVES = new Set(CATEGORY_GROUPS.flatMap((g) => g.children));
  const UNGROUPED_CATEGORIES = CATEGORIES.filter((c) => !GROUPED_LEAVES.has(c.slug));

  // A group is initially expanded if it's selected, or contains the selected leaf.
  const initialOpen = useMemo(() => {
    const set = new Set<string>();
    if (!activeSlug) return set;
    for (const g of CATEGORY_GROUPS) {
      if (g.slug === activeSlug || g.children.includes(activeSlug)) {
        set.add(g.slug);
      }
    }
    return set;
  }, [activeSlug, CATEGORY_GROUPS]);

  const [open, setOpen] = useState<Set<string>>(initialOpen);
  const toggle = (slug: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else next.add(slug);
      return next;
    });

  // Live count of products that are actually in stock within the category.
  const countFor = (slug: string) => {
    const leaves = resolveCategoryFilter(slug);
    if (!leaves) return 0;
    return allProducts.filter(
      (p) =>
        !isOutOfStock(p) && p.categories.some((c) => leaves.includes(c)),
    ).length;
  };

  const allInStock = allProducts.filter((p) => !isOutOfStock(p)).length;

  return (
    <nav aria-label="Categories" className="text-sm">
      <p className="eyebrow text-foreground/60 mb-4">Browse</p>

      <Link
        to="/shop"
        search={{ colour: activeColour }}
        className={`block py-2 border-b border-border/50 ${
          !activeSlug ? "text-foreground font-medium" : "text-foreground/70 hover:text-foreground"
        }`}
      >
        All products
        {allInStock > 0 && (
          <span className="ml-2 text-foreground/40 tabular-nums">{allInStock}</span>
        )}
      </Link>

      <ul className="mt-1">
        {CATEGORY_GROUPS.map((g) => {
          const isOpen = open.has(g.slug);
          const isActiveGroup = activeSlug === g.slug;
          const groupCount = countFor(g.slug);

          return (
            <li key={g.slug} className="border-b border-border/50">
              <div className="flex items-stretch">
                <Link
                  to="/shop"
                  search={{ category: g.slug, colour: activeColour }}
                  className={`flex-1 py-2.5 pr-2 text-left ${
                    isActiveGroup
                      ? "text-foreground font-medium"
                      : "text-foreground/80 hover:text-foreground"
                  }`}
                >
                  {g.label}
                  {groupCount > 0 && (
                    <span className="ml-2 text-foreground/40 tabular-nums text-xs">
                      {groupCount}
                    </span>
                  )}
                </Link>
                <button
                  type="button"
                  aria-label={isOpen ? `Collapse ${g.label}` : `Expand ${g.label}`}
                  aria-expanded={isOpen}
                  onClick={() => toggle(g.slug)}
                  className="px-2 text-foreground/50 hover:text-foreground"
                >
                  <ChevronDown
                    size={16}
                    className={`transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`}
                  />
                </button>
              </div>

              {isOpen && (
                <ul className="pb-3 pl-3 space-y-1.5">
                  {g.children.map((leafSlug) => {
                    const leaf = CATEGORIES.find((c) => c.slug === leafSlug);
                    if (!leaf) return null;
                    const isActive = activeSlug === leafSlug;
                    return (
                      <li key={leafSlug} className={leaf.depth === 2 ? "ml-4" : undefined}>
                        <Link
                          to="/shop"
                          search={{ category: leafSlug, colour: activeColour }}
                          className={`block py-1 text-[13px] border-l pl-3 ${
                            isActive
                              ? "border-foreground text-foreground font-medium"
                              : "border-border/40 text-foreground/65 hover:text-foreground hover:border-foreground/60"
                          }`}
                        >
                          {leaf.label}
                          {countFor(leafSlug) > 0 && (
                            <span className="ml-2 text-foreground/40 tabular-nums text-xs">
                              {countFor(leafSlug)}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}

        {/* Ungrouped leaf categories */}
        {UNGROUPED_CATEGORIES.map((c) => {
          const isActive = activeSlug === c.slug;
          return (
            <li key={c.slug} className="border-b border-border/50">
              <Link
                to="/shop"
                search={{ category: c.slug, colour: activeColour }}
                className={`block py-2.5 ${
                  isActive
                    ? "text-foreground font-medium"
                    : "text-foreground/80 hover:text-foreground"
                }`}
              >
                {c.label}
                {countFor(c.slug) > 0 && (
                  <span className="ml-2 text-foreground/40 tabular-nums text-xs">
                    {countFor(c.slug)}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}


function CategoryBreadcrumbs({ activeSlug }: { activeSlug?: string }) {
  const tree = useCategoryTree();
  const ancestors = tree.ancestry(activeSlug).filter((c) => c.slug !== activeSlug);
  const label = activeSlug ? tree.label(activeSlug) : undefined;

  return (
    <Breadcrumb>
      <BreadcrumbList className="text-xs text-muted-foreground">
        <BreadcrumbItem>
          <BreadcrumbLink asChild>
            <Link to="/">Home</Link>
          </BreadcrumbLink>
        </BreadcrumbItem>

        <BreadcrumbSeparator />

        {activeSlug ? (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink asChild>
                <Link to="/shop">Shop</Link>
              </BreadcrumbLink>
            </BreadcrumbItem>

            {ancestors.map((ancestor) => (
              <span key={ancestor.slug} className="contents">
                <BreadcrumbSeparator />
                <BreadcrumbItem>
                  <BreadcrumbLink asChild>
                    <Link to="/shop" search={{ category: ancestor.slug }}>
                      {ancestor.label}
                    </Link>
                  </BreadcrumbLink>
                </BreadcrumbItem>
              </span>
            ))}

            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <BreadcrumbPage className="text-foreground/80">{label}</BreadcrumbPage>
            </BreadcrumbItem>
          </>
        ) : (
          <BreadcrumbItem>
            <BreadcrumbPage className="text-foreground/80">Shop</BreadcrumbPage>
          </BreadcrumbItem>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
