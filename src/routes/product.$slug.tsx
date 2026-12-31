import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminPreviewProduct } from "@/lib/admin-products.functions";
import { useAuth } from "@/lib/auth";
import { productsQueryOptions, useProduct } from "@/lib/products-store";
import { ProductView } from "@/components/site/ProductView";

export const Route = createFileRoute("/product/$slug")({
  validateSearch: (search: Record<string, unknown>): { preview?: boolean } =>
    search["preview"] === true || search["preview"] === "true" ? { preview: true } : {},
  head: ({ params, match }) => ({
    meta: [
      { title: `${params.slug.replace(/-/g, " ")} — Tallentire House` },
      { name: "description", content: "Discover handcrafted textiles and home accessories from Tallentire House." },
      { property: "og:title", content: `${params.slug.replace(/-/g, " ")} — Tallentire House` },
      { property: "og:description", content: "Handcrafted textiles and home accessories from Tallentire House." },
      { property: "og:type", content: "product" },
      { name: "twitter:card", content: "summary" },
      ...(match.search.preview ? [{ name: "robots", content: "noindex, nofollow" }] : []),
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(productsQueryOptions),
  component: ProductPage,
});
function ProductPage() {
  const { slug } = Route.useParams();
  const { preview = false } = Route.useSearch();
  const { isAdmin, loading, user } = useAuth();
  const fetchPreview = useServerFn(adminPreviewProduct);
  const previewQuery = useQuery({
    queryKey: ["admin-product-preview", user?.id, slug],
    queryFn: () => fetchPreview({ data: { slug } }),
    enabled: preview && isAdmin && !loading,
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
  const publicProduct = useProduct(slug);
  const product = preview ? (isAdmin ? previewQuery.data : undefined) : publicProduct;

  if (preview && (loading || (isAdmin && previewQuery.isPending))) {
    return <p className="mx-auto max-w-3xl px-6 py-32 text-center" role="status">Loading product preview…</p>;
  }

  if (preview && (!isAdmin || previewQuery.isError)) {
    return <div className="mx-auto max-w-3xl px-6 py-32 text-center">
      <h1 className="font-display text-3xl">Product preview unavailable</h1>
      <p className="mt-4">{!isAdmin ? "Sign in with your admin account to preview this product." : "Could not load the preview. Please try again from Products."}</p>
    </div>;
  }

  if (!product) {
    return (
      <div className="mx-auto max-w-3xl px-6 py-32 text-center">
        <p className="eyebrow text-foreground/60">404</p>
        <h1 className="mt-4 font-display text-4xl">We can't find that piece</h1>
        <Link to="/shop" className="mt-6 inline-block eyebrow border-b border-foreground pb-0.5">Back to the shop</Link>
      </div>
    );
  }

  return <ProductView key={product.slug} product={product} preview={preview} />;
}
