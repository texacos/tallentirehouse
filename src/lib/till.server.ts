import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  canUseTill,
  type PriceRules,
  type TillItem,
  type BasketLine,
  validTillQuantity,
  tillAvailable,
  normalizeScannedCode,
} from "./till.types";
import { digestToken } from "./till-pin.server";
import { calculateTillBasket } from "./till-discount";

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
  const db = await tillDb(userId, client);
  const tokenHash = await digestToken(token);
  const { data: session, error } = await db
    .from("till_unlock_sessions")
    .select("*")
    .eq("token_hash", tokenHash)
    .eq("host_user_id", userId)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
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
  const { error: touchError, data: touched } = await db
    .from("till_unlock_sessions")
    .update({ expires_at: new Date(Date.now() + 300000).toISOString() })
    .eq("token_hash", tokenHash)
    .gt("expires_at", new Date().toISOString())
    .select("token_hash")
    .maybeSingle();
  if (touchError || !touched) throw new Error("Till locked. Please enter your PIN again.");
  return { db, session, register: reg, staffName: p.display_name };
}
export async function priceRules(db: SupabaseClient<Database>): Promise<PriceRules> {
  const [{ data: rates, error }, { data: rounding, error: re }] = await Promise.all([
    db
      .from("currency_rates")
      .select("quote,rate,rate_date")
      .eq("base", "USD")
      .in("quote", ["LKR", "EUR"])
      .order("rate_date", { ascending: false })
      .limit(100),
    db.from("currency_rounding").select("currency,increment,mode").order("currency").limit(100),
  ]);
  if (error || re) throw new Error("Could not load till prices.");
  const l = rates?.find((r) => r.quote === "LKR"),
    e = rates?.find((r) => r.quote === "EUR");
  return {
    lkr: l ? Number(l.rate) : null,
    eur: e ? Number(e.rate) : null,
    lkrDate: l?.rate_date ?? null,
    eurDate: e?.rate_date ?? null,
    rounding: (rounding ?? []).map((r) => ({
      currency: r.currency,
      increment: Number(r.increment),
      mode: r.mode === "up" || r.mode === "down" ? r.mode : "nearest",
    })),
  };
}
async function shopStockedVariantIds(db: SupabaseClient<Database>, shopId: string): Promise<string[]> {
  const ids: string[] = [];
  const batchSize = 1000;
  for (let from = 0; ; from += batchSize) {
    const { data, error } = await db
      .from("inventory_levels")
      .select("variant_id,on_hand,reserved,damaged")
      .eq("location_id", shopId)
      .order("variant_id")
      .range(from, from + batchSize - 1);
    if (error) throw new Error("Could not load Shop stock.");
    for (const level of data ?? []) {
      const available = Number(level.on_hand) - Number(level.reserved) - Number(level.damaged);
      if (available > 0) ids.push(level.variant_id);
    }
    if ((data ?? []).length < batchSize) return ids;
  }
}

export async function loadTillItems(
  db: SupabaseClient<Database>,
  shopId: string,
  options: { search?: string; categories?: string[]; page?: number; ids?: string[] },
) {
  let q = db
    .from("product_variants")
    .select(
      "id,product_id,sku,barcode,size,colour,image,unit,price_usd,is_default,products!inner(name,categories,images,status,price,sale_price,barcode)",
      { count: "exact" },
    )
    .eq("is_active", true)
    .eq("products.status", "published")
    .order("sku");
  if (options.ids) q = q.in("id", options.ids);
  if (options.categories?.length) q = q.overlaps("products.categories", options.categories);
  if (options.search) {
    const clean = options.search.replace(/[^\p{L}\p{N}\s-]/gu, " ").trim();
    // Search product names in one bounded read, and match variant codes/barcodes in the same variant query.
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
  if (!options.ids) {
    const stockedIds = await shopStockedVariantIds(db, shopId);
    if (stockedIds.length === 0) return { items: [], total: 0 };
    q = q.in("id", stockedIds);
  }
  const page = options.page ?? 0;
  const {
    data: rows,
    error,
    count,
  } = await q.range(options.ids ? 0 : page * 60, options.ids ? 199 : page * 60 + 59);
  if (error) throw new Error("Could not load till products.");
  const ids = (rows ?? []).map((r) => r.id);
  const { data: levels, error: le } = ids.length
    ? await db
        .from("inventory_levels")
        .select("variant_id,location_id,on_hand,reserved,damaged")
        .in("variant_id", ids)
        .order("variant_id")
        .limit(1000)
    : { data: [], error: null };
  if (le) throw new Error("Could not load Shop stock.");
  const { data: holds, error: he } = ids.length
    ? await db
        .from("stock_holds")
        .select("variant_id,location_id,quantity")
        .in("variant_id", ids)
        .gt("expires_at", new Date().toISOString())
        .limit(1000)
    : { data: [], error: null };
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
    return {
      id: r.id,
      productId: r.product_id,
      name: product.name,
      sku: r.sku,
      barcode: r.barcode ?? product.barcode,
      size: r.size,
      colour: r.colour,
      image: r.image || product.images[0] || null,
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
  };
}

/** Exact barcode lookup for scanners: current code first, then a retired code kept for old labels. */
export async function findTillItemByCode(
  db: SupabaseClient<Database>,
  shopId: string,
  raw: string,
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
  if (tillAvailable(item) <= 0) return { error: `${item.name} is out of stock at the Shop.` };
  return { item };
}
