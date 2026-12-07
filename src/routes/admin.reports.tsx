import { RoleEyebrow } from "@/components/admin/RoleEyebrow";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { fallback, zodValidator } from "@tanstack/zod-adapter";
import { z } from "zod";
import { Download } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminReport } from "@/lib/reports.functions";
import { paymentLabel, previousMonth, type Report } from "@/lib/reports";
import { formatAmountNumber } from "@/lib/money-input";

const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const search = z.object({
  from: fallback(z.string(), "").default(""),
  to: fallback(z.string(), "").default(""),
  source: fallback(z.string(), "all").default("all"),
});

export const Route = createFileRoute("/admin/reports")({
  validateSearch: zodValidator(search),
  head: () => ({ meta: [{ title: "Reports — Admin — Tallentire House" }, { name: "robots", content: "noindex" }] }),
  component: ReportsAdmin,
});

function ReportsAdmin() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (!loading && !user) navigate({ to: "/login" }); }, [loading, user, navigate]);
  if (loading) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">Loading…</div>;
  if (!isAdmin) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">You need admin access to view this page.</div>;
  return <ReportsBody />;
}

const lkr = (n: number) => `LKR ${formatAmountNumber(n)}`;
const qtyFmt = (n: number, unit: string) => (unit === "metre" ? `${n.toLocaleString("en-GB", { maximumFractionDigits: 2 })} m` : n.toLocaleString("en-GB"));

function presets() {
  const t = today(), [y, m] = t.split("-").map(Number) as [number, number];
  const monday = new Date(`${t}T00:00:00Z`); monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const last = previousMonth();
  return [
    { label: "Today", from: t, to: t },
    { label: "This week", from: monday.toISOString().slice(0, 10), to: t },
    { label: "This month", from: `${y}-${String(m).padStart(2, "0")}-01`, to: t },
    { label: "Last month", from: last.from, to: last.to },
    { label: "This year", from: `${y}-01-01`, to: t },
  ];
}

