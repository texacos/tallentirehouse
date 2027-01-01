import { RoleEyebrow } from "@/components/admin/RoleEyebrow";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { CategoryEditor } from "@/components/admin/CategoryEditor";

export const Route = createFileRoute("/admin/categories")({
  validateSearch:(s:Record<string,unknown>):{category?:string}=>typeof s["category"]==="string"?{category:s["category"]}:{},
  head: () => ({
    meta: [
      { title: "Categories — Admin — Tallentire House" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: CategoriesAdmin,
});

function CategoriesAdmin() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const {category:linkedCategory}=Route.useSearch();
  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [loading, user, navigate]);

  if (loading) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">Loading…</div>;
  if (!isAdmin)
    return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">You need admin access to view this page.</div>;

  return (
    <div className="mx-auto max-w-5xl px-6 lg:px-10 py-14">
      <p className="eyebrow text-foreground/60"><RoleEyebrow /></p>
      <h1 className="mt-3 font-display text-4xl md:text-5xl">Categories</h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">
        These groups and categories drive the shop menu, filters and (soon) the till buttons. Hidden
        categories disappear from the shop but keep their products.
      </p>
      <CategoryEditor focusedCategory={linkedCategory}/>
    </div>
  );
}
