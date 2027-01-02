// Server-only: turns an incoming variant list into a safe save.
// Saved SKUs are identity: they are kept, renamed in place only after confirmation,
// and a variant with stock or open dependencies is never switched off.
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  planVariantSave,
  VariantSaveError,
  type Abbreviation,
  type IncomingVariant,
} from "./variant-rules";
import { TEMP_SKU_PREFIX } from "./variant-sku";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = SupabaseClient<any, any, any>;
type Level = { on_hand: number; reserved: number; damaged: number; locations: { code: string; name: string } | null };
type Row = { id: string; sku: string; is_active: boolean; is_default: boolean; size: string; colour: string; material: string; inventory_levels: Level[] };

const like = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

async function admin(): Promise<Db> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin as unknown as Db;
}

export async function loadVariantRows(db: Db, productId: string): Promise<Row[]> {
  const { data, error } = await db
    .from("product_variants")
    .select("id,sku,is_active,is_default,size,colour,material,inventory_levels(on_hand,reserved,damaged,locations(code,name))")
    .eq("product_id", productId)
    .order("sort_order")
    .limit(500);
  if (error) throw new Error("Could not check this product's variants");
  return (data ?? []) as unknown as Row[];
}

export async function loadAbbreviations(db: Db): Promise<Abbreviation[]> {
  const { data } = await db.from("variant_abbreviations").select("kind,value,code,is_active").eq("is_active", true).limit(1000);
  return (data ?? []) as Abbreviation[];
}

export type SkuConflict = { sku: string; reason: string };

/**
 * Checks proposed SKUs against every product, every variant (active or not) and old
 * barcodes that still scan. `ownVariantId` is the variant receiving the SKU, if saved.
 */
export async function findSkuConflicts(
  db: Db,
  entries: Array<{ sku: string; ownVariantId?: string }>,
): Promise<SkuConflict[]> {
  const out: SkuConflict[] = [];
  for (const entry of entries) {
    const sku = entry.sku.trim();
    if (!sku) continue;
    const [products, variants, aliases] = await Promise.all([
      db.from("products").select("name,sku").ilike("sku", like(sku)).limit(1),
      db.from("product_variants").select("id,sku,is_active,products(name)").ilike("sku", like(sku)).limit(3),
      db.from("variant_barcode_aliases").select("code,variant_id").ilike("code", like(sku)).limit(3),
    ]);
    if (products.error || variants.error || aliases.error) throw new Error("Could not check SKU availability");
    const product = (products.data ?? [])[0] as { name: string } | undefined;
    const variant = ((variants.data ?? []) as unknown as Array<{ id: string; is_active: boolean; products: { name: string } | null }>).find(
      (v) => v.id !== entry.ownVariantId,
    );
    const alias = ((aliases.data ?? []) as Array<{ variant_id: string }>).find((a) => a.variant_id !== entry.ownVariantId);
    if (variant)
      out.push({ sku, reason: `SKU "${sku}" is already used by ${variant.is_active ? "a" : "an inactive"} variant of "${variant.products?.name ?? "another product"}".` });
    else if (product) out.push({ sku, reason: `SKU "${sku}" is already used by the product "${product.name}".` });
    else if (alias) out.push({ sku, reason: `SKU "${sku}" is an old barcode that still scans for another item.` });
  }
  return out;
}

const qty = (n: number) => String(Math.round(Number(n) * 10) / 10);

/** Reasons a saved variant must stay active: stock anywhere, checkout holds, open orders, parked till baskets. */
export async function deactivationBlocks(db: Db, rows: Row[]): Promise<Map<string, string[]>> {
  const blocks = new Map<string, string[]>();
  const add = (sku: string, reason: string) => blocks.set(sku, [...(blocks.get(sku) ?? []), reason]);
  if (!rows.length) return blocks;
  for (const row of rows) {
    for (const level of row.inventory_levels ?? []) {
      const where = level.locations?.name ?? "a location";
      if (Number(level.on_hand) !== 0) add(row.sku, `${qty(level.on_hand)} in stock at ${where}`);
      if (Number(level.reserved) !== 0) add(row.sku, `${qty(level.reserved)} reserved at ${where}`);
      if (Number(level.damaged) !== 0) add(row.sku, `${qty(level.damaged)} damaged at ${where}`);
    }
  }
  const ids = rows.map((r) => r.id);
  const skus = rows.map((r) => r.sku);
  const [holds, orders, identityOrders, baskets] = await Promise.all([
    db.from("stock_holds").select("variant_id").in("variant_id", ids).gt("expires_at", new Date().toISOString()).limit(500),
    db.from("order_items").select("sku,orders!inner(order_number,status,fulfilment_status)").in("sku", skus).limit(500),
    db.from("order_items").select("sku,variant_id,orders!inner(order_number,status,fulfilment_status)").in("variant_id", ids).limit(500),
    db.from("till_held_baskets").select("name,lines").limit(500),
  ]);
  if (holds.error || orders.error || identityOrders.error || baskets.error) throw new Error("Could not check what still depends on these variants");
  for (const h of (holds.data ?? []) as Array<{ variant_id: string }>) {
    const row = rows.find((r) => r.id === h.variant_id);
    if (row && !(blocks.get(row.sku) ?? []).includes("held by a checkout in progress")) add(row.sku, "held by a checkout in progress");
  }
  for (const o of [...(orders.data ?? []), ...(identityOrders.data ?? [])] as unknown as Array<{ sku: string; variant_id?: string; orders: { order_number: string; status: string; fulfilment_status: string } }>) {
    const open = o.orders.status === "pending" || (o.orders.status === "paid" && !["shipped", "completed"].includes(o.orders.fulfilment_status));
    if (open) add(rows.find(r => r.id === o.variant_id)?.sku ?? o.sku, `open order ${o.orders.order_number}`);
  }
  for (const b of (baskets.data ?? []) as Array<{ name: string; lines: unknown }>) {
    const lines = Array.isArray(b.lines) ? (b.lines as Array<{ variantId?: string }>) : [];
    for (const row of rows) if (lines.some((l) => l.variantId === row.id)) add(row.sku, `in the parked till basket "${b.name}"`);
  }
  return blocks;
}

