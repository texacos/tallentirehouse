import { RoleEyebrow } from "@/components/admin/RoleEyebrow";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { ReceiptDesigner } from "@/components/admin/printing/ReceiptDesigner";
import { LabelDesigner } from "@/components/admin/printing/LabelDesigner";
import { LabelPrint } from "@/components/admin/printing/LabelPrint";

const TABS = [
  { id: "receipt", label: "Receipt design" },
  { id: "label", label: "Label design" },
  { id: "print", label: "Print labels" },
] as const;
type Tab = (typeof TABS)[number]["id"];

export const Route = createFileRoute("/admin/printing")({
  validateSearch: (s: Record<string, unknown>): { tab?: Tab; skus?: string } => {
    const t = s["tab"];
    const skus = typeof s["skus"] === "string" ? s["skus"].slice(0, 4000) : "";
    return { ...(t === "label" || t === "print" || t === "receipt" ? { tab: t } : {}), ...(skus ? { skus } : {}) };
  },
  head: () => ({ meta: [
    { title: "Printing — Admin — Tallentire House" },
    { name: "description", content: "Manage Tallentire House till receipt designs and select products for price label printing." },
    { property: "og:title", content: "Printing — Admin — Tallentire House" },
    { property: "og:description", content: "Manage receipt designs, price labels and product print lists for Tallentire House." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex" },
  ] }),
  component: PrintingAdmin,
});

function PrintingAdmin() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const { tab, skus } = Route.useSearch();
  useEffect(() => { if (!loading && !user) navigate({ to: "/login" }); }, [loading, user, navigate]);
  const manager = useQuery({
    queryKey: ["print", "is-manager", user?.id],
    enabled: Boolean(user && !isAdmin),
    queryFn: async () => {
      const { data } = await supabase.from("user_roles").select("role").eq("user_id", user!.id).eq("role", "manager").maybeSingle();
      return Boolean(data);
    },
  });
  if (loading) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">Loading…</div>;
  const canPrint = isAdmin || manager.data === true;
  if (!canPrint) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">{manager.isLoading ? "Loading…" : "You need admin or manager access to view this page."}</div>;
  const tabs = isAdmin ? TABS : TABS.filter((t) => t.id === "print");
  const active: Tab = isAdmin ? (tab ?? "receipt") : "print";

  return (
    <div className={cn("mx-auto max-w-7xl px-6 lg:px-10", active === "print" ? "flex flex-col pt-6 pb-2" : "py-14")}>
      <p className="eyebrow text-foreground/60"><RoleEyebrow /></p>
      <h1 className={cn("font-display text-4xl md:text-5xl", active === "print" ? "mt-2" : "mt-3")}>Printing</h1>
      {active !== "print" && <p className="mt-3 max-w-xl text-sm text-muted-foreground">Design the till receipt and the price labels, then pick products and print their labels.</p>}
      <nav aria-label="Printing sections" className={cn("flex shrink-0 flex-wrap gap-1 border-b", active === "print" ? "mt-4" : "mt-8")}>
        {tabs.map((t) => (
          <Link key={t.id} to="/admin/printing" search={{ tab: t.id }}
            className={cn("-mb-px border-b-2 px-4 py-2 text-sm", active === t.id ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      <div className={active === "print" ? "mt-5 min-h-0 flex-1" : "mt-8"}>
        {active === "receipt" && <ReceiptDesigner />}
        {active === "label" && <LabelDesigner />}
        {active === "print" && <LabelPrint {...(skus ? { initialSkus: skus.split(",").filter(Boolean).slice(0, 200) } : {})} />}
      </div>
    </div>
  );
}
