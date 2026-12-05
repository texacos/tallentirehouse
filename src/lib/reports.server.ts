import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { buildReport, rangeBounds, type ReportInput } from "./reports";

type Db = SupabaseClient<Database>;
type Source = "all" | "till" | "website";

// Reads every row in pages of 1,000 so long ranges are not cut short.
async function all<T>(q: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await q(from, from + 999);
    if (error) throw new Error("Could not load report data.");
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

export async function loadReport(db: Db, from: string, to: string, source: Source) {
  const { start, end } = rangeBounds(from, to);
  const till = source !== "website", web = source !== "till";
  const none = async () => [] as never[];
  const [sales, refunds, voucherSales, orders, days, rates, vouchersIssued, vouchersOpen, credits] = await Promise.all([
    till ? all<ReportInput["sales"][number]>((a, b) => db.from("till_sales").select("id,receipt_no,created_at,staff_name,currency,total,discount_total,card_fee,vat_amount,payment_method,payments,lines,till_day_id").gte("created_at", start).lt("created_at", end).order("created_at").range(a, b)) : none(),
    till ? all<ReportInput["refunds"][number]>((a, b) => db.from("till_refunds").select("id,created_at,method,currency,total,card_fee,vat_amount,restock,lines").gte("created_at", start).lt("created_at", end).order("created_at").range(a, b)) : none(),
    till ? all<ReportInput["voucherSales"][number]>((a, b) => db.from("till_voucher_sales").select("id,created_at,amount_lkr,currency,payment_method,payments,card_fee,vat_amount").gte("created_at", start).lt("created_at", end).order("created_at").range(a, b)) : none(),
    web ? all<ReportInput["orders"][number]>((a, b) => db.from("orders").select("id,order_number,paid_at,created_at,currency,total,shipping_amount,items").eq("status", "paid").eq("is_test", false).gte("paid_at", start).lt("paid_at", end).order("paid_at").range(a, b)) : none(),
    till ? all<ReportInput["days"][number]>((a, b) => db.from("till_days").select("id,opened_at,status,differences").gte("opened_at", start).lt("opened_at", end).order("opened_at").range(a, b)) : none(),
    db.from("currency_rates").select("quote,rate").eq("base", "USD").order("rate_date", { ascending: false }).limit(500),
    db.from("gift_vouchers").select("amount_lkr").gte("created_at", start).lt("created_at", end).limit(10000),
    db.from("gift_vouchers").select("balance_lkr").gt("balance_lkr", 0).limit(10000),
    all<{ customer_id: string; kind: string; amount: number; balance_after: number; created_at: string }>((a, b) => db.from("credit_movements").select("customer_id,kind,amount,balance_after,created_at").lt("created_at", end).order("created_at").range(a, b)),
  ]);
  if (rates.error || vouchersIssued.error || vouchersOpen.error) throw new Error("Could not load report data.");

  const rateMap: Record<string, number> = { USD: 1 };
  for (const r of rates.data ?? []) if (!(r.quote in rateMap)) rateMap[r.quote] = Number(r.rate);

  // Products referenced by the rows, for names, cost prices and categories.
  const variantIds = new Set<string>(), skus = new Set<string>(), productIds = new Set<string>();
  for (const s of sales) for (const l of s.lines ?? []) { if (l.variantId) variantIds.add(l.variantId); if (l.sku) skus.add(l.sku); }
  for (const r of refunds) for (const l of r.lines ?? []) { if (l.variantId) variantIds.add(l.variantId); if (l.sku) skus.add(l.sku); }
  for (const o of orders) for (const i of o.items ?? []) { if (i.product_id) productIds.add(i.product_id); if (i.sku) skus.add(i.sku); }
  const variantProduct: Record<string, string> = {}, skuProduct: Record<string, string> = {};
  const chunk = <T,>(xs: T[]) => Array.from({ length: Math.ceil(xs.length / 200) }, (_, i) => xs.slice(i * 200, i * 200 + 200));
  for (const ids of chunk([...variantIds])) {
    const { data } = await db.from("product_variants").select("id,product_id,sku").in("id", ids);
    for (const v of data ?? []) { variantProduct[v.id] = v.product_id; productIds.add(v.product_id); }
  }
  for (const list of chunk([...skus])) {
    const { data } = await db.from("product_variants").select("product_id,sku").in("sku", list);
    for (const v of data ?? []) { skuProduct[v.sku] = v.product_id; productIds.add(v.product_id); }
  }
  const [{ data: cats }] = await Promise.all([db.from("categories").select("slug,label").limit(1000)]);
  const catLabel = new Map((cats ?? []).map((c) => [c.slug, c.label]));
  const products: ReportInput["products"] = {};
  for (const ids of chunk([...productIds])) {
    const { data } = await db.from("products").select("id,name,cost_price,categories").in("id", ids);
    for (const p of data ?? []) {
      const slugs = (p.categories ?? []) as string[];
      products[p.id] = { name: p.name, costUsd: p.cost_price == null ? null : Number(p.cost_price), category: catLabel.get(slugs[slugs.length - 1] ?? "") ?? "Uncategorised" };
    }
  }

  // Store credit: issued and spent within the range; outstanding = each customer's latest balance.
  const latest = new Map<string, number>();
  let issued = 0, spent = 0;
  for (const c of credits) {
    latest.set(c.customer_id, Number(c.balance_after));
    if (c.created_at >= start) { if (Number(c.amount) > 0) issued += Number(c.amount); else spent -= Number(c.amount); }
  }
  return buildReport({
    sales, refunds, voucherSales, orders, days, products, variantProduct, skuProduct, rates: rateMap,
    vouchers: {
      issuedLkr: (vouchersIssued.data ?? []).reduce((a, v) => a + Number(v.amount_lkr), 0),
      outstandingLkr: (vouchersOpen.data ?? []).reduce((a, v) => a + Number(v.balance_lkr), 0),
    },
    credit: { issuedLkr: issued, spentLkr: spent, outstandingLkr: [...latest.values()].reduce((a, b) => a + b, 0) },
  });
}
