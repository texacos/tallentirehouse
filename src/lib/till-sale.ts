import { z } from "zod";
import {
  basketSchema,
  discountSchema,
  tillCurrencySchema,
  tokenSchema,
  type PriceRules,
  type TillCurrency,
  type TillDiscount,
} from "./till.types";
import { convertTillMoney } from "./till-discount";
import { roundToIncrement } from "./rounding";

export const VAT_RATE = 0.18;
export const CARD_FEE_RATE = 0.0325;

/**
 * `voucher` and `store_credit` are LKR-denominated: the Shop keeps gift vouchers and
 * customer credit in LKR, and they never expire.
 */
export type PaymentMethod = "cash" | "card" | "bank_transfer" | "voucher" | "store_credit";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Prices include VAT. Card: VAT only on the 96.75% left after the bank fee. Bank transfer: full amount. Cash: only on request. Vouchers and store credit carry no VAT of their own. */
export function saleVat(total: number, method: PaymentMethod, cashVatRequested = false) {
  return splitVat(
    total,
    method === "card" ? total : 0,
    method === "bank_transfer" ? total : 0,
    cashVatRequested,
  );
}

/**
 * VAT for a sale whose total is covered by card, bank transfer, gift voucher / store
 * credit and (the rest) cash, all valued in the bill currency.
 */
export function splitVat(
  total: number,
  card: number,
  bank: number,
  cashVatRequested = false,
  prepaid = 0,
) {
  const cardFee = r2(card * CARD_FEE_RATE);
  const cash = r2(Math.max(0, total - card - bank - prepaid));
  const applied = card > 0 || bank > 0 || cashVatRequested;
  const vatBase = applied ? r2(card - cardFee + bank + (cashVatRequested ? cash : 0)) : 0;
  const vatAmount = applied ? r2((vatBase * VAT_RATE) / (1 + VAT_RATE)) : 0;
  return { cardFee, vatApplied: applied, vatBase, vatAmount };
}

export const paymentSchema = z
  .object({
    method: z.enum(["cash", "card", "bank_transfer", "voucher", "store_credit"]),
    currency: tillCurrencySchema,
    amount: z.number().finite().positive().max(1e9),
    reference: z.string().trim().max(80).default(""),
    confirmed: z.boolean().default(false),
    /** Gift voucher code, required for voucher payments. */
    code: z.string().trim().max(40).default(""),
  })
  .refine((p) => (p.method !== "card" && p.method !== "bank_transfer") || p.confirmed, "Confirm each card or bank payment was received.")
  .refine(
    (p) => p.method === "cash" || p.currency === "LKR",
    "Card, bank, voucher and store credit payments are in LKR.",
  )
  .refine((p) => p.method !== "voucher" || p.code.length >= 4, "Enter the gift voucher code.");

export type TillPaymentInput = z.input<typeof paymentSchema>;

/** Amount to enter for the outstanding balance, in the selected payment currency. */
export function outstandingPaymentAmount(
  remaining: number | null,
  billCurrency: TillCurrency,
  paymentCurrency: TillCurrency,
  rules: PriceRules | null | undefined,
): number | null {
  if (remaining === null || !rules) return null;
  const converted = convertTillMoney(remaining, billCurrency, paymentCurrency, rules);
  return converted === null ? null : Math.ceil(converted * 100 - 1e-6) / 100;
}

export type SettledPayment = {
  method: PaymentMethod;
  currency: TillCurrency;
  amount: number;
  /** Amount expressed in the bill currency. */
  value: number;
  reference: string;
  code: string;
};

/**
 * Splits a bill across payments. Only cash may overpay; change is always given in LKR
 * (the Shop only holds LKR), rounded down to the LKR increment.
 */
export function settlePayments(
  total: number,
  billCurrency: TillCurrency,
  payments: TillPaymentInput[],
  rules: PriceRules,
  cashVatRequested = false,
):
  | { error: string }
  | ({ payments: SettledPayment[]; paid: number; remaining: number; change: number | null } & ReturnType<
      typeof splitVat
    >) {
  const settled: SettledPayment[] = [];
  for (const p of payments) {
    const value = convertTillMoney(p.amount, p.currency, billCurrency, rules);
    if (value === null) return { error: `No exchange rate saved for ${p.currency}.` };
    settled.push({
      method: p.method,
      currency: p.currency,
      amount: r2(p.amount),
      value,
      reference: p.reference ?? "",
      code: p.code ?? "",
    });
  }
  const sum = (m: PaymentMethod) =>
    r2(settled.filter((p) => p.method === m).reduce((a, p) => a + p.value, 0));
  const card = sum("card");
  const bank = sum("bank_transfer");
  const prepaid = r2(sum("voucher") + sum("store_credit"));
  if (card + bank + prepaid > total + 0.005)
    return {
      error:
        "Card, bank, voucher and store credit cannot add up to more than the amount due. Only cash can be overpaid.",
    };
  const paid = r2(card + bank + prepaid + sum("cash"));
  const remaining = r2(Math.max(0, total - paid));
  let change: number | null = null;
  if (paid > total + 0.005) {
    const excess = convertTillMoney(r2(paid - total), billCurrency, "LKR", rules);
    if (excess === null) return { error: "No LKR exchange rate saved to work out the change." };
    const inc = rules.rounding.find((r) => r.currency === "LKR")?.increment ?? 50;
    change = roundToIncrement(excess, inc, "down");
  } else if (remaining === 0) change = 0;
  return {
    payments: settled,
    paid,
    remaining,
    change,
    ...splitVat(total, card, bank, cashVatRequested, prepaid),
  };
}

export const saleInput = z.object({
  token: tokenSchema,
  saleId: z.string().uuid(),
  lines: basketSchema,
  currency: tillCurrencySchema,
  payments: z.array(paymentSchema).min(1, "Add a payment.").max(8),
  billDiscount: discountSchema.nullable().default(null),
  cashVat: z.boolean().default(false),
  customer: z.string().trim().max(80).default(""),
  customerId: z.string().uuid().nullable().default(null),
});

export type SaleReceipt = {
  receiptNo: string;
  createdAt: string;
  staffName: string;
  method: PaymentMethod | "split";
  currency: string;
  payments: SettledPayment[];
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
  paid: number;
  /** Always LKR. */
  change: number | null;
  customer: string;
  customerId: string | null;
};

/**
 * VAT is printed on a receipt only when the whole bill was paid one way:
 * all by card, all by bank transfer, or all in cash with a VAT invoice requested.
 * Mixed payments never print VAT (it is still recorded on the sale).
 */
export function receiptShowsVat(methods: string[], vatApplied: boolean): boolean {
  if (!vatApplied || methods.length === 0) return false;
  const kinds = new Set(methods);
  if (kinds.size !== 1) return false;
  const [only] = [...kinds];
  return only === "card" || only === "bank_transfer" || only === "cash";
}

/** The cash VAT invoice option is offered only when the whole bill is paid in cash. */
export function offersCashVatInvoice(methods: string[]): boolean {
  return methods.length > 0 && methods.every((m) => m === "cash");
}
