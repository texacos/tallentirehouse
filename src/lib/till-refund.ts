import type { TillCurrency } from "./till.types";
import { roundMetres, validStockPrecision } from "./stock-quantity";

/** Items can be returned within 14 days of purchase. */
export const REFUND_WINDOW_DAYS = 14;

export type SaleLineForRefund = {
  variantId: string;
  sku: string;
  name: string;
  detail: string;
  unit: string;
  quantity: number;
  lineTotal: number;
};

export type SaleForRefund = {
  id: string;
  receiptNo: string;
  createdAt: string;
  total: number;
  currency: TillCurrency;
  paymentMethod: string;
  staffName: string;
  customerName: string;
  customerId: string | null;
  vatApplied: boolean;
  lines: SaleLineForRefund[];
};

export type RefundRequest = { variantId: string; quantity: number };

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Returns are accepted for 14 days from the sale. */
export function withinReturnWindow(createdAt: string, now = Date.now()): boolean {
  const at = new Date(createdAt).getTime();
  return Number.isFinite(at) && now - at <= REFUND_WINDOW_DAYS * 24 * 60 * 60 * 1000;
}

export function daysSince(createdAt: string, now = Date.now()): number {
  const at = new Date(createdAt).getTime();
  if (!Number.isFinite(at)) return 0;
  return Math.max(0, Math.floor((now - at) / (24 * 60 * 60 * 1000)));
}

/** How many of each variant a sale has already had refunded. */
export function refundedQuantities(
  refunds: { lines: { variantId: string; quantity: number }[] }[],
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const refund of refunds)
    for (const line of refund.lines ?? [])
      out[line.variantId] = roundMetres((out[line.variantId] ?? 0) + Number(line.quantity ?? 0));
  return out;
}

export type RefundQuote =
  | { error: string }
  | {
      lines: { variantId: string; sku: string; name: string; detail: string; unit: string; quantity: number; refund: number }[];
      total: number;
    };

/**
 * What a set of returned quantities is worth back.
 *
 * Each line was sold at `lineTotal` for `quantity` units, so a partial return is worth
 * the unit price times the returned count. A bill discount is shared out across the
 * lines in proportion to what they cost, so the refunded amount matches what the
 * customer actually paid for those units.
 */
export function refundQuote(
  sale: SaleForRefund,
  requests: RefundRequest[],
  already: Record<string, number> = {},
  alreadyRefundedTotal = 0,
): RefundQuote {
  if (!requests.length) return { error: "Choose at least one item to return." };
  const itemSum = r2(sale.lines.reduce((sum, line) => sum + line.lineTotal, 0));
  const ratio = itemSum > 0 ? sale.total / itemSum : 1;
  const out: RefundQuoteLines = [];
  for (const request of requests) {
    if (!(request.quantity > 0)) continue;
    const line = sale.lines.find((l) => l.variantId === request.variantId);
    if (!line) return { error: "That item is not on this receipt." };
    if (!validStockPrecision(request.quantity, line.unit)) {
      return {
        error: line.unit === "metre"
          ? "Fabric quantities must use at most one decimal place."
          : "Piece quantities must be whole numbers.",
      };
    }
    const alreadyRefunded = already[line.variantId] ?? 0;
    const stillRefundable = roundMetres(line.quantity - alreadyRefunded);
    if (request.quantity > stillRefundable + 1e-9)
      return {
        error: `Only ${stillRefundable}${line.unit === "metre" ? " m" : ""} of ${line.name} can still be returned.`,
      };
    const unitPrice = line.quantity > 0 ? line.lineTotal / line.quantity : 0;
    out.push({
      variantId: line.variantId,
      sku: line.sku,
      name: line.name,
      detail: line.detail,
      unit: line.unit,
      quantity: roundMetres(request.quantity),
      refund: r2(unitPrice * request.quantity * ratio),
    });
  }
  if (!out.length) return { error: "Choose at least one item to return." };
  let total = r2(out.reduce((sum, line) => sum + line.refund, 0));
  const left = r2(Math.max(0, sale.total - alreadyRefundedTotal));
  if (total > left) {
    total = left;
    if (total <= 0) return { error: "This sale has already been refunded in full." };
  }
  return { lines: out, total };
}

type RefundQuoteLines = {
  variantId: string;
  sku: string;
  name: string;
  detail: string;
  unit: string;
  quantity: number;
  refund: number;
}[];

/**
 * How the money goes back. `original` pays the customer back the way they paid;
 * `store_credit` adds the amount to a saved customer's balance.
 */
export type RefundDestination = "original" | "store_credit";
export type RestockChoice = "sellable" | "damaged" | "none";

export const REFUND_METHODS = ["cash", "card", "bank_transfer", "store_credit"] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

/** The sale's own payment method, or cash when there is no sale to look at. */
export function refundMethodFor(sale: SaleForRefund | null, destination: RefundDestination): RefundMethod {
  if (destination === "store_credit") return "store_credit";
  const method = sale?.paymentMethod;
  return method === "card" || method === "bank_transfer" || method === "cash" ? method : "cash";
}

export function refundDestinationAllowed(destination: RefundDestination, customerId: string | null) {
  return destination === "original" || Boolean(customerId);
}
