import { inheritedImage } from "./media-library";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  canUseTill,
  type PriceRules,
  type TillCurrency,
  type TillItem,
  type BasketLine,
  tillPrice,
  validTillQuantity,
  tillAvailable,
  normalizeScannedCode,
} from "./till.types";
import { checkTillPin, digestToken, newTillToken, PIN_CHECK_UNAVAILABLE } from "./till-pin.server";
import { calculateTillBasket } from "./till-discount";
import {
  daysSince,
  refundMethodFor,
  refundQuote,
  refundedQuantities,
  withinReturnWindow,
  type RefundDestination,
  type RefundMethod,
  type RefundRequest,
  type RestockChoice,
  type SaleForRefund,
  type SaleLineForRefund,
} from "./till-refund";
import { isVoucherCode, newVoucherCode, normalizeVoucherCode } from "./till-voucher";
import { validVariantPrice } from "./variant-calculations";
import type { SaleReceipt, SettledPayment, TillPaymentInput } from "./till-sale";
import { saveCustomerSchema, customerDisplayName } from "./till-customer";
import type { z } from "zod";

export async function tillDb(userId: string, client: SupabaseClient<Database>) {
  const [{ data: roles, error }, { data: profile, error: pe }] = await Promise.all([
    client.from("user_roles").select("role").eq("user_id", userId),
    client.from("staff_profiles").select("is_active").eq("user_id", userId).maybeSingle(),
  ]);
  const rs = (roles ?? []).map((r) => r.role);
  if (
    error ||
    pe ||
    !canUseTill(rs, profile?.is_active ?? rs.some((r) => r === "admin" || r === "owner"))
  )
    throw new Error("You do not have till access.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
export async function requireTill(userId: string, client: SupabaseClient<Database>, token: string) {
  // Check access and extend the unlock session in parallel: one round trip instead of three.
  const tokenHash = await digestToken(token);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [db, { data: session, error }] = await Promise.all([
    tillDb(userId, client),
    supabaseAdmin
      .from("till_unlock_sessions")
      .update({ expires_at: new Date(Date.now() + 300000).toISOString() })
      .eq("token_hash", tokenHash)
      .eq("host_user_id", userId)
      .gt("expires_at", new Date().toISOString())
      .select("*")
      .maybeSingle(),
  ]);
  if (error || !session) throw new Error("Till locked. Please enter your PIN again.");
  const [{ data: p }, { data: roles }, { data: reg }] = await Promise.all([
    db
      .from("staff_profiles")
      .select("display_name,is_active")
      .eq("user_id", session.staff_user_id)
      .maybeSingle(),
    db.from("user_roles").select("role").eq("user_id", session.staff_user_id),
    db
      .from("registers")
      .select("id,location_id,is_active")
      .eq("id", session.register_id)
      .maybeSingle(),
  ]);
  if (
    !p ||
    !canUseTill(
      (roles ?? []).map((r) => r.role),
      p.is_active,
    ) ||
    !reg?.is_active
  )
    throw new Error("Till locked. Staff access has changed.");
  return { db, session, register: reg, staffName: p.display_name };
}
export async function priceRules(db: SupabaseClient<Database>): Promise<PriceRules> {
  // One parallel round trip: the till is speed-sensitive.
  const [{ data: currencies, error: ce }, { data: rounding, error: re }, { data: rates, error }] = await Promise.all([
    db.from("till_currencies").select("code").eq("is_active", true).order("sort_order").order("code").limit(50),
    db.from("currency_rounding").select("currency,increment,mode").order("currency").limit(100),
    db
      .from("currency_rates")
      .select("quote,rate,rate_date")
      .eq("base", "USD")
      .order("rate_date", { ascending: false })
      .limit(500),
  ]);
  const active = new Set((currencies ?? []).map((c) => c.code).concat(["LKR", "USD", "EUR"]));
  if (error || re || ce) throw new Error("Could not load till prices.");
  const map: NonNullable<PriceRules["rates"]> = {};
  for (const r of rates ?? []) if (active.has(r.quote) && !map[r.quote]) map[r.quote] = { rate: Number(r.rate), date: r.rate_date };
  return {
    lkr: map.LKR?.rate ?? null,
    eur: map.EUR?.rate ?? null,
    lkrDate: map.LKR?.date ?? null,
    eurDate: map.EUR?.date ?? null,
    rates: map,
    cashCurrencies: (currencies ?? []).map((c) => c.code),
    rounding: (rounding ?? []).map((r) => ({
      currency: r.currency,
      increment: Number(r.increment),
      mode: r.mode === "up" || r.mode === "down" ? r.mode : "nearest",
    })),
  };
}
export async function loadTillItems(
  db: SupabaseClient<Database>,
  shopId: string,
  options: { search?: string; categories?: string[]; page?: number; ids?: string[]; includeUnstocked?: boolean },
) {
  const clean = options.search ? options.search.replace(/[^\p{L}\p{N}\s-]/gu, " ").trim() : "";

  // Catalogue browsing stays in Postgres: filter, count and return one 60-item page
  // instead of sending every Shop-stocked variant ID to the app on each click.
  if (!options.ids) {
    const { data, error } = await db.rpc("till_catalog", {
      p_shop: shopId,
      p_search: clean,
      p_categories: options.categories ?? [],
      p_page: options.page ?? 0,
      p_include_unstocked: options.includeUnstocked ?? false,
    });
    if (error || !data || typeof data !== "object") throw new Error("Could not load till products.");
    const result = data as unknown as { items?: TillItem[]; total?: number | string };
    return {
      items: (result.items ?? []).map((item) => ({
        ...item,
        usd: Number(item.usd),
        shop: Number(item.shop),
        studio: Number(item.studio),
      })),
      total: Number(result.total ?? 0),
    };
  }

  // Explicit-ID reads are used by basket validation, barcode scans and returns.
  // They need the full stock detail, including items currently out of stock.
  let q = db
    .from("product_variants")
    .select(
      "id,product_id,sku,barcode,size,colour,image,unit,price_usd,attributes,is_default,products!inner(name,categories,images,status,price,sale_price,barcode)",
      { count: "exact" },
    )
    .eq("is_active", true)
    .eq("products.status", "published")
    .order("sku")
    .in("id", options.ids);
  if (options.categories?.length) q = q.overlaps("products.categories", options.categories);
  if (options.search) {
    const { data: names, error } = await db
      .from("products")
      .select("id")
      .eq("status", "published")
      .ilike("name", `%${clean}%`)
      .order("id")
      .limit(200);
    if (error) throw new Error("Could not search products.");
    const clauses = [`sku.ilike.%${clean}%`, `barcode.ilike.%${clean}%`];
    if (names?.length) clauses.push(`product_id.in.(${names.map((p) => p.id).join(",")})`);
    q = q.or(clauses.join(","));
  }
  const { data: rows, error, count } = await q.range(0, 199);
  if (error) throw new Error("Could not load till products.");
  const ids = (rows ?? []).map((r) => r.id);
  const [{ data: levels, error: le }, { data: holds, error: he }] = await Promise.all([
    ids.length
      ? db
          .from("inventory_levels")
          .select("variant_id,location_id,on_hand,reserved,damaged")
          .in("variant_id", ids)
          .order("variant_id")
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
    ids.length
      ? db
          .from("stock_holds")
          .select("variant_id,location_id,quantity")
          .in("variant_id", ids)
          .gt("expires_at", new Date().toISOString())
          .limit(1000)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (le) throw new Error("Could not load Shop stock.");
  if (he) throw new Error("Could not load Shop stock.");
  const items: TillItem[] = (rows ?? []).map((r) => {
    const product = r.products;
    const available = (location: string | null) =>
      Math.max(
        0,
        (levels ?? [])
          .filter(
            (l) =>
              l.variant_id === r.id &&
              (location ? l.location_id === location : l.location_id !== shopId),
          )
          .reduce(
            (sum, l) =>
              sum +
              Number(l.on_hand) -
              Number(l.reserved) -
              Number(l.damaged) -
              (holds ?? [])
                .filter((h) => h.variant_id === l.variant_id && h.location_id === l.location_id)
                .reduce((t, h) => t + Number(h.quantity), 0),
            0,
          ),
      );
    if (!r.is_default && !validVariantPrice({ price: Number(r.price_usd), attributes: r.attributes as Record<string, string> })) throw new Error("This variant needs a confirmed price before sale.");
    return {
      id: r.id,
      productId: r.product_id,
      name: product.name,
      sku: r.sku,
      barcode: r.barcode ?? product.barcode,
      size: r.size,
      colour: r.colour,
      image: inheritedImage(product.images, r.image) || null,
      categories: product.categories,
      unit: r.unit,
      usd: Number(
        r.is_default
          ? (product.sale_price ?? r.price_usd ?? product.price)
          : (r.price_usd ?? product.price),
      ),
      shop: available(shopId),
      studio: available(null),
    };
  });
  return { items, total: count ?? 0 };
}
export async function validateBasket(
  db: SupabaseClient<Database>,
  shopId: string,
  lines: BasketLine[],
) {
  const { items } = await loadTillItems(db, shopId, { ids: lines.map((l) => l.variantId) });
  for (const l of lines) {
    const item = items.find((i) => i.id === l.variantId);
    if (!item || !validTillQuantity(l.quantity, item.unit, tillAvailable(item)))
      throw new Error(
        `${item?.name ?? "Product"}: quantity exceeds available till stock or is invalid.`,
      );
  }
  return items;
}
export async function postSale(
  t: Awaited<ReturnType<typeof requireTill>>,
  data: import("zod").infer<typeof import("./till-sale").saleInput>,
): Promise<import("./till-sale").SaleReceipt> {
  const { settlePayments } = await import("./till-sale");
  const items = await validateBasket(t.db, t.register.location_id, data.lines);
  const rules = await priceRules(t.db);
  const summary = calculateTillBasket(
    data.lines,
    items,
    data.currency,
    rules,
    data.billDiscount,
  );
  if (!summary) throw new Error(`No ${data.currency} exchange rate saved or basket item unavailable.`);
  const lines = data.lines.map((l) => {
    const item = items.find((i) => i.id === l.variantId)!;
    const priced = summary.lines.find((pricedLine) => pricedLine.variantId === item.id)!;
    return {
      variantId: item.id,
      name: item.name,
      detail: [item.size, item.colour].filter(Boolean).join(" · "),
      sku: item.sku,
      unit: item.unit,
      quantity: l.quantity,
      usd: item.usd,
      grossTotal: priced.grossTotal,
      discountTotal: priced.discountTotal,
      lineTotal: priced.lineTotal,
      discount: l.discount ?? null,
    };
  });
  const { total } = summary;
  const settled = settlePayments(total, data.currency, data.payments, rules, data.cashVat);
  if ("error" in settled) throw new Error(settled.error);
  if (settled.remaining > 0) throw new Error("The payments do not cover the total yet.");
  const { payments, paid, change, ...vat } = settled;
  const methods = [...new Set(payments.map((p) => p.method))];
  const method = methods.length === 1 ? methods[0]! : "split";
  const reference = payments.map((p) => p.reference).filter(Boolean).join(", ").slice(0, 80);
  const { data: receiptNo, error } = await t.db.rpc("post_till_sale", {
    p_sale: {
      id: data.saleId,
      register_id: t.register.id,
      location_id: t.register.location_id,
      staff_user_id: t.session.staff_user_id,
      staff_name: t.staffName,
      payment_method: method,
      currency: data.currency,
      total,
      discount_total: summary.discountTotal,
      bill_discount: data.billDiscount,
      card_fee: vat.cardFee,
      vat_applied: vat.vatApplied,
      vat_rate: 0.18,
      vat_base: vat.vatBase,
      vat_amount: vat.vatAmount,
      tendered: paid,
      change_due: change,
      change_currency: change === null ? null : "LKR",
      payments,
      payment_reference: reference,
      customer_name: data.customer,
      customer_id: data.customerId,
      lines,
    },
  });
  if (error || !receiptNo) {
    console.error("post_till_sale", error);
    throw new Error(error?.message?.includes("Not enough Shop stock") ? error.message : "Could not complete the sale.");
  }
  const { data: row } = await t.db.from("till_sales").select("created_at").eq("id", data.saleId).maybeSingle();
  return {
    receiptNo,
    createdAt: row?.created_at ?? new Date().toISOString(),
    staffName: t.staffName,
    method,
    currency: data.currency,
    payments,
    lines: lines.map(({ name, detail, sku, quantity, unit, grossTotal, discountTotal, lineTotal, discount }) => ({
      name,
      detail,
      sku,
      quantity,
      unit,
      grossTotal,
      discountTotal,
      lineTotal,
      discount,
    })),
    grossTotal: summary.grossTotal,
    subtotal: summary.subtotal,
    itemDiscountTotal: summary.itemDiscountTotal,
    discountTotal: summary.discountTotal,
    basketDiscountTotal: summary.basketDiscountTotal,
    billDiscount: data.billDiscount,
    total,
    ...vat,
    paid,
    change,
    customer: data.customer,
    customerId: data.customerId,
  };
}

/** Exact barcode lookup for scanners: current code first, then a retired code kept for old labels. */
export async function findTillItemByCode(
  db: SupabaseClient<Database>,
  shopId: string,
  raw: string,
  forReturn = false,
): Promise<{ item: TillItem } | { error: string }> {
  const code = normalizeScannedCode(raw);
  if (!code) return { error: "No code was scanned." };
  const { data: direct, error } = await db
    .from("product_variants")
    .select("id")
    .eq("barcode", code)
    .eq("is_active", true)
    .limit(1);
  if (error) throw new Error("Could not look up the code.");
  let variantId = direct?.[0]?.id;
  if (!variantId) {
    const { data: alias, error: ae } = await db
      .from("variant_barcode_aliases")
      .select("variant_id")
      .eq("code", code)
      .limit(1);
    if (ae) throw new Error("Could not look up the code.");
    variantId = alias?.[0]?.variant_id;
  }
  if (!variantId) return { error: `No product found for code ${code}.` };
  const { items } = await loadTillItems(db, shopId, { ids: [variantId] });
  const item = items[0];
  if (!item) return { error: `Code ${code} belongs to a product that is not on sale.` };
  if (!forReturn && tillAvailable(item) <= 0) return { error: `${item.name} is out of stock at the Shop.` };
  return { item };
}

/* ── Saved customers ─────────────────────────────────────────────────────── */

export type TillCustomer = {
  id: string;
  name: string;
  firstName: string;
  familyName: string;
  companyName: string;
  phone: string;
  email: string;
  notes: string;
  credit: number;
};

const CUSTOMER_FIELDS = "id,name,first_name,family_name,company_name,phone,email,notes,credit_lkr";

const toCustomer = (row: {
  id: string;
  name: string;
  first_name: string;
  family_name: string;
  company_name: string;
  phone: string;
  email: string;
  notes: string;
  credit_lkr: number;
}): TillCustomer => ({
  id: row.id,
  name: row.name,
  firstName: row.first_name,
  familyName: row.family_name,
  companyName: row.company_name,
  phone: row.phone,
  email: row.email,
  notes: row.notes,
  credit: Number(row.credit_lkr),
});

export async function searchCustomers(db: SupabaseClient<Database>, term: string): Promise<TillCustomer[]> {
  const clean = term.trim().replace(/[^\p{L}\p{N}\s+@.-]/gu, " ").trim();
  let q = db.from("customers").select(CUSTOMER_FIELDS).order("name").limit(20);
  if (clean) q = q.or(`name.ilike.%${clean}%,phone.ilike.%${clean}%,email.ilike.%${clean}%`);
  const { data, error } = await q;
  if (error) throw new Error("Could not load saved customers.");
  return (data ?? []).map(toCustomer);
}

export async function saveCustomer(
  db: SupabaseClient<Database>,
  input: z.input<typeof saveCustomerSchema>,
): Promise<TillCustomer> {
  const details = saveCustomerSchema.parse(input);
  const values = {
    name: customerDisplayName(details),
    first_name: details.firstName,
    family_name: details.familyName,
    company_name: details.companyName,
    phone: details.phone,
    email: details.email,
    notes: details.notes,
  };
  const q = details.id
    ? db.from("customers").update(values).eq("id", details.id)
    : db.from("customers").insert(values);
  const { data, error } = await q.select(CUSTOMER_FIELDS).maybeSingle();
  if (error || !data) throw new Error("Could not save the customer.");
  return toCustomer(data);
}

/** Store credit a customer is holding, from the customer's own balance. */
export async function customerCredit(
  db: SupabaseClient<Database>,
  customerId: string,
): Promise<{ credit: number; name: string } | { error: string }> {
  const { data, error } = await db
    .from("customers")
    .select("name,credit_lkr")
    .eq("id", customerId)
    .maybeSingle();
  if (error) throw new Error("Could not load the customer's store credit.");
  if (!data) return { error: "The saved customer was not found." };
  return { credit: Number(data.credit_lkr), name: data.name };
}

/* ── Gift vouchers ───────────────────────────────────────────────────────── */

export type TillVoucher = {
  code: string;
  amount: number;
  balance: number;
  note: string;
  customerId: string | null;
};

export async function voucherBalance(
  db: SupabaseClient<Database>,
  rawCode: string,
): Promise<{ voucher: TillVoucher } | { error: string }> {
  const code = normalizeVoucherCode(rawCode);
  if (!isVoucherCode(code)) return { error: "That is not a gift voucher code." };
  const { data, error } = await db
    .from("gift_vouchers")
    .select("code,amount_lkr,balance_lkr,note,customer_id")
    .eq("code", code)
    .maybeSingle();
  if (error) throw new Error("Could not look up the gift voucher.");
  if (!data) return { error: `No gift voucher found for code ${code}.` };
  return {
    voucher: {
      code: data.code,
      amount: Number(data.amount_lkr),
      balance: Number(data.balance_lkr),
      note: data.note,
      customerId: data.customer_id,
    },
  };
}

/** Sells a gift voucher: takes the money, then opens a voucher with a fresh code. */
export async function issueVoucher(
  t: Awaited<ReturnType<typeof requireTill>>,
  data: { amountLkr: number; payments: TillPaymentInput[]; note: string; customerId: string | null },
): Promise<{ receiptNo: string; code: string; amount: number; change: number | null; payments: SettledPayment[] }> {
  const { settlePayments } = await import("./till-sale");
  const rules = await priceRules(t.db);
  const amount = Math.round(data.amountLkr * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) throw new Error("Enter the voucher amount.");
  const settled = settlePayments(amount, "LKR", data.payments, rules, false);
  if ("error" in settled) throw new Error(settled.error);
  if (settled.remaining > 0) throw new Error("The payments do not cover the voucher amount yet.");
  const methods = [...new Set(settled.payments.map((p) => p.method))];
  const method = methods.length === 1 ? methods[0]! : "split";
  const reference = settled.payments.map((p) => p.reference).filter(Boolean).join(", ").slice(0, 80);

  // Codes are unique; draw a fresh one and try again if it has somehow been used.
  let code = "";
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = newVoucherCode();
    const { data: taken, error } = await t.db
      .from("gift_vouchers")
      .select("code")
      .eq("code", candidate)
      .maybeSingle();
    if (error) throw new Error("Could not reserve a voucher code.");
    if (!taken) {
      code = candidate;
      break;
    }
  }
  if (!code) throw new Error("Could not create a voucher code. Please try again.");

  const { data: result, error } = await t.db.rpc("post_gift_voucher_sale", {
    p_sale: {
      id: crypto.randomUUID(),
      register_id: t.register.id,
      location_id: t.register.location_id,
      staff_user_id: t.session.staff_user_id,
      staff_name: t.staffName,
      payment_method: method,
      currency: "LKR",
      amount_lkr: amount,
      code,
      payments: settled.payments,
      tendered: settled.paid,
      change_due: settled.change,
      change_currency: settled.change === null ? null : "LKR",
      card_fee: settled.cardFee,
      vat_applied: settled.vatApplied,
      vat_base: settled.vatBase,
      vat_amount: settled.vatAmount,
      customer_id: data.customerId,
      note: data.note.trim().slice(0, 120),
    },
  });
  const issued = result as { receipt_no: string; code: string } | null;
  if (error || !issued) {
    console.error("post_gift_voucher_sale", error);
    throw new Error("Could not create the gift voucher.");
  }
  return {
    receiptNo: issued.receipt_no,
    code: issued.code,
    amount,
    change: settled.change,
    payments: settled.payments,
  };
}

/* ── Manager approval by PIN ─────────────────────────────────────────────── */

export const REFUND_NO_RECEIPT_ACTION = "refund_no_receipt";

export async function approveTillAction(
  db: SupabaseClient<Database>,
  hostUserId: string,
  staffId: string,
  pin: string,
  action: string,
): Promise<{ token: string } | { error: string }> {
  const { data: staff, error } = await db
    .from("staff_profiles")
    .select("pin_hash")
    .eq("user_id", staffId)
    .maybeSingle();
  if (error) throw new Error("Could not check the manager's PIN.");
  if (!staff?.pin_hash) return { error: "That staff member has no till PIN set." };
  const check = await checkTillPin(pin, staff.pin_hash);
  if (check === "unavailable") return { error: PIN_CHECK_UNAVAILABLE };
  const token = newTillToken();
  const { data: result, error: rpcError } = await db.rpc("finish_till_approval_attempt", {
    p_staff: staffId,
    p_host: hostUserId,
    p_action: action,
    p_expected_hash: staff.pin_hash,
    p_verified: check === "ok",
    p_token_hash: await digestToken(token),
  });
  if (rpcError) throw new Error("Could not record the approval.");
  if (result !== "ok")
    return {
      error:
        result === "locked"
          ? "PIN locked after five attempts. Try again in 15 minutes."
          : "Incorrect PIN, or that staff member cannot approve refunds.",
    };
  return { token };
}

/** A approval token is single use: it is removed the moment it is spent. */
export async function consumeApproval(
  db: SupabaseClient<Database>,
  hostUserId: string,
  token: string,
  action: string,
): Promise<{ staffUserId: string } | null> {
  const hash = await digestToken(token);
  const { data, error } = await db
    .from("till_approvals")
    .delete()
    .eq("token_hash", hash)
    .eq("host_user_id", hostUserId)
    .eq("action", action)
    .gt("expires_at", new Date().toISOString())
    .select("staff_user_id")
    .maybeSingle();
  if (error) throw new Error("Could not check the manager approval.");
  return data ? { staffUserId: data.staff_user_id } : null;
}

/* ── Refunds and returns ─────────────────────────────────────────────────── */

const saleLineFrom = (raw: unknown): SaleLineForRefund[] => {
  const rows = Array.isArray(raw) ? raw : [];
  return rows
    .map((entry) => {
      const line = (entry ?? {}) as Record<string, unknown>;
      return {
        variantId: String(line.variantId ?? ""),
        sku: String(line.sku ?? ""),
        name: String(line.name ?? "Product"),
        detail: String(line.detail ?? ""),
        unit: String(line.unit ?? "piece"),
        quantity: Number(line.quantity ?? 0),
        lineTotal: Number(line.lineTotal ?? 0),
      };
    })
    .filter((line) => line.variantId && line.quantity > 0);
};

export async function loadSaleForRefund(
  db: SupabaseClient<Database>,
  receiptNo: string,
): Promise<
  | { sale: SaleForRefund; already: Record<string, number>; alreadyTotal: number }
  | { error: string }
> {
  const clean = receiptNo.trim().toUpperCase();
  if (!clean) return { error: "Enter the receipt number." };
  const { data: row, error } = await db
    .from("till_sales")
    .select(
      "id,receipt_no,created_at,total,currency,payment_method,staff_name,customer_name,customer_id,vat_applied,lines",
    )
    .ilike("receipt_no", clean)
    .maybeSingle();
  if (error) throw new Error("Could not look up the receipt.");
  if (!row) return { error: `No sale found for receipt ${clean}.` };
  const { data: refunds, error: refundError } = await db
    .from("till_refunds")
    .select("lines,total")
    .eq("sale_id", row.id)
    .limit(200);
  if (refundError) throw new Error("Could not load this sale's refunds.");
  return {
    sale: {
      id: row.id,
      receiptNo: row.receipt_no,
      createdAt: row.created_at,
      total: Number(row.total),
      currency: row.currency as SaleForRefund["currency"],
      paymentMethod: row.payment_method,
      staffName: row.staff_name,
      customerName: row.customer_name,
      customerId: row.customer_id,
      vatApplied: row.vat_applied,
      lines: saleLineFrom(row.lines),
    },
    already: refundedQuantities(
      (refunds ?? []).map((r) => ({
        lines: saleLineFrom(r.lines).map((l) => ({ variantId: l.variantId, quantity: l.quantity })),
      })),
    ),
    alreadyTotal: (refunds ?? []).reduce((sum, r) => sum + Number(r.total), 0),
  };
}

export type RefundReceipt = {
  refundNo: string;
  createdAt: string;
  receiptNo: string;
  staffName: string;
  approverName: string;
  destination: RefundDestination;
  method: RefundMethod;
  currency: TillCurrency;
  total: number;
  credit: number;
  restock: RestockChoice;
  customerName: string;
  note: string;
  lines: {
    variantId: string;
    name: string;
    detail: string;
    sku: string;
    quantity: number;
    unit: string;
    refund: number;
  }[];
};

export type RefundInput = {
  refundId: string;
  receiptNo: string;
  requests: RefundRequest[];
  /** Only used when there is no receipt: the amount staff are refunding. */
  goodwillAmount: number | null;
  destination: RefundDestination;
  restock: RestockChoice;
  customerId: string | null;
  note: string;
  approvalToken: string | null;
};

/**
 * Posts a return. With a receipt the amount is worked out here from the sale, never
 * taken from the screen. Without one, a manager's PIN is required and the refund can
 * never exceed what the same items cost at the till today.
 */
export async function postRefund(
  t: Awaited<ReturnType<typeof requireTill>>,
  data: RefundInput,
): Promise<RefundReceipt | { error: string }> {
  const { convertTillMoney } = await import("./till-discount");
  const db = t.db;
  const rules = await priceRules(db);
  const receiptNo = data.receiptNo.trim().toUpperCase();
  let sale: SaleForRefund | null = null;
  let lines: RefundReceipt["lines"] = [];
  let total = 0;
  let currency: TillCurrency = "LKR";
  let approverId: string | null = null;
  let approverName = "";

  if (receiptNo) {
    const found = await loadSaleForRefund(db, receiptNo);
    if ("error" in found) return { error: found.error };
    sale = found.sale;
    if (!withinReturnWindow(sale.createdAt))
      return {
        error: `This sale is ${daysSince(sale.createdAt)} days old — returns are accepted for 14 days.`,
      };
    const quote = refundQuote(sale, data.requests, found.already, found.alreadyTotal);
    if ("error" in quote) return { error: quote.error };
    lines = quote.lines.map((line) => ({
      variantId: line.variantId,
      name: line.name,
      detail: line.detail,
      sku: line.sku,
      quantity: line.quantity,
      unit: line.unit,
      refund: line.refund,
    }));
    total = quote.total;
    currency = sale.currency;
  } else {
    if (!data.approvalToken)
      return { error: "A refund without a receipt needs a manager's PIN." };

    const items = await loadTillItems(db, t.register.location_id, {
      ids: data.requests.map((r) => r.variantId),
    });
    for (const request of data.requests) {
      const item = items.items.find((i) => i.id === request.variantId);
      if (!item) return { error: "One of the returned products is no longer on sale." };
      if (!(request.quantity > 0)) continue;
      const worth = tillPrice(item.usd * request.quantity, "LKR", rules);
      if (worth === null) return { error: "No LKR exchange rate saved for this product." };
      lines.push({
        variantId: item.id,
        name: item.name,
        detail: [item.size, item.colour].filter(Boolean).join(" · "),
        sku: item.sku,
        quantity: request.quantity,
        unit: item.unit,
        refund: worth,
      });
    }
    if (!lines.length) return { error: "Choose the items being returned." };
    const amount = Math.round(Number(data.goodwillAmount ?? 0) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) return { error: "Enter the amount to refund." };
    const ceiling = Math.round(lines.reduce((sum, line) => sum + line.refund, 0) * 100) / 100;
    if (amount > ceiling + 0.01)
      return {
        error: `The refund cannot be more than LKR ${ceiling.toLocaleString("en-GB")}, what these items cost at the till today.`,
      };
    total = amount;
    // Spend the single-use approval only once every check has passed.
    const approved = await consumeApproval(
      db,
      t.session.host_user_id,
      data.approvalToken,
      REFUND_NO_RECEIPT_ACTION,
    );
    if (!approved)
      return { error: "The manager approval has expired. Ask for the PIN again." };
    approverId = approved.staffUserId;
    const { data: approver } = await db
      .from("staff_profiles")
      .select("display_name")
      .eq("user_id", approverId)
      .maybeSingle();
    approverName = approver?.display_name ?? "Manager";
  }

  let credit = 0;
  if (data.destination === "store_credit") {
    if (!data.customerId) return { error: "Choose a saved customer for store credit." };
    const held = await customerCredit(db, data.customerId);
    if ("error" in held) return { error: held.error };
    const converted = convertTillMoney(total, currency, "LKR", rules);
    if (converted === null) return { error: "No LKR exchange rate saved." };
    credit = converted;
  }
  if (data.restock !== "none" && !lines.length)
    return { error: "Choose the items going back into stock." };

  const { data: refundNo, error } = await db.rpc("post_till_refund", {
    p_refund: {
      id: data.refundId,
      sale_id: sale?.id ?? null,
      receipt_no: sale?.receiptNo ?? "",
      register_id: t.register.id,
      location_id: t.register.location_id,
      staff_user_id: t.session.staff_user_id,
      staff_name: t.staffName,
      approver_user_id: approverId,
      approver_name: approverName,
      customer_id: data.customerId,
      destination: data.destination,
      method: refundMethodFor(sale, data.destination),
      currency,
      total,
      credit_lkr: credit,
      restock: data.restock,
      lines,
      note: data.note.trim().slice(0, 200),
    },
  });
  if (error || !refundNo) {
    console.error("post_till_refund", error);
    return {
      error:
        error?.message && /returned|older than|add up|needs/i.test(error.message)
          ? error.message
          : "Could not post the refund.",
    };
  }
  const { data: row } = await db
    .from("till_refunds")
    .select("created_at")
    .eq("id", data.refundId)
    .maybeSingle();
  const { data: customer } = data.customerId
    ? await db.from("customers").select("name").eq("id", data.customerId).maybeSingle()
    : { data: null };
  return {
    refundNo,
    createdAt: row?.created_at ?? new Date().toISOString(),
    receiptNo: sale?.receiptNo ?? "",
    staffName: t.staffName,
    approverName,
    destination: data.destination,
    method: refundMethodFor(sale, data.destination),
    currency,
    total,
    credit,
    restock: data.restock,
    customerName: customer?.name ?? "",
    note: data.note.trim(),
    lines,
  };
}

export type RefundSaleMatch = {
  receiptNo: string;
  createdAt: string;
  total: number;
  currency: string;
  customerName: string;
  staffName: string;
  items: string;
};

/**
 * Helps staff find a receipt that is only partly readable: matches any words against
 * the receipt number, customer, staff, products, SKUs and total, within the 14-day return window.
 */
export async function searchSalesForRefund(
  db: SupabaseClient<Database>,
  query: string,
  day: string,
): Promise<RefundSaleMatch[]> {
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  let q = db
    .from("till_sales")
    .select("receipt_no,created_at,total,currency,customer_name,staff_name,lines")
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(1000);
  if (day) {
    const start = new Date(`${day}T00:00:00+05:30`);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    q = q.gte("created_at", start.toISOString()).lt("created_at", end.toISOString());
  }
  const { data, error } = await q;
  if (error) throw new Error("Could not search the sales.");
  const words = query.toLowerCase().replace(/,/g, "").split(/\s+/).filter(Boolean);
  return (data ?? [])
    .map((row) => {
      const lines = saleLineFrom(row.lines);
      const total = Number(row.total);
      const hay = [
        row.receipt_no,
        row.customer_name,
        row.staff_name,
        total.toFixed(2),
        String(Math.round(total)),
        ...lines.flatMap((l) => [l.name, l.sku, l.detail]),
      ]
        .join(" ")
        .toLowerCase();
      return { row, lines, total, hay };
    })
    .filter((r) => words.every((w) => r.hay.includes(w)))
    .slice(0, 20)
    .map(({ row, lines, total }) => ({
      receiptNo: row.receipt_no,
      createdAt: row.created_at,
      total,
      currency: row.currency,
      customerName: row.customer_name,
      staffName: row.staff_name,
      items: lines.map((l) => `${l.quantity}× ${l.name}`).join(", "),
    }));
}
