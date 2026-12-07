// Pure report maths: shared by the Reports page, the Excel export and the monthly email.
import { CARD_FEE_RATE, VAT_RATE } from "./till-sale";

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type Payment = { method: string; currency: string; amount: number; value: number; code?: string };
export type SaleLine = { sku?: string; name?: string; unit?: string; quantity: number; lineTotal: number; variantId?: string };
export type SaleRow = {
  id: string; receipt_no: string; created_at: string; staff_name: string; currency: string; total: number;
  discount_total: number; card_fee: number; vat_amount: number; payment_method: string; payments: Payment[];
  lines: SaleLine[]; till_day_id: string | null;
};
export type RefundRow = {
  id: string; created_at: string; method: string; currency: string; total: number; card_fee: number; vat_amount: number;
  restock: string; lines: { sku?: string; name?: string; quantity: number; refund?: number; variantId?: string }[];
};
export type VoucherSaleRow = {
  id: string; created_at: string; amount_lkr: number; currency: string; payment_method: string;
  payments: Payment[]; card_fee: number; vat_amount: number;
};
export type OrderRow = {
  id: string; order_number: string; paid_at: string | null; created_at: string; currency: string; total: number;
  shipping_amount: number; items: { sku?: string; product_id?: string; product_name?: string; qty: number; line_total: number }[];
};
export type DayRow = { id: string; opened_at: string; status: string; differences: { cash?: Record<string, number>; card_lkr?: number | null } | null };
export type ProductInfo = { name: string; costUsd: number | null; category: string };
export type ReportInput = {
  sales: SaleRow[]; refunds: RefundRow[]; voucherSales: VoucherSaleRow[]; orders: OrderRow[]; days: DayRow[];
  /** product id → info; variant id / sku → product id */
  products: Record<string, ProductInfo>; variantProduct: Record<string, string>; skuProduct: Record<string, string>;
  /** units per 1 USD (LKR, EUR, …; USD = 1) */
  rates: Record<string, number>;
  vouchers: { issuedLkr: number; outstandingLkr: number };
  credit: { issuedLkr: number; spentLkr: number; outstandingLkr: number };
  /** Paid website sales (USD) from 1 January of the UAE financial year up to the report's end, for the UAE VAT threshold. */
  websiteRolling12Usd?: number;
};

/** Website sales run through the UAE company: no VAT is charged; registration becomes mandatory above AED 375,000 a year. */
export const UAE_VAT_THRESHOLD_USD = 102_000;
export function uaeVatStatus(totalUsd: number) {
  const t = r2(totalUsd);
  return { totalUsd: t, thresholdUsd: UAE_VAT_THRESHOLD_USD, crossed: t > UAE_VAT_THRESHOLD_USD, remainingUsd: r2(Math.max(0, UAE_VAT_THRESHOLD_USD - t)) };
}

/** Converts an amount to USD with the saved USD-based rates; null when a rate is missing. */
export function toUsd(amount: number, currency: string, rates: Record<string, number>): number | null {
  if (currency === "USD") return amount;
  const cur = rates[currency];
  return cur ? r2(amount / cur) : null;
}

/** Converts an amount to LKR with the saved USD-based rates; null when a rate is missing. */
export function toLkr(amount: number, currency: string, rates: Record<string, number>): number | null {
  if (currency === "LKR") return amount;
  const lkr = rates["LKR"], cur = currency === "USD" ? 1 : rates[currency];
  if (!lkr || !cur) return null;
  return r2((amount / cur) * lkr);
}

