import { RoleEyebrow } from "@/components/admin/RoleEyebrow";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { GarmentStylesEditor } from "@/components/admin/styles/GarmentStylesEditor";

export const Route = createFileRoute("/admin/styles")({
  head: () => ({
    meta: [
      { title: "Garment styles — Admin — Tallentire House" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StylesAdmin,
});

function StylesAdmin() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !user) navigate({ to: "/login" });
  }, [loading, user, navigate]);

  if (loading) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">Loading…</div>;
  if (!isAdmin)
    return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">You need admin access to view this page.</div>;

  return (
    <div className="mx-auto max-w-5xl px-6 lg:px-10 py-14">
      <p className="eyebrow text-foreground/60"><RoleEyebrow /></p>
      <h1 className="mt-3 font-display text-4xl md:text-5xl">Garment styles</h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">
        Each style gets its own page on the website listing every product of that style. Hidden
        styles, and styles with no products for sale, are not shown to visitors.
      </p>
      <GarmentStylesEditor />
    </div>
  );
}
