import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import {
  CLOSE_DAY_ACTION, cashBanked, cashDifferences, expectedCardLkr, expectedCash,
  hasAnyDifference, needsManagerApproval, summarizeDay, type CurrencyAmounts, type DayReport,
} from "./till-day";
import type { PriceRules } from "./till.types";

type Db = SupabaseClient<Database>;
type Till = { db: Db; session: { host_user_id: string; staff_user_id: string; register_id: string }; staffName: string };


const amounts = (j: Json | null | undefined): CurrencyAmounts => (j && typeof j === "object" && !Array.isArray(j) ? (j as CurrencyAmounts) : {});

async function dayRecords(db: Db, dayId: string) {
  const [sales, vouchers, refunds] = await Promise.all([
    db.from("till_sales").select("receipt_no,payments,payment_method,currency,total,change_due,discount_total,payment_reference,created_at").eq("till_day_id", dayId).limit(5000),
    db.from("till_voucher_sales").select("receipt_no,payments,payment_method,amount_lkr,change_due,created_at").eq("till_day_id", dayId).limit(5000),
    db.from("till_refunds").select("method,currency,total").eq("till_day_id", dayId).limit(5000),
  ]);
  if (sales.error || vouchers.error || refunds.error) throw new Error("Could not load the day's records.");
  const summary = summarizeDay(sales.data as never, vouchers.data as never, refunds.data as never);
  const bankTransfers: DayReport["bankTransfers"] = [];
  for (const s of sales.data ?? []) {
    const list = Array.isArray(s.payments) && s.payments.length ? (s.payments as { method: string; currency: string; amount: number; reference?: string }[]) : [{ method: s.payment_method, currency: s.currency, amount: Number(s.total), reference: s.payment_reference }];
    for (const p of list) if (p.method === "bank_transfer") bankTransfers.push({ receiptNo: s.receipt_no, amount: Number(p.amount), currency: p.currency, reference: p.reference || s.payment_reference || "", at: s.created_at });
  }
  return { summary, bankTransfers };
}

type DayRow = Database["public"]["Tables"]["till_days"]["Row"];
async function toReport(db: Db, d: DayRow): Promise<DayReport> {
  const { summary, bankTransfers } = await dayRecords(db, d.id);
  const float = amounts(d.opening_float);
  const exp = d.status === "closed" ? amounts((d.expected as { cash?: Json })?.cash ?? null) : expectedCash(float, summary);
  const card = expectedCardLkr(summary);
  const counted = amounts(d.counted_cash);
  return {
    id: d.id, status: d.status as "open" | "closed", openedAt: d.opened_at, openedBy: d.opened_by_name,
    closedAt: d.closed_at, closedBy: d.closed_by_name, approver: d.approver_name, note: d.note,
    openingFloat: float, countedCash: counted, cardTerminalTotal: d.card_terminal_total === null ? null : Number(d.card_terminal_total),
    expectedCash: exp, expectedCardLkr: card,
    cashDifference: d.status === "closed" ? amounts((d.differences as { cash?: Json })?.cash ?? null) : {},
    cardDifference: d.status === "closed" && d.card_terminal_total !== null ? Math.round((Number(d.card_terminal_total) - card) * 100) / 100 : null,
    floatKept: amounts(d.float_kept), cashBanked: amounts(d.cash_banked), summary, bankTransfers,
  };
}