/** VAT recorded on one sale split by payment type: card after the bank fee, bank transfer in full, cash the remainder. */
export function vatByPayment(total: number, vatAmount: number, payments: Payment[], method: string) {
  const parts = payments.length ? payments : [{ method, currency: "", amount: total, value: total }];
  const sum = (m: string) => parts.filter((p) => p.method === m).reduce((a, p) => a + Number(p.value), 0);
  if (!vatAmount) return { cash: 0, card: 0, bank_transfer: 0 };
  const cardVal = sum("card"), bankVal = sum("bank_transfer");
  const card = r2(((cardVal - cardVal * CARD_FEE_RATE) * VAT_RATE) / (1 + VAT_RATE));
  const bank = r2((bankVal * VAT_RATE) / (1 + VAT_RATE));
  const scale = card + bank > vatAmount ? vatAmount / (card + bank) : 1;
  const c = r2(card * scale), b = r2(bank * scale);
  return { cash: r2(Math.max(0, vatAmount - c - b)), card: c, bank_transfer: b };
}

type Agg = { qty: number; net: number; cost: number; missingCost: boolean; unit: string; name: string; category: string };

export function buildReport(input: ReportInput) {
  const L = (a: number, c: string) => toLkr(a, c, input.rates) ?? 0;
  const lkrRate = input.rates["LKR"] ?? 0;
  const missingRates = new Set<string>();
  const check = (c: string) => { if (toLkr(1, c, input.rates) === null) missingRates.add(c); };

  const summary = { gross: 0, discounts: 0, net: 0, refunds: 0, netAfterRefunds: 0, vat: 0, cardFees: 0, sales: 0, website: 0, websiteOrders: 0 };
  const vat = { cash: 0, card: 0, bank_transfer: 0 };
  const voucherSales = { count: 0, lkr: 0, vat: 0, cardFees: 0 };
  const payments = new Map<string, { method: string; currency: string; amount: number; lkr: number }>();
  const addPay = (method: string, currency: string, amount: number, lkr: number) => {
    const k = `${method}|${currency}`;
    const p = payments.get(k) ?? { method, currency, amount: 0, lkr: 0 };
    p.amount = r2(p.amount + amount); p.lkr = r2(p.lkr + lkr); payments.set(k, p);
  };
  const products = new Map<string, Agg>();
  const staff = new Map<string, { sales: number; total: number }>();
  const days = new Map<string, { date: string; sales: number; total: number; refunds: number; tillDayId: string | null }>();
  const dayKey = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const day = (iso: string) => {
    const k = dayKey(iso);
    const d = days.get(k) ?? { date: k, sales: 0, total: 0, refunds: 0, tillDayId: null };
    days.set(k, d); return d;
  };
  const productOf = (variantId?: string, sku?: string, pid?: string) =>
    pid ?? (variantId && input.variantProduct[variantId]) ?? (sku && input.skuProduct[sku]) ?? "";
  const cogsBy = { till: 0, web: 0 }, missingBy = { till: new Set<string>(), web: new Set<string>() };
  const addLine = (pid: string, name: string, unit: string, qty: number, netLkr: number, src: "till" | "web" = "till") => {
    const info = input.products[pid];
    const key = pid || `name:${name}`;
    const a = products.get(key) ?? { qty: 0, net: 0, cost: 0, missingCost: false, unit, name: info?.name ?? name, category: info?.category ?? "Uncategorised" };
    a.qty = r2(a.qty + qty); a.net = r2(a.net + netLkr);
    if (info?.costUsd != null && lkrRate) { a.cost = r2(a.cost + qty * info.costUsd * lkrRate); cogsBy[src] += qty * info.costUsd; }
    else if (qty > 0) { a.missingCost = true; missingBy[src].add(a.name); }
    products.set(key, a);
  };

  for (const s of input.sales) {
    check(s.currency);
    const total = L(Number(s.total), s.currency), disc = L(Number(s.discount_total), s.currency);
    summary.net += total; summary.discounts += disc; summary.sales += 1;
    summary.vat += L(Number(s.vat_amount), s.currency); summary.cardFees += L(Number(s.card_fee), s.currency);
    const v = vatByPayment(Number(s.total), Number(s.vat_amount), s.payments ?? [], s.payment_method);
    for (const k of ["cash", "card", "bank_transfer"] as const) vat[k] += L(v[k], s.currency);
    const parts = s.payments?.length ? s.payments : [{ method: s.payment_method, currency: s.currency, amount: Number(s.total), value: Number(s.total) }];
    for (const p of parts) addPay(p.method, p.currency, Number(p.amount), L(Number(p.value), s.currency));
    const lineSum = s.lines.reduce((a, l) => a + Number(l.lineTotal), 0);
    const factor = lineSum > 0 ? Number(s.total) / lineSum : 0;
    for (const l of s.lines) addLine(productOf(l.variantId, l.sku), l.name ?? l.sku ?? "Item", l.unit ?? "piece", Number(l.quantity), L(Number(l.lineTotal) * factor, s.currency));
    const st = staff.get(s.staff_name || "—") ?? { sales: 0, total: 0 };
    st.sales += 1; st.total = r2(st.total + total); staff.set(s.staff_name || "—", st);
    const d = day(s.created_at); d.sales += 1; d.total = r2(d.total + total); d.tillDayId ??= s.till_day_id;
  }
  // Website orders belong to the UAE company: kept out of the Shop's sales, VAT and P&L.
  const web = { orders: 0, salesUsd: 0, shippingUsd: 0 };
  for (const o of input.orders) {
    check(o.currency);
    const total = L(Number(o.total), o.currency);
    summary.website += total; summary.websiteOrders += 1;
    web.orders += 1; web.salesUsd += toUsd(Number(o.total), o.currency, input.rates) ?? 0;
    web.shippingUsd += toUsd(Number(o.shipping_amount ?? 0), o.currency, input.rates) ?? 0;
    addPay("website", o.currency, Number(o.total), total);
    for (const it of o.items ?? []) addLine(productOf(undefined, it.sku, it.product_id), it.product_name ?? "Item", "piece", Number(it.qty), L(Number(it.line_total), o.currency), "web");
    const d = day(o.paid_at ?? o.created_at); d.total = r2(d.total + total);
  }
  for (const r of input.refunds) {
    check(r.currency);
    const total = L(Number(r.total), r.currency);
    summary.refunds += total; summary.vat -= L(Number(r.vat_amount), r.currency); summary.cardFees -= L(Number(r.card_fee), r.currency);
    if (r.method in vat) vat[r.method as keyof typeof vat] -= L(Number(r.vat_amount), r.currency);
    addPay(`refund_${r.method}`, r.currency, -Number(r.total), -total);
    for (const l of r.lines ?? []) {
      const pid = productOf(l.variantId, l.sku);
      // Units returned to stock give their cost back; units not put back stay a cost.
      addLine(pid, l.name ?? "Item", "piece", r.restock === "none" ? 0 : -Number(l.quantity), -L(Number(l.refund ?? 0), r.currency));
    }
    day(r.created_at).refunds = r2(day(r.created_at).refunds + total);
  }
  for (const v of input.voucherSales) {
    const parts = v.payments?.length ? v.payments : [{ method: v.payment_method, currency: v.currency, amount: Number(v.amount_lkr), value: Number(v.amount_lkr) }];
    for (const p of parts) addPay(`voucher_sale_${p.method}`, p.currency, Number(p.amount), Number(p.value));
    // Vouchers are money owed, not sales: their VAT and fees are reported on their own line.
    voucherSales.count += 1; voucherSales.lkr = r2(voucherSales.lkr + Number(v.amount_lkr));
    voucherSales.vat = r2(voucherSales.vat + Number(v.vat_amount)); voucherSales.cardFees = r2(voucherSales.cardFees + Number(v.card_fee));
  }
  for (const d of input.days) { const x = day(d.opened_at); x.tillDayId = d.id; }

  summary.gross = summary.net + summary.discounts;
  summary.netAfterRefunds = summary.net - summary.refunds;
  for (const k of Object.keys(summary) as (keyof typeof summary)[]) if (k !== "sales" && k !== "websiteOrders") summary[k] = r2(summary[k]);
  for (const k of Object.keys(vat) as (keyof typeof vat)[]) vat[k] = r2(vat[k]);

  const byProduct = [...products.values()].filter((p) => p.qty !== 0 || p.net !== 0).sort((a, b) => b.net - a.net);
  const cats = new Map<string, { category: string; qty: number; net: number; cost: number; missingCost: boolean }>();
  for (const p of byProduct) {
    const c = cats.get(p.category) ?? { category: p.category, qty: 0, net: 0, cost: 0, missingCost: false };
    c.qty = r2(c.qty + p.qty); c.net = r2(c.net + p.net); c.cost = r2(c.cost + p.cost); c.missingCost ||= p.missingCost;
    cats.set(p.category, c);
  }
  const cogs = r2(cogsBy.till * lkrRate);
  const revenueExVat = r2(summary.netAfterRefunds - summary.vat);
  const grossProfit = r2(revenueExVat - summary.cardFees - cogs);
  const profitAndLoss = {
    netSales: summary.netAfterRefunds, vat: summary.vat, cardFees: summary.cardFees, revenueExVat, cogs, grossProfit,
    margin: revenueExVat > 0 ? r2((grossProfit / revenueExVat) * 100) : 0,
    missingCost: [...missingBy.till],
  };
  const webCogs = r2(cogsBy.web), webSales = r2(web.salesUsd), webProfit = r2(webSales - webCogs);
  const website = {
    orders: web.orders, salesUsd: webSales, shippingUsd: r2(web.shippingUsd), vatUsd: 0, cogsUsd: webCogs, grossProfitUsd: webProfit,
    margin: webSales > 0 ? r2((webProfit / webSales) * 100) : 0, missingCost: [...missingBy.web],
    uaeVat: uaeVatStatus(input.websiteRolling12Usd ?? webSales),
  };
  const dayDiffs = new Map(input.days.map((d) => [d.id, d.differences]));
  return {
    summary, vat, profitAndLoss, website,
    payments: [...payments.values()].sort((a, b) => a.method.localeCompare(b.method) || a.currency.localeCompare(b.currency)),
    byProduct,
    byCategory: [...cats.values()].sort((a, b) => b.net - a.net),
    byStaff: [...staff.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.total - a.total),
    byDay: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)).map((d) => ({ ...d, differences: d.tillDayId ? (dayDiffs.get(d.tillDayId) ?? null) : null })),
    vouchers: { ...input.vouchers, sold: voucherSales }, credit: input.credit,
    missingRates: [...missingRates],
  };
}
export type Report = ReturnType<typeof buildReport>;

