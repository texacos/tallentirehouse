import { RoleEyebrow } from "@/components/admin/RoleEyebrow";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { TemplateManager } from "@/components/admin/products/variants/VariantTemplates";

export const Route = createFileRoute("/admin/variant-templates")({
  head: () => ({
    meta: [
      { title: "Variant templates — Admin — Tallentire House" },
      { name: "description", content: "Reusable variant sets and SKU abbreviations for Tallentire House products." },
      { property: "og:title", content: "Variant templates — Admin — Tallentire House" },
      { property: "og:description", content: "Reusable variant sets and SKU abbreviations for Tallentire House products." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: VariantTemplatesAdmin,
});

function VariantTemplatesAdmin() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [loading, user, navigate]);

  if (loading) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">Loading…</div>;
  if (!isAdmin)
    return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">You need admin access to view this page.</div>;

  return (
    <div className="mx-auto max-w-5xl px-6 py-14 lg:px-10">
      <p className="eyebrow text-foreground/60"><RoleEyebrow /></p>
      <h1 className="mt-3 font-display text-4xl md:text-5xl">Variant templates</h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">
        Reusable sets of sizes, prices and weights for new products. Applying a template adds unsaved
        variants to a product; editing a template never changes products that already exist.
      </p>
      <div className="mt-8"><TemplateManager /></div>
    </div>
  );
}
