import {
  tillPrice,
  type BasketLine,
  type PriceRules,
  type TillCurrency,
  type TillDiscount,
  type TillItem,
} from "./till.types";

const r2 = (n: number) => Math.round(n * 100) / 100;

function currencyRate(currency: TillCurrency, rules: PriceRules): number | null {
  const rate = currency === "USD" ? 1 : currency === "LKR" ? rules.lkr : rules.eur;
  return rate !== null && Number.isFinite(rate) && rate > 0 ? rate : null;
}

export function convertTillMoney(
  amount: number,
  from: TillCurrency,
  to: TillCurrency,
  rules: PriceRules,
): number | null {
  if (from === to) return r2(amount);
  const sourceRate = currencyRate(from, rules);
  const targetRate = currencyRate(to, rules);
  if (sourceRate === null || targetRate === null) return null;
  return r2((amount / sourceRate) * targetRate);
}

export function tillDiscountAmount(
  gross: number,
  discount: TillDiscount | null | undefined,
  currency: TillCurrency,
  rules: PriceRules,
): number | null {
  if (!discount || (discount.type === "percent" && discount.value === 0)) return 0;
  if (discount.type === "percent") return Math.min(gross, r2((gross * discount.value) / 100));
  const converted = convertTillMoney(discount.value, discount.currency, currency, rules);
  return converted === null ? null : Math.min(gross, converted);
}

export function priceTillLine(
  item: TillItem,
  line: BasketLine,
  currency: TillCurrency,
  rules: PriceRules,
) {
  const grossTotal = tillPrice(item.usd * line.quantity, currency, rules);
  if (grossTotal === null) return null;
  const discountTotal = tillDiscountAmount(grossTotal, line.discount, currency, rules);
  if (discountTotal === null) return null;
  return {
    variantId: item.id,
    grossTotal,
    discountTotal,
    lineTotal: r2(Math.max(0, grossTotal - discountTotal)),
  };
}

export function calculateTillBasket(
  lines: BasketLine[],
  items: TillItem[],
  currency: TillCurrency,
  rules: PriceRules,
  billDiscount: TillDiscount | null = null,
) {
  const pricedLines: NonNullable<ReturnType<typeof priceTillLine>>[] = [];
  for (const line of lines) {
    const item = items.find((candidate) => candidate.id === line.variantId);
    if (!item) return null;
    const priced = priceTillLine(item, line, currency, rules);
    if (!priced) return null;
    pricedLines.push(priced);
  }
  const grossTotal = r2(pricedLines.reduce((sum, line) => sum + line.grossTotal, 0));
  const itemDiscountTotal = r2(pricedLines.reduce((sum, line) => sum + line.discountTotal, 0));
  const subtotal = r2(pricedLines.reduce((sum, line) => sum + line.lineTotal, 0));
  const basketDiscountTotal = tillDiscountAmount(subtotal, billDiscount, currency, rules);
  if (basketDiscountTotal === null) return null;
  return {
    lines: pricedLines,
    grossTotal,
    itemDiscountTotal,
    subtotal,
    basketDiscountTotal,
    discountTotal: r2(itemDiscountTotal + basketDiscountTotal),
    total: r2(Math.max(0, subtotal - basketDiscountTotal)),
  };
}
