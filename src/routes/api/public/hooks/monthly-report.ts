import { createFileRoute } from "@tanstack/react-router";

// Scheduled on the 1st of each month: emails the owner last month's summary.
export const Route = createFileRoute("/api/public/hooks/monthly-report")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { loadReport } = await import("@/lib/reports.server");
          const { previousMonth } = await import("@/lib/reports");
          const { sendTemplateEmail } = await import("@/lib/email-templates/send-email");
          const { from, to } = previousMonth();
          const r = await loadReport(supabaseAdmin as never, from, to, "all");
          const f = (n: number) => `LKR ${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          const u = (n: number) => `USD ${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          const period = new Date(`${from}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
          const p = r.profitAndLoss;
          const rows = [
            { label: "Shop net sales after refunds", value: f(p.netSales) },
            { label: "Till sales", value: String(r.summary.sales) },

            { label: "Refunds", value: f(r.summary.refunds) },
            { label: "VAT on cash", value: f(r.vat.cash) },
            { label: "VAT on card", value: f(r.vat.card) },
            { label: "VAT on bank transfer", value: f(r.vat.bank_transfer) },
            { label: "Card fees", value: f(p.cardFees) },
            { label: "Cost of goods", value: f(p.cogs) },
            { label: "Shop gross profit", value: `${f(p.grossProfit)} (${p.margin}%)`, strong: true },
            { label: "Website orders (UAE, no VAT)", value: `${r.website.orders} (${u(r.website.salesUsd)})` },
            { label: "Website gross profit", value: u(r.website.grossProfitUsd), strong: true },
            { label: "Website sales this financial year", value: `${u(r.website.uaeVat.totalUsd)} of ${u(r.website.uaeVat.thresholdUsd)} UAE VAT threshold` },
          ];
          const note = p.missingCost.length ? `${p.missingCost.length} products sold have no cost price, so the profit shown is too high.` : "";
          const link = `https://tallentirehouse.com/admin/reports?from=${from}&to=${to}&source=all`;
          await sendTemplateEmail("monthly-report", "", { templateData: { period, rows, note, link }, idempotencyKey: `monthly-report-${from}` });
          return Response.json({ ok: true, period: from });
        } catch (e) {
          console.error("monthly report failed", e);
          return Response.json({ ok: false }, { status: 500 });
        }
      },
    },
  },
});
