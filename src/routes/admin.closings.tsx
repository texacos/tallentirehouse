import { RoleEyebrow } from "@/components/admin/RoleEyebrow";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { adminTillDayReport, adminTillDays } from "@/lib/till.functions";
import { dayCurrencies, type CurrencyAmounts } from "@/lib/till-day";
import { DayReportView, dayMoney } from "@/components/till/DayReport";
import { printSlip } from "@/components/till/print-slip";

export const Route = createFileRoute("/admin/closings")({
  head: () => ({ meta: [{ title: "Daily closings — Admin — Tallentire House" }, { name: "robots", content: "noindex" }] }),
  component: ClosingsAdmin,
});

function ClosingsAdmin() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (!loading && !user) navigate({ to: "/login" }); }, [loading, user, navigate]);
  if (loading) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">Loading…</div>;
  if (!isAdmin) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">You need admin access to view this page.</div>;
  return <ClosingsBody />;
}

type DayRow = {
  id: string; status: string; opened_at: string; closed_at: string | null; opened_by_name: string; closed_by_name: string;
  approver_name: string; note: string; card_terminal_total: number | null;
  differences: { cash?: CurrencyAmounts; card_lkr?: number | null };
};
const when = (s: string | null) => (s ? new Date(s).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—");

function ClosingsBody() {
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const list = useServerFn(adminTillDays), reportFn = useServerFn(adminTillDayReport);
  const q = useQuery({ queryKey: ["admin", "till-days", page], queryFn: () => list({ data: { page } }) });
  const report = useQuery({ queryKey: ["admin", "till-day", openId], queryFn: () => reportFn({ data: { id: openId! } }), enabled: Boolean(openId) });
  const rows = (q.data?.days ?? []) as unknown as DayRow[];
  const staleOpen = rows.some((d) => d.status === "open" && new Date(d.opened_at).toDateString() !== new Date().toDateString());

  return (
    <div className="mx-auto max-w-5xl px-6 lg:px-10 py-14">
      <p className="eyebrow text-foreground/60"><RoleEyebrow /></p>
      <h1 className="mt-3 font-display text-4xl md:text-5xl">Daily closings</h1>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">Staff open and close each day at the Shop till. Look back over any day here and reprint its report.</p>
      {staleOpen && <p role="alert" className="mt-6 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">A till day from an earlier date is still open. It was not closed at the end of that day.</p>}
      {q.isLoading ? <p className="mt-10 text-sm">Loading…</p> : q.isError ? <p className="mt-10 text-sm text-destructive">Could not load the daily closings.</p> : rows.length === 0 ? <p className="mt-10 text-sm text-muted-foreground">No till days yet.</p> : (
        <div className="mt-10 divide-y border-y">
          {rows.map((d) => {
            const cash = d.differences?.cash ?? {};
            const diffs = dayCurrencies(cash).filter((c) => (cash[c] ?? 0) !== 0).map((c) => dayMoney(cash[c] ?? 0, c));
            const card = d.differences?.card_lkr;
            if (card) diffs.push(`Card ${dayMoney(card, "LKR")}`);
            return (
              <button key={d.id} type="button" onClick={() => setOpenId(d.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-3 py-4 text-left hover:bg-muted/40 sm:flex sm:items-center">
                <div className="min-w-0 sm:flex-1">
                  <p className="font-medium">{new Date(d.opened_at).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })}</p>
                  <p className="truncate text-xs text-muted-foreground">Opened {when(d.opened_at)} by {d.opened_by_name}{d.closed_at ? ` · Closed ${when(d.closed_at)} by ${d.closed_by_name}` : ""}{d.approver_name ? ` · Approved by ${d.approver_name}` : ""}</p>
                </div>
                <div className="shrink-0 text-right text-sm">
                  <Badge variant={d.status === "open" ? "secondary" : "outline"}>{d.status === "open" ? "Open" : "Closed"}</Badge>
                  {d.status === "closed" && <p className={`mt-1 text-xs ${diffs.length ? "text-destructive" : "text-muted-foreground"}`}>{diffs.length ? `Difference ${diffs.join(" · ")}` : "Balanced"}</p>}
                </div>
              </button>
            );
          })}
        </div>
      )}
      {(q.data?.total ?? 0) > 50 && (
        <div className="mt-6 flex gap-2">
          <Button variant="outline" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Newer</Button>
          <Button variant="outline" disabled={(page + 1) * 50 >= (q.data?.total ?? 0)} onClick={() => setPage((p) => p + 1)}>Older</Button>
        </div>
      )}
      <Dialog open={Boolean(openId)} onOpenChange={(o) => !o && setOpenId(null)}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogTitle>Day report</DialogTitle>
          {report.isLoading ? <p className="text-sm">Loading…</p> : report.data ? (
            <>
              <DayReportView report={report.data} id="admin-day-report" />
              <Button variant="outline" onClick={() => printSlip("admin-day-report")}>Print</Button>
            </>
          ) : <p className="text-sm text-destructive">Could not load this day.</p>}
        </DialogContent>
      </Dialog>
    </div>
  );
}