function ReportsBody() {
  const s = Route.useSearch();
  const navigate = Route.useNavigate();
  const ps = presets();
  const from = s.from || ps[2]!.from, to = s.to || ps[2]!.to;
  const source = (["all", "till", "website"].includes(s.source) ? s.source : "all") as "all" | "till" | "website";
  const fn = useServerFn(adminReport);
  const q = useQuery({ queryKey: ["admin", "report", from, to, source], queryFn: () => fn({ data: { from, to, source } }), enabled: from <= to });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<{ from: string; to: string; source: string }>) => navigate({ to: ".", search: (prev) => ({ ...prev, from, to, ...patch }) });
  const r = q.data as Report | undefined;

  return (
    <div className="mx-auto max-w-6xl px-6 lg:px-10 py-14">
      <p className="eyebrow text-foreground/60"><RoleEyebrow /></p>
      <h1 className="mt-3 font-display text-4xl md:text-5xl">Reports</h1>
      <div className="mt-8 flex flex-wrap items-end gap-2">
        {ps.map((p) => (
          <Button key={p.label} size="sm" variant={p.from === from && p.to === to ? "default" : "outline"} onClick={() => set({ from: p.from, to: p.to })}>{p.label}</Button>
        ))}
        <label className="text-xs text-muted-foreground">From<Input type="date" value={from} onChange={(e) => e.target.value && set({ from: e.target.value })} className="h-9 w-40" /></label>
        <label className="text-xs text-muted-foreground">To<Input type="date" value={to} onChange={(e) => e.target.value && set({ to: e.target.value })} className="h-9 w-40" /></label>
        <div className="flex gap-1">
          {([["all", "Till and website"], ["till", "Shop till"], ["website", "Website"]] as const).map(([v, l]) => (
            <Button key={v} size="sm" variant={source === v ? "default" : "outline"} onClick={() => set({ source: v })}>{l}</Button>
          ))}
        </div>
        <Button size="sm" variant="outline" className="ml-auto" disabled={!r || busy} onClick={async () => {
          if (!r) return; setBusy(true);
          try { const { downloadReportExcel } = await import("@/lib/reports-excel"); await downloadReportExcel(r, from, to, source); } finally { setBusy(false); }
        }}><Download className="mr-2 h-4 w-4" />Download Excel</Button>
      </div>
      {from > to ? <p className="mt-10 text-sm text-destructive">The start date must be before the end date.</p>
        : q.isLoading ? <p className="mt-10 text-sm">Loading…</p>
        : q.isError || !r ? <p className="mt-10 text-sm text-destructive">Could not load the report.</p>
        : <ReportView r={r} source={source} />}
    </div>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <section className="rounded-md border border-border p-5"><h2 className="font-display text-xl">{title}</h2><div className="mt-4">{children}</div></section>;
}
function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return <div className={`flex justify-between gap-4 py-1 text-sm ${strong ? "border-t border-border pt-2 font-medium" : ""}`}><span className="text-muted-foreground">{label}</span><span className="tabular-nums">{value}</span></div>;
}
function Table({ head, rows }: { head: string[]; rows: (string | ReactNode)[][] }) {
  return (
    <div className="overflow-x-auto"><table className="w-full text-sm">
      <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground"><tr>{head.map((h, i) => <th key={h} className={`py-2 pr-4 ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
      <tbody>{rows.length === 0 ? <tr><td className="py-3 text-muted-foreground" colSpan={head.length}>Nothing in this period.</td></tr>
        : rows.map((row, i) => <tr key={i} className="border-t border-border">{row.map((c, j) => <td key={j} className={`py-2 pr-4 ${j ? "text-right tabular-nums" : ""}`}>{c}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

function ReportView({ r, source }: { r: Report; source: "all" | "till" | "website" }) {
  const s = r.summary, p = r.profitAndLoss;
  const maxDay = Math.max(1, ...r.byDay.map((d) => d.total));
  return (
    <div className="mt-10 grid gap-6 lg:grid-cols-2">
      {r.missingRates.length > 0 && <p role="alert" className="lg:col-span-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">No saved exchange rate for {r.missingRates.join(", ")}, so those amounts are left out of the LKR totals.</p>}
      {source === "website" ? <WebsiteCard w={r.website} /> : <>
      <Card title="Shop sales (Sri Lanka)">
        <Line label="Gross sales" value={lkr(s.gross)} />
        <Line label="Discounts" value={lkr(-s.discounts)} />
        <Line label="Net sales" value={lkr(s.net)} strong />
        <Line label="Refunds" value={lkr(-s.refunds)} />
        <Line label="Net after refunds" value={lkr(s.netAfterRefunds)} strong />
        <Line label="VAT recorded" value={lkr(s.vat)} />
        <Line label="Card fees (3.25%)" value={lkr(s.cardFees)} />
        <Line label="Till sales" value={String(s.sales)} />
      </Card>
      <Card title="Shop profit and loss">
        <Line label="Net sales after refunds" value={lkr(p.netSales)} />
        <Line label="less VAT" value={lkr(-p.vat)} />
        <Line label="Revenue without VAT" value={lkr(p.revenueExVat)} strong />
        <Line label="less card fees" value={lkr(-p.cardFees)} />
        <Line label="less cost of goods" value={lkr(-p.cogs)} />
        <Line label="Gross profit" value={lkr(p.grossProfit)} strong />
        <Line label="Margin" value={`${p.margin.toLocaleString("en-GB")}%`} />
        {p.missingCost.length > 0 && <p className="mt-3 text-xs text-destructive">No cost price for {p.missingCost.length} product{p.missingCost.length === 1 ? "" : "s"}, so the profit is too high: {p.missingCost.slice(0, 8).join(", ")}{p.missingCost.length > 8 ? "…" : ""}</p>}
      </Card>
      {source === "all" && <WebsiteCard w={r.website} />}
      <Card title="Shop VAT by payment type">
        <Line label="Cash (VAT invoice requested)" value={lkr(r.vat.cash)} />
        <Line label="Card (after bank fee)" value={lkr(r.vat.card)} />
        <Line label="Bank transfer" value={lkr(r.vat.bank_transfer)} />
        <Line label="Total VAT on sales" value={lkr(r.vat.cash + r.vat.card + r.vat.bank_transfer)} strong />
        {r.vouchers.sold.vat > 0 && <Line label="VAT on gift vouchers sold" value={lkr(r.vouchers.sold.vat)} />}
      </Card>
      <Card title="By payment type">
        <Table head={["Payment", "Amount", "Value"]} rows={r.payments.map((x) => [paymentLabel(x.method), `${x.currency} ${formatAmountNumber(x.amount)}`, lkr(x.lkr)])} />
      </Card>
      <div className="lg:col-span-2"><Card title="By product">
        <Table head={["Product", "Category", "Quantity", "Net sales", "Cost", "Profit"]} rows={r.byProduct.slice(0, 100).map((x) => [x.name, x.category, qtyFmt(x.qty, x.unit), lkr(x.net), x.missingCost ? "No cost price" : lkr(x.cost), x.missingCost ? "—" : lkr(x.net - x.cost)])} />
        {r.byProduct.length > 100 && <p className="mt-2 text-xs text-muted-foreground">Showing the top 100. The Excel file lists all {r.byProduct.length}.</p>}
      </Card></div>
      <Card title="By category">
        <Table head={["Category", "Net sales", "Cost"]} rows={r.byCategory.map((x) => [x.category, lkr(x.net), x.missingCost ? `${lkr(x.cost)}*` : lkr(x.cost)])} />
        {r.byCategory.some((x) => x.missingCost) && <p className="mt-2 text-xs text-muted-foreground">* some products have no cost price</p>}
      </Card>
      <Card title="By staff member">
        <Table head={["Staff", "Sales", "Total"]} rows={r.byStaff.map((x) => [x.name, String(x.sales), lkr(x.total)])} />
      </Card>
      <div className="lg:col-span-2"><Card title="By day">
        <Table head={["Date", "", "Till sales", "Total", "Refunds", "Closing"]} rows={r.byDay.map((d) => {
          const cash = Object.entries(d.differences?.cash ?? {}).filter(([, v]) => v).map(([c, v]) => `${c} ${formatAmountNumber(v)}`);
          if (d.differences?.card_lkr) cash.push(`Card LKR ${formatAmountNumber(d.differences.card_lkr)}`);
          return [
            new Date(`${d.date}T00:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }),
            <div key="bar" className="ml-auto h-2 w-32 rounded bg-muted"><div className="h-2 rounded bg-foreground/70" style={{ width: `${(d.total / maxDay) * 100}%` }} /></div>,
            String(d.sales), lkr(d.total), d.refunds ? lkr(-d.refunds) : "—",
            d.tillDayId ? <Link key="l" to="/admin/closings" className="underline">{cash.length ? `Difference ${cash.join(", ")}` : "Balanced"}</Link> : "—",
          ];
        })} />
      </Card></div>
      <Card title="Gift vouchers">
        <Line label="Sold in this period" value={lkr(r.vouchers.sold.lkr)} />
        <Line label="Balance still to be redeemed (all time)" value={lkr(r.vouchers.outstandingLkr)} strong />
      </Card>
      <Card title="Store credit">
        <Line label="Issued in this period" value={lkr(r.credit.issuedLkr)} />
        <Line label="Spent in this period" value={lkr(r.credit.spentLkr)} />
        <Line label="Balance still owed (all time)" value={lkr(r.credit.outstandingLkr)} strong />
      </Card>
      </>}
    </div>
  );
}

function WebsiteCard({ w }: { w: Report["website"] }) {
  const usd = (n: number) => `USD ${formatAmountNumber(n)}`;
  const u = w.uaeVat, pct = Math.min(100, (u.totalUsd / u.thresholdUsd) * 100);
  return (
    <div className="lg:col-span-2"><Card title="Website sales (UAE company)">
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <Line label="Paid orders" value={String(w.orders)} />
          <Line label="Sales incl. shipping" value={usd(w.salesUsd)} />
          <Line label="of which shipping" value={usd(w.shippingUsd)} />
          <Line label="VAT (not charged in the UAE)" value={usd(0)} />
          <Line label="less cost of goods" value={usd(-w.cogsUsd)} />
          <Line label="Gross profit" value={usd(w.grossProfitUsd)} strong />
          <Line label="Margin" value={`${w.margin.toLocaleString("en-GB")}%`} />
          {w.missingCost.length > 0 && <p className="mt-3 text-xs text-destructive">No cost price for {w.missingCost.length} product{w.missingCost.length === 1 ? "" : "s"}, so the profit is too high.</p>}
        </div>
        <div>
          <p className="text-sm font-medium">UAE VAT registration threshold</p>
          <p className="mt-1 text-xs text-muted-foreground">Website sales in the UAE financial year (1 January to the end of this period), against AED 375,000 (about {usd(u.thresholdUsd)}).</p>
          <div className="mt-3 h-2 rounded bg-muted"><div className={`h-2 rounded ${u.crossed ? "bg-destructive" : "bg-foreground/70"}`} style={{ width: `${pct}%` }} /></div>
          <Line label="This financial year" value={usd(u.totalUsd)} />
          {u.crossed ? <p role="alert" className="mt-2 text-sm text-destructive">Threshold passed: VAT registration for the UAE company is now required.</p>
            : <Line label="Left before registration is required" value={usd(u.remainingUsd)} />}
        </div>
      </div>
    </Card></div>
  );
}
