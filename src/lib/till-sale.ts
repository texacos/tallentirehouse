import { z } from "zod";
import { basketSchema, discountSchema, tillCurrencySchema, tokenSchema, type TillDiscount } from "./till.types";
export const VAT_RATE = 0.18;
export const CARD_FEE_RATE = 0.0325;
export type PaymentMethod = "cash" | "card" | "bank_transfer";
const r2 = (n: number) => Math.round(n * 100) / 100;
/** Prices include VAT. Card: VAT only on the 96.75% left after the bank fee. Bank transfer: full amount. Cash: only on request. */
export function saleVat(total: number, method: PaymentMethod, cashVatRequested = false) {
  const cardFee = method === "card" ? r2(total * CARD_FEE_RATE) : 0;
  const applied = method !== "cash" || cashVatRequested;
  const vatBase = applied ? r2(total - cardFee) : 0;
  const vatAmount = applied ? r2((vatBase * VAT_RATE) / (1 + VAT_RATE)) : 0;
  return { cardFee, vatApplied: applied, vatBase, vatAmount };
}
export const saleInput = z
  .object({
    token: tokenSchema,
    saleId: z.string().uuid(),
    lines: basketSchema,
    currency: tillCurrencySchema,
    method: z.enum(["cash", "card", "bank_transfer"]),
    billDiscount: discountSchema.nullable().default(null),
    cashVat: z.boolean().default(false),
    tendered: z.number().finite().nonnegative().max(1e9).nullable().default(null),
    reference: z.string().trim().max(80).default(""),
    customer: z.string().trim().max(80).default(""),
    confirmed: z.boolean(),
  })
  .refine((d) => d.method === "cash" || d.confirmed, "Confirm the payment was received.")
  .refine((d) => d.method === "cash" || d.currency === "LKR", "Card and bank payments are in LKR.");
export type SaleReceipt = {
  receiptNo: string;
  createdAt: string;
  staffName: string;
  method: PaymentMethod;
  currency: string;
  lines: {
    name: string;
    detail: string;
    sku: string;
    quantity: number;
    unit: string;
    grossTotal: number;
    discountTotal: number;
    lineTotal: number;
    discount: TillDiscount | null;
  }[];
  grossTotal: number;
  subtotal: number;
  itemDiscountTotal: number;
  discountTotal: number;
  basketDiscountTotal: number;
  billDiscount: TillDiscount | null;
  total: number;
  cardFee: number;
  vatApplied: boolean;
  vatBase: number;
  vatAmount: number;
  tendered: number | null;
  change: number | null;
  reference: string;
  customer: string;
};