export async function currentDay(db: Db, registerId: string) {
  const [{ data: open, error }, { data: last }] = await Promise.all([
    db.from("till_days").select("*").eq("register_id", registerId).eq("status", "open").maybeSingle(),
    db.from("till_days").select("float_kept").eq("register_id", registerId).eq("status", "closed").order("closed_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (error) throw new Error("Could not check whether the till day is open.");
  return { day: open ? await toReport(db, open) : null, suggestedFloat: amounts(last?.float_kept) };
}

export async function openDay(t: Till, float: CurrencyAmounts) {
  const { error } = await t.db.from("till_days").insert({
    register_id: t.session.register_id, opened_by: t.session.staff_user_id, opened_by_name: t.staffName, opening_float: float as NonNullable<Json>,
  });
  if (error && error.code !== "23505") throw new Error("Could not open the till day.");
  return currentDay(t.db, t.session.register_id);
}

export async function closeDay(
  t: Till,
  rules: PriceRules,
  input: { dayId: string; counted: CurrencyAmounts; cardTerminalTotal: number | null; floatKept: CurrencyAmounts; note: string; approvalToken: string | null },
): Promise<{ ok: true; report: DayReport } | { ok: false; error: string; needsApproval?: boolean }> {
  const { data: d } = await t.db.from("till_days").select("*").eq("id", input.dayId).eq("register_id", t.session.register_id).maybeSingle();
  if (!d) return { ok: false, error: "That till day was not found." };
  if (d.status === "closed") return { ok: true, report: await toReport(t.db, d) };
  const { summary } = await dayRecords(t.db, d.id);
  const exp = expectedCash(amounts(d.opening_float), summary);
  const diff = cashDifferences(exp, input.counted);
  const cardDiff = input.cardTerminalTotal === null ? null : Math.round((input.cardTerminalTotal - expectedCardLkr(summary)) * 100) / 100;
  for (const [c, kept] of Object.entries(input.floatKept))
    if ((kept ?? 0) > (input.counted[c as keyof CurrencyAmounts] ?? 0)) return { ok: false, error: `The float kept in ${c} is more than the cash counted.` };
  if (hasAnyDifference(diff, cardDiff) && !input.note.trim()) return { ok: false, error: "Please add a short note explaining the difference." };
  let approver: { id: string; name: string } | null = null;
  if (needsManagerApproval(diff, cardDiff, rules)) {
    if (!input.approvalToken) return { ok: false, error: "The difference is over LKR 1,000. A manager must approve with their PIN.", needsApproval: true };
    const { consumeApproval } = await import("./till.server");
    const a = await consumeApproval(t.db, t.session.host_user_id, input.approvalToken, CLOSE_DAY_ACTION);
    if (!a) return { ok: false, error: "The manager approval has expired. Please ask again.", needsApproval: true };
    const { data: p } = await t.db.from("staff_profiles").select("display_name").eq("user_id", a.staffUserId).maybeSingle();
    approver = { id: a.staffUserId, name: p?.display_name ?? "" };
  }
  const { data: closed, error } = await t.db.from("till_days").update({
    status: "closed", closed_at: new Date().toISOString(), closed_by: t.session.staff_user_id, closed_by_name: t.staffName,
    counted_cash: input.counted as NonNullable<Json>, card_terminal_total: input.cardTerminalTotal,
    expected: { cash: exp, card_lkr: expectedCardLkr(summary) } as NonNullable<Json>,
    differences: { cash: diff, card_lkr: cardDiff } as NonNullable<Json>, summary: summary as NonNullable<Json>,
    note: input.note.trim().slice(0, 500), approver_user_id: approver?.id ?? null, approver_name: approver?.name ?? "",
    float_kept: input.floatKept as NonNullable<Json>, cash_banked: cashBanked(input.counted, input.floatKept) as NonNullable<Json>,
  }).eq("id", d.id).eq("status", "open").select("*").maybeSingle();
  if (error) throw new Error("Could not close the till day.");
  const row = closed ?? (await t.db.from("till_days").select("*").eq("id", d.id).single()).data!;
  return { ok: true, report: await toReport(t.db, row) };
}

export async function listDays(db: Db, page: number) {
  const { data, error, count } = await db.from("till_days")
    .select("id,status,opened_at,closed_at,opened_by_name,closed_by_name,approver_name,expected,counted_cash,differences,card_terminal_total,note", { count: "exact" })
    .order("opened_at", { ascending: false }).range(page * 50, page * 50 + 49);
  if (error) throw new Error("Could not load the daily closings.");
  return { days: (data ?? []) as unknown as Record<string, Json>[], total: count ?? 0 };
}

export async function dayReport(db: Db, id: string) {
  const { data, error } = await db.from("till_days").select("*").eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toReport(db, data);
}