export const PAYMENT_LABELS: Record<string, string> = {
  cash: "Cash", card: "Card", bank_transfer: "Bank transfer", voucher: "Gift voucher", store_credit: "Store credit", website: "Website",
};
export function paymentLabel(method: string) {
  if (method.startsWith("refund_")) return `Refund · ${PAYMENT_LABELS[method.slice(7)] ?? method.slice(7)}`;
  if (method.startsWith("voucher_sale_")) return `Voucher sold · ${PAYMENT_LABELS[method.slice(13)] ?? method.slice(13)}`;
  return PAYMENT_LABELS[method] ?? method;
}

/** Inclusive Colombo-time dates → UTC ISO bounds [start, end). */
export function rangeBounds(from: string, to: string) {
  const start = new Date(`${from}T00:00:00+05:30`);
  const end = new Date(new Date(`${to}T00:00:00+05:30`).getTime() + 86400e3);
  return { start: start.toISOString(), end: end.toISOString() };
}
/** First and last day of the month before `now`, in Colombo time. */
export function previousMonth(now = new Date()) {
  const local = new Date(now.getTime() + 5.5 * 3600e3);
  const y = local.getUTCFullYear(), m = local.getUTCMonth();
  const first = new Date(Date.UTC(y, m - 1, 1)), last = new Date(Date.UTC(y, m, 0));
  return { from: first.toISOString().slice(0, 10), to: last.toISOString().slice(0, 10) };
}
