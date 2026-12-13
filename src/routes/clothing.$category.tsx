import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo } from "react";
import { productsQueryOptions, useProducts } from "@/lib/products-store";
import { garmentStylesQueryOptions, useGarmentStyles } from "@/lib/garment-styles-query";
import { useCategoryTree } from "@/lib/categories";
import { useAuth } from "@/lib/auth";
import { clothingPage, productsIn, visibleStyles } from "@/lib/clothing";
import { CategoryTile, ProductGrid, SectionTitle, StyleTiles } from "@/components/site/clothing/ClothingUI";

export const Route = createFileRoute("/clothing/$category")({
  head: () => ({
    meta: [{ title: "Taylored Living Clothing — Tallentire House" }],
  }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(productsQueryOptions), context.queryClient.ensureQueryData(garmentStylesQueryOptions)]),
  component: ClothingCategory,
  errorComponent: () => <p className="mx-auto max-w-7xl px-6 py-20 text-sm">This page could not be loaded.</p>,
  notFoundComponent: () => <p className="mx-auto max-w-7xl px-6 py-20 text-sm">Page not found.</p>,
});

function ClothingCategory() {
  const { category } = Route.useParams();
  const tree = useCategoryTree();
  const products = useProducts();
  const styles = useGarmentStyles();
  const { isAdmin } = useAuth();
  const page = clothingPage(category, tree);
  const inPage = useMemo(() => (page ? productsIn(products, page.slugs) : []), [page, products]);
  const pageStyles = useMemo(() => (page ? visibleStyles(styles, products, page.slugs, isAdmin) : []), [page, styles, products, isAdmin]);
  const groupLabel = tree.getGroup("group-clothing")?.label ?? "Taylored Living Clothing";

  if (!page || (inPage.length === 0 && !isAdmin)) {
    return (
      <div className="mx-auto max-w-7xl px-6 lg:px-10 py-20">
        <p className="text-sm text-muted-foreground">There is nothing here yet.</p>
        <Link to="/clothing" className="mt-4 inline-block text-sm underline">Back to {groupLabel}</Link>
      </div>
    );
  }

  const children = page.children
    .map((c) => ({ ...c, count: productsIn(products, c.slugs).length }))
    .filter((c) => c.count > 0 || isAdmin);
  // Sub-category tiles only when the page has no style tiles of its own (e.g. Women, Men).
  const showChildren = children.length > 0;

  return (
    <div className="mx-auto max-w-7xl px-6 lg:px-10 py-14 md:py-20">
      <nav aria-label="Breadcrumb" className="text-xs uppercase tracking-[0.18em] text-foreground/60">
        <Link to="/clothing" className="hover:text-foreground">{groupLabel}</Link>
        {page.parent && (
          <>
            <span className="mx-2">/</span>
            <Link to="/clothing/$category" params={{ category: page.parent.slug }} className="hover:text-foreground">{page.parent.label}</Link>
          </>
        )}
      </nav>
      <div className="mt-6">
        <SectionTitle title={page.parent ? `${page.parent.label}'s ${page.label}` : page.label} />
      </div>
      {showChildren && (
        <div className="mt-14 grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 lg:grid-cols-5">
          {children.map((c) => (
            <CategoryTile key={c.slug} to={c.slug} label={c.label} note={c.count === 0 ? "No products yet · hidden from visitors" : undefined} />
          ))}
        </div>
      )}
      {!showChildren && (
        <StyleTiles styles={pageStyles} showEmptyNote={(s) => !products.some((p) => p.garment_style_id === s.id)} />
      )}
      <ProductGrid products={inPage} title={`All ${page.label.toLowerCase()}`} />
    </div>
  );
}
