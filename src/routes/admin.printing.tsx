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
  validateSearch: (s: Record<string, unknown>): { tab?: Tab } => {
    const t = s["tab"];
    return t === "label" || t === "print" || t === "receipt" ? { tab: t } : {};
  },
  head: () => ({ meta: [{ title: "Printing — Admin — Tallentire House" }, { name: "robots", content: "noindex" }] }),
  component: PrintingAdmin,
});

function PrintingAdmin() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  const { tab } = Route.useSearch();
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
    <div className="mx-auto max-w-7xl px-6 lg:px-10 py-14">
      <p className="eyebrow text-foreground/60">Admin</p>
      <h1 className="mt-3 font-display text-4xl md:text-5xl">Printing</h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">Design the till receipt and the price labels, then pick products and print their labels.</p>
      <nav aria-label="Printing sections" className="mt-8 flex flex-wrap gap-1 border-b">
        {tabs.map((t) => (
          <Link key={t.id} to="/admin/printing" search={{ tab: t.id }}
            className={cn("-mb-px border-b-2 px-4 py-2 text-sm", active === t.id ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      <div className="mt-8">
        {active === "receipt" && <ReceiptDesigner />}
        {active === "label" && <LabelDesigner />}
        {active === "print" && <LabelPrint />}
      </div>
    </div>
  );
}
