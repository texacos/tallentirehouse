import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { validVariantPrice } from "./variant-calculations";
import { priceRules } from "./till.server";
import type { LabelRates, LabelRow, LabelSearch } from "./print-templates";

type Db = SupabaseClient<Database>;

/** Label printing is for owners/admins and managers. */
export async function assertLabelAccess(db: Db, userId: string) {
  const { data, error } = await db.from("user_roles").select("role").eq("user_id", userId).in("role", ["admin", "owner", "manager"]);
  if (error) throw new Error("Permission check failed");
  if (!data?.length) throw new Error("Not authorised");
}

export type { LabelRow, LabelSearch } from "./print-templates";

const SELECT =
  "id,product_id,sku,barcode,size,colour,unit,price_usd,attributes,is_default,label_reprint_needed,label_printed_at,products!inner(name,categories,collection,price,sale_price,import_batch_id)";

export async function searchLabelItems(db: Db, q: LabelSearch): Promise<{ rows: LabelRow[]; batchAt: string | null; truncated: boolean }> {
  let batchAt: string | null = null;
  let query = db.from("product_variants").select(SELECT).eq("is_active", true).order("sku").limit(400);
  if (q.code) {
    const code = q.code.trim();
    const { data: alias } = await db.from("variant_barcode_aliases").select("variant_id").eq("code", code).maybeSingle();
    query = alias ? query.eq("id", alias.variant_id) : query.or(`barcode.eq.${code.replace(/[,()]/g, "")},sku.ilike.${code.replace(/[,()%]/g, "")}`);
  } else {
    if (q.preset === "reprint") query = query.eq("label_reprint_needed", true);
    if (q.preset === "latestImport") {
      const { data: b } = await db.from("product_import_batches").select("id,created_at").order("created_at", { ascending: false }).limit(1).maybeSingle();
      if (!b) return { rows: [], batchAt: null, truncated: false };
      batchAt = b.created_at;
      query = query.eq("products.import_batch_id", b.id);
    }
    if (q.categories?.length) query = query.overlaps("products.categories", q.categories);
    const s = (q.search ?? "").replace(/[^\p{L}\p{N}\s-]/gu, " ").trim();
    if (s) {
      const like = `%${s}%`;
      const { data: prods } = await db.from("products").select("id").or(`name.ilike.${like},collection.ilike.${like},colour.ilike.${like},sku.ilike.${like}`).limit(1000);
      const ids = (prods ?? []).map((p) => p.id);
      query = query.or(`sku.ilike.${like},colour.ilike.${like},size.ilike.${like}${ids.length ? `,product_id.in.(${ids.join(",")})` : ""}`);
    }
  }
  const { data, error } = await query;
  if (error) throw new Error("Could not search products.");
  const variants = (data ?? []).filter(v => v.is_default || validVariantPrice({ price: Number(v.price_usd), attributes: v.attributes as Record<string, string> }));
  const levels = new Map<string, { shop: number; studio: number }>();
  if (variants.length) {
    const { data: locs } = await db.from("locations").select("id,code");
    const code = new Map((locs ?? []).map((l) => [l.id, l.code]));
    const { data: lv } = await db.from("inventory_levels").select("variant_id,location_id,on_hand,reserved,damaged").in("variant_id", variants.map((v) => v.id));
    for (const l of lv ?? []) {
      const cur = levels.get(l.variant_id) ?? { shop: 0, studio: 0 };
      const avail = Math.max(0, Number(l.on_hand) - Number(l.reserved) - Number(l.damaged));
      if (code.get(l.location_id) === "SHOP") cur.shop += avail;
      else if (code.get(l.location_id) === "STUDIO") cur.studio += avail;
      levels.set(l.variant_id, cur);
    }
  }
  let rows: LabelRow[] = variants.map((v) => {
    const p = v.products as unknown as { name: string; categories: string[]; collection: string; price: number; sale_price: number | null };
    const usd = Number(v.is_default ? (p.sale_price ?? v.price_usd ?? p.price) : (v.price_usd ?? p.price));
    const lv = levels.get(v.id) ?? { shop: 0, studio: 0 };
    return {
      variantId: v.id,
      name: p.name,
      variant: [v.size, v.colour].filter(Boolean).join(" / "),
      sku: v.sku,
      barcode: v.barcode || v.sku,
      usd,
      unit: v.unit,
      category: p.categories[0] ?? "",
      design: p.collection ?? "",
      shop: lv.shop,
      studio: lv.studio,
      reprint: v.label_reprint_needed,
      printedAt: v.label_printed_at,
    };
  });
  if (q.minUsd !== undefined) rows = rows.filter((r) => r.usd >= q.minUsd!);
  if (q.maxUsd !== undefined) rows = rows.filter((r) => r.usd <= q.maxUsd!);
  const loc = q.location ?? "any";
  if (q.inStock) rows = rows.filter((r) => (loc === "SHOP" ? r.shop : loc === "STUDIO" ? r.studio : r.shop + r.studio) > 0);
  else if (loc === "SHOP") rows = rows.filter((r) => r.shop > 0);
  else if (loc === "STUDIO") rows = rows.filter((r) => r.studio > 0);
  return { rows: rows.slice(0, 300), batchAt, truncated: rows.length > 300 || variants.length >= 400 };
}

export async function labelRates(db: Db): Promise<LabelRates> {
  const r = await priceRules(db);
  const rule = r.rounding.find((x) => x.currency === "LKR");
  return { lkr: r.lkr, lkrDate: r.lkrDate, increment: rule?.increment ?? 50, mode: rule?.mode ?? "nearest" };
}