/** Renames variant records in place so IDs, stock, history and old barcodes (as aliases) are kept. */
export async function renameVariantRows(db: Db, productId: string, renames: Array<{ from: string; to: string }>): Promise<void> {
  if (!renames.length) return;
  const tmp = (s: string) => `${TEMP_SKU_PREFIX}${productId}__${s}`;
  const restore = async () => {
    for (const r of renames) await db.from("product_variants").update({ sku: r.from }).eq("product_id", productId).eq("sku", tmp(r.from));
  };
  for (const r of renames) {
    const { error } = await db.from("product_variants").update({ sku: tmp(r.from) }).eq("product_id", productId).eq("sku", r.from);
    if (error) {
      await restore();
      throw new Error("Could not update variant SKUs");
    }
  }
  for (const r of renames) {
    const { data, error } = await db.from("product_variants").update({ sku: r.to }).eq("product_id", productId).eq("sku", tmp(r.from)).select("id");
    if (error || !data?.length) {
      console.error("[variants] SKU rename failed", error);
      // Put every code back so a half-finished rename never leaves a throwaway code as a barcode.
      for (const done of renames) await db.from("product_variants").update({ sku: tmp(done.from) }).eq("product_id", productId).eq("sku", done.to);
      await restore();
      throw new VariantSaveError(`SKU "${r.to}" could not be assigned. It may already be in use.`);
    }
  }
  // The temporary codes must not stay behind as scannable aliases.
  await db.from("variant_barcode_aliases").delete().like("code", `${like(TEMP_SKU_PREFIX)}%`);
}

const TRANSIENT = ["original_sku", "reactivate", "key", "duplicate_suffix"] as const;

/**
 * The single path every product save uses for variants. Returns the list to store.
 * Stock of saved variants is not taken from the caller; the database keeps it authoritative.
 */
export async function resolveVariants<T extends IncomingVariant & { stock: number }>(input: {
  productId: string | null;
  parentSku: string;
  productColour: string;
  incoming: T[];
  confirmSkuChanges: boolean;
}): Promise<Array<Record<string, unknown>>> {
  const db = await admin();
  const all = input.productId ? await loadVariantRows(db, input.productId) : [];
  const rows = all.filter((r) => !r.is_default);
  if (!input.incoming.length && !rows.some((r) => r.is_active)) return [];
  const plan = planVariantSave({
    parentSku: input.parentSku,
    productColour: input.productColour,
    rows,
    incoming: input.incoming,
    confirmSkuChanges: input.confirmSkuChanges,
    abbreviations: await loadAbbreviations(db),
  });
  const bySku = new Map(rows.map((r) => [r.sku, r]));
  const conflicts = await findSkuConflicts(db, [
    ...plan.created.map((sku) => ({ sku })),
    ...plan.renames.map((r) => ({ sku: r.to, ownVariantId: bySku.get(r.from)?.id ?? "" })),
  ]);
  // A rename onto another variant of the same product is a clash too, unless that is the variant itself.
  if (conflicts.length) throw new VariantSaveError(conflicts[0]!.reason);
  if (plan.removed.length) {
    const blocks = await deactivationBlocks(db, rows.filter((r) => plan.removed.includes(r.sku)));
    const first = [...blocks.entries()][0];
    if (first) {
      const row = bySku.get(first[0]);
      throw new VariantSaveError(`"${row?.size || first[0]}" (${first[0]}) cannot be deactivated: ${first[1].join("; ")}.`);
    }
  }
  if (input.productId) await renameVariantRows(db, input.productId, plan.renames);
  const renamedFrom = new Map(plan.renames.map((r) => [r.to, r.from]));
  return plan.variants.map((v) => {
    const clean: Record<string, unknown> = { ...v };
    for (const k of TRANSIENT) delete clean[k];
    const saved = bySku.get(renamedFrom.get(v.sku) ?? v.sku);
    if (saved) clean["stock"] = (saved.inventory_levels ?? []).reduce((n, l) => n + Number(l.on_hand), 0);
    return clean;
  });
}

export function variantErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof VariantSaveError) return error.message;
  const message = String((error as { message?: unknown } | null)?.message ?? "");
  const blocked = /VARIANT_IN_USE: (.+)$/m.exec(message);
  return blocked ? `Variant ${blocked[1]} still has stock or a checkout hold and cannot be deactivated.` : fallback;
}
