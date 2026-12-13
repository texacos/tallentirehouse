import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { productsQueryOptions, useProducts } from "@/lib/products-store";
import { garmentStylesQueryOptions } from "@/lib/garment-styles-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useCategoryTree } from "@/lib/categories";
import { useAuth } from "@/lib/auth";
import { productsForStyle } from "@/lib/clothing";
import { PhotoOrPlaceholder, ProductGrid } from "@/components/site/clothing/ClothingUI";

export const Route = createFileRoute("/clothing/style/$slug")({
  loader: async ({ context, params }) => {
    const [, styles] = await Promise.all([
      context.queryClient.ensureQueryData(productsQueryOptions),
      context.queryClient.ensureQueryData(garmentStylesQueryOptions),
    ]);
    const style = styles.find((s) => s.slug === params.slug);
    if (!style) throw notFound();
    return { name: style.name, description: style.description, image: style.image_url };
  },
  head: ({ loaderData }) => ({
    meta: loaderData
      ? [
          { title: `${loaderData.name} — Taylored Living — Tallentire House` },
          { name: "description", content: loaderData.description.slice(0, 155) },
          { property: "og:title", content: `${loaderData.name} — Taylored Living` },
          ...(loaderData.image.startsWith("https://")
            ? [{ property: "og:image", content: loaderData.image }, { name: "twitter:image", content: loaderData.image }]
            : []),
        ]
      : [{ title: "Taylored Living — Tallentire House" }, { name: "robots", content: "noindex" }],
  }),
  component: StylePage,
  errorComponent: () => <p className="mx-auto max-w-7xl px-6 py-20 text-sm">This page could not be loaded.</p>,
  notFoundComponent: () => (
    <div className="mx-auto max-w-7xl px-6 py-20 text-sm">
      <p>This style could not be found.</p>
      <Link to="/clothing" className="mt-4 inline-block underline">Back to clothing</Link>
    </div>
  ),
});

function StylePage() {
  const { slug } = Route.useParams();
  const { data: styles } = useSuspenseQuery(garmentStylesQueryOptions);
  const products = useProducts();
  const tree = useCategoryTree();
  const { isAdmin } = useAuth();
  const style = styles.find((s) => s.slug === slug);
  if (!style) return null;
  const items = productsForStyle(products, style.id);
  const groupLabel = tree.getGroup("group-clothing")?.label ?? "Taylored Living Clothing";
  const firstCat = style.category_slugs.map((c) => tree.getCategory(c)).find(Boolean);
  const categoryPath = tree.ancestry(firstCat?.slug).filter((c) => c.slug !== "group-clothing");

  if (items.length === 0 && !isAdmin) {
    return (
      <div className="mx-auto max-w-7xl px-6 lg:px-10 py-20">
        <p className="text-sm text-muted-foreground">The {style.name} is not available right now.</p>
        <Link to="/clothing" className="mt-4 inline-block text-sm underline">Back to {groupLabel}</Link>
      </div>
    );
  }

  const m = style.measurements;
  return (
    <div className="mx-auto max-w-7xl px-6 lg:px-10 py-14 md:py-20">
      <nav aria-label="Breadcrumb" className="text-xs uppercase tracking-[0.18em] text-foreground/60">
        <Link to="/clothing" className="hover:text-foreground">{groupLabel}</Link>
        {categoryPath.map((category) => (
          <span key={category.slug}>
            <span className="mx-2">/</span>
            <Link to="/clothing/$category" params={{ category: category.slug }} className="hover:text-foreground">{category.label}</Link>
          </span>
        ))}
      </nav>
      <div className="mt-8 grid gap-10 md:grid-cols-2 md:gap-16">
        <PhotoOrPlaceholder src={style.image_url} label={style.name} className="aspect-[4/5]" />
        <div className="md:py-6">
          <p className="eyebrow text-foreground/60">Taylored Living</p>
          <h1 className="mt-3 font-display text-4xl md:text-6xl leading-[1.05]">{style.name}</h1>
          {style.description && <p className="mt-6 whitespace-pre-line leading-relaxed text-foreground/80">{style.description}</p>}
          {style.name_story && (
            <div className="mt-8 border-l border-border pl-5">
              <h2 className="eyebrow text-foreground/60">The name</h2>
              <p className="mt-2 whitespace-pre-line leading-relaxed text-foreground/75">{style.name_story}</p>
            </div>
          )}
          {style.size_fit && (
            <div className="mt-8">
              <h2 className="eyebrow text-foreground/60">Size &amp; fit</h2>
              <p className="mt-2 whitespace-pre-line leading-relaxed text-foreground/75">{style.size_fit}</p>
            </div>
          )}
          {m.columns.length > 0 && m.rows.length > 0 && (
            <div className="mt-8 overflow-x-auto">
              <h2 className="eyebrow text-foreground/60">Garment measurements</h2>
              <table className="mt-3 w-full text-sm tabular-nums">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="py-2 pr-4 font-normal text-foreground/60">Size</th>
                    {m.columns.map((c, i) => <th key={i} className="py-2 pr-4 font-normal text-foreground/60">{c}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {m.rows.map((r, i) => (
                    <tr key={i} className="border-b border-border/60">
                      <td className="py-2 pr-4">{r.size}</td>
                      {m.columns.map((_, ci) => <td key={ci} className="py-2 pr-4">{r.values[ci] ?? ""}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <ProductGrid products={items} title={`Shop the ${style.name}`} />
    </div>
  );
}
