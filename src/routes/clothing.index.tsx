import { createFileRoute } from "@tanstack/react-router";
import { useMemo } from "react";
import { productsQueryOptions, useProducts } from "@/lib/products-store";
import { garmentStylesQueryOptions } from "@/lib/garment-styles-query";
import { useCategoryTree } from "@/lib/categories";
import { useAuth } from "@/lib/auth";
import { clothingPage, LOUNGEWEAR, productsIn } from "@/lib/clothing";
import { CategoryTile, PhotoOrPlaceholder, SectionTitle } from "@/components/site/clothing/ClothingUI";

export const Route = createFileRoute("/clothing/")({
  head: () => ({
    meta: [
      { title: "Taylored Living Clothing — Tallentire House" },
      { name: "description", content: "Taylored Living, the clothing label of Tallentire House: garments made from our own hand-printed textiles in Sri Lanka." },
      { property: "og:title", content: "Taylored Living Clothing — Tallentire House" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(productsQueryOptions), context.queryClient.ensureQueryData(garmentStylesQueryOptions)]),
  component: ClothingLanding,
});

const SECTIONS = ["women", "men", LOUNGEWEAR.slug, "shawls-scarves", "bespoke"];

function ClothingLanding() {
  const tree = useCategoryTree();
  const products = useProducts();
  const { isAdmin } = useAuth();
  const groupLabel = tree.getGroup("group-clothing")?.label ?? "Taylored Living Clothing";
  const tiles = useMemo(
    () =>
      SECTIONS.map((slug) => clothingPage(slug, tree))
        .filter((p) => p !== undefined)
        .map((p) => ({ page: p, count: productsIn(products, p.slugs).length }))
        // Empty sections stay out of sight for visitors; admins see them to check the layout.
        .filter((t) => t.count > 0 || isAdmin),
    [tree, products, isAdmin],
  );

  return (
    <div className="mx-auto max-w-7xl px-6 lg:px-10 py-14 md:py-20">
      <PhotoOrPlaceholder label="Taylored Living" className="aspect-[16/7] w-full" />
      <div className="mt-14">
        <SectionTitle eyebrow="Tallentire House" title={groupLabel}>
          <p>
            Taylored Living is the clothing label of Tallentire House. Each garment is cut from our own
            hand-printed textiles and made in small numbers in Sri Lanka.
          </p>
        </SectionTitle>
      </div>
      {tiles.length > 0 ? (
        <div className="mt-16 grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-3 lg:grid-cols-5">
          {tiles.map(({ page, count }) => (
            <CategoryTile key={page.slug} to={page.slug} label={page.label} note={count === 0 ? "No products yet · hidden from visitors" : undefined} />
          ))}
        </div>
      ) : (
        <p className="mt-16 text-sm text-muted-foreground">New pieces are on their way.</p>
      )}
    </div>
  );
}
