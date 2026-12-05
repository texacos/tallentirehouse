// Daily closing maths: what the drawer and card terminal should show, worked
// out from the day's posted records. Staff never type the expected figures.
import { convertTillMoney } from "./till-discount";
import type { PriceRules, TillCurrency } from "./till.types";

export const DAY_CURRENCIES: TillCurrency[] = ["LKR", "USD", "EUR"];
/** Built-in currencies first, then any other currency that appears in the given amounts. */
export function dayCurrencies(...maps: (CurrencyAmounts | undefined)[]): TillCurrency[] {
  const out = [...DAY_CURRENCIES];
  for (const m of maps) for (const k of Object.keys(m ?? {})) if (!out.includes(k)) out.push(k);
  return out;
}
/** A cash or card difference above this (or its value in USD/EUR) needs a manager's PIN. */
export const DIFFERENCE_LIMIT_LKR = 1000;
export const CLOSE_DAY_ACTION = "close_till_day";

export type CurrencyAmounts = Record<string, number | undefined>;
type Payment = { method: string; currency: string; amount: number };
export type DaySaleRow = {
  payments: unknown;
  payment_method: string;
  currency: string;
  total: number;
  change_due: number | null;
  discount_total?: number;
};
export type DayVoucherRow = Omit<DaySaleRow, "total" | "currency"> & { amount_lkr: number };
export type DayRefundRow = { method: string; currency: string; total: number };

export type DaySummary = {
  sales: { count: number; total: CurrencyAmounts; discounts: CurrencyAmounts };
  vouchersSold: { count: number; totalLkr: number };
  refunds: { count: number; total: CurrencyAmounts };
  /** Money taken in, by payment method and the currency it was paid in. */
  takings: Record<string, CurrencyAmounts>;
  /** Money paid back, by refund method and currency. */
  refundsPaid: Record<string, CurrencyAmounts>;
  changeLkr: number;
};

const r2 = (n: number) => Math.round(n * 100) / 100;
const add = (m: CurrencyAmounts, c: string, n: number) => {
  const k = c as TillCurrency;
  m[k] = r2((m[k] ?? 0) + n);
};
const bucket = (m: Record<string, CurrencyAmounts>, key: string) => (m[key] ??= {});

function paymentsOf(row: { payments: unknown; payment_method: string }, currency: string, total: number): Payment[] {
  const list = Array.isArray(row.payments) ? (row.payments as Payment[]) : [];
  // Early sales were saved before split payments: one method for the full total.
  return list.length ? list : [{ method: row.payment_method, currency, amount: total }];
}

export function summarizeDay(sales: DaySaleRow[], vouchers: DayVoucherRow[], refunds: DayRefundRow[]): DaySummary {
  const s: DaySummary = {
    sales: { count: sales.length, total: {}, discounts: {} },
    vouchersSold: { count: vouchers.length, totalLkr: 0 },
    refunds: { count: refunds.length, total: {} },
    takings: {},
    refundsPaid: {},
    changeLkr: 0,
  };
  for (const row of sales) {
    add(s.sales.total, row.currency, Number(row.total));
    if (row.discount_total) add(s.sales.discounts, row.currency, Number(row.discount_total));
    for (const p of paymentsOf(row, row.currency, Number(row.total))) add(bucket(s.takings, p.method), p.currency, Number(p.amount));
    s.changeLkr = r2(s.changeLkr + Number(row.change_due ?? 0));
  }
  for (const row of vouchers) {
    s.vouchersSold.totalLkr = r2(s.vouchersSold.totalLkr + Number(row.amount_lkr));
    for (const p of paymentsOf(row, "LKR", Number(row.amount_lkr))) add(bucket(s.takings, p.method), p.currency, Number(p.amount));
    s.changeLkr = r2(s.changeLkr + Number(row.change_due ?? 0));
  }
  for (const row of refunds) {
    add(s.refunds.total, row.currency, Number(row.total));
    add(bucket(s.refundsPaid, row.method), row.currency, Number(row.total));
  }
  return s;
}

/** Float + cash taken − cash refunds − change (always given in LKR). */
export function expectedCash(float: CurrencyAmounts, s: DaySummary): CurrencyAmounts {
  const out: CurrencyAmounts = {};
  for (const c of dayCurrencies(float, s.takings.cash, s.refundsPaid.cash)) {
    out[c] = r2((float[c] ?? 0) + (s.takings.cash?.[c] ?? 0) - (s.refundsPaid.cash?.[c] ?? 0) - (c === "LKR" ? s.changeLkr : 0));
  }
  return out;
}

/** Card payments confirmed at the till minus card refunds, in LKR (cards are charged in LKR). */
export function expectedCardLkr(s: DaySummary): number {
  return r2((s.takings.card?.LKR ?? 0) - (s.refundsPaid.card?.LKR ?? 0));
}

export function cashDifferences(expected: CurrencyAmounts, counted: CurrencyAmounts): CurrencyAmounts {
  const out: CurrencyAmounts = {};
  for (const c of dayCurrencies(expected, counted)) out[c] = r2((counted[c] ?? 0) - (expected[c] ?? 0));
  return out;
}

/** True when any difference is worth more than the limit. A missing rate counts as over, to stay safe. */
export function needsManagerApproval(cash: CurrencyAmounts, cardLkr: number | null, rules: PriceRules): boolean {
  if (cardLkr !== null && Math.abs(cardLkr) > DIFFERENCE_LIMIT_LKR) return true;
  return dayCurrencies(cash).some((c) => {
    const d = Math.abs(cash[c] ?? 0);
    if (d === 0) return false;
    const lkr = convertTillMoney(d, c, "LKR", rules);
    return lkr === null || lkr > DIFFERENCE_LIMIT_LKR;
  });
}

export function hasAnyDifference(cash: CurrencyAmounts, cardLkr: number | null): boolean {
  return (cardLkr ?? 0) !== 0 || dayCurrencies(cash).some((c) => (cash[c] ?? 0) !== 0);
}

/** What leaves the drawer: counted minus what stays as tomorrow's float. */
export function cashBanked(counted: CurrencyAmounts, kept: CurrencyAmounts): CurrencyAmounts {
  const out: CurrencyAmounts = {};
  for (const c of dayCurrencies(counted, kept)) out[c] = r2((counted[c] ?? 0) - (kept[c] ?? 0));
  return out;
}

export type DayReport = {
  id: string;
  status: "open" | "closed";
  openedAt: string;
  openedBy: string;
  closedAt: string | null;
  closedBy: string;
  approver: string;
  note: string;
  openingFloat: CurrencyAmounts;
  countedCash: CurrencyAmounts;
  cardTerminalTotal: number | null;
  expectedCash: CurrencyAmounts;
  expectedCardLkr: number;
  cashDifference: CurrencyAmounts;
  cardDifference: number | null;
  floatKept: CurrencyAmounts;
  cashBanked: CurrencyAmounts;
  summary: DaySummary;
  bankTransfers: { receiptNo: string; amount: number; currency: string; reference: string; at: string }[];
};
