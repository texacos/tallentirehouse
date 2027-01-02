// Server functions for the variant editor: SKU checks, stock by location, inactive
// variants, product SKU regeneration, templates and abbreviations. Administrators only.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin, generateSku, loose, mapRow, PRODUCT_COLUMNS, writeAudit, writeRevision } from "./admin-products.server";
import type { AdminProduct } from "./admin-products.types";
import { prefixRenames } from "./variant-rules";
import {
  abbreviationSchema,
  mapTemplate,
  variantTemplateSchema,
  type VariantAbbreviation,
  type VariantTemplate,
} from "./variant-templates";

const adminDb = async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return loose(supabaseAdmin);
};
const email = (claims: unknown): string => {
  const c = (claims ?? {}) as Record<string, unknown>;
  return typeof c["email"] === "string" ? c["email"] : "admin";
};

/** Which of these SKUs are already taken (products, any variant, old barcodes). */
export const adminCheckVariantSkus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ productId: z.string().uuid().nullable(), entries: z.array(z.object({ sku: z.string().trim().min(1).max(60), original: z.string().max(60).default("") })).max(200) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(loose(context.supabase), context.userId);
    const { findSkuConflicts, loadVariantRows } = await import("./variant-identity.server");
    const db = await adminDb();
    const rows = data.productId ? await loadVariantRows(db, data.productId) : [];
    const own = (sku: string) => rows.find((r) => r.sku.toUpperCase() === sku.trim().toUpperCase())?.id;
    const entries = data.entries
      // An unchanged saved SKU is not a clash with itself.
      .filter((e) => !(e.original && own(e.original) && e.original.toUpperCase() === e.sku.toUpperCase()))
      .map((e) => {
        const id = own(e.original) ?? own(e.sku);
        return id && e.original ? { sku: e.sku, ownVariantId: id } : { sku: e.sku };
      });
    return findSkuConflicts(db, entries);
  });

const levelOf = (levels: Array<{ on_hand: number; reserved: number; damaged: number; locations: { code: string; name: string } | null }>) =>
  levels.map((l) => ({
    code: l.locations?.code ?? "",
    name: l.locations?.name ?? "",
    onHand: Number(l.on_hand),
    reserved: Number(l.reserved),
    damaged: Number(l.damaged),
  }));

/** Authoritative stock per variant and location, plus inactive variants, for one product. */
export const adminVariantOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ productId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(loose(context.supabase), context.userId);
    const db = await adminDb();
    const [variants, locations, holds] = await Promise.all([
      db.from("product_variants")
        .select("id,sku,size,colour,material,attributes,price_usd,weight_kg,image,unit,is_active,is_default,label_reprint_needed,label_printed_at,inventory_levels(on_hand,reserved,damaged,locations(code,name))")
        .eq("product_id", data.productId).order("sort_order").limit(500),
      db.from("locations").select("code,name").eq("is_active", true).order("code"),
      db.from("stock_holds").select("variant_id,quantity,locations(code),product_variants!inner(product_id)").eq("product_variants.product_id", data.productId).gt("expires_at", new Date().toISOString()).limit(1000),
    ]);
    if (variants.error || locations.error || holds.error) throw new Error("Could not load variant stock.");
    const held = new Map<string, number>();
    const heldAt = new Map<string, number>();
    for (const h of (holds.data ?? []) as unknown as Array<{ variant_id: string; quantity: number; locations: { code: string } | Array<{ code: string }> | null }>) {
      held.set(h.variant_id, (held.get(h.variant_id) ?? 0) + Number(h.quantity));
      const location = Array.isArray(h.locations) ? h.locations[0] : h.locations;
      const key = `${h.variant_id}:${location?.code ?? ""}`;
      heldAt.set(key, (heldAt.get(key) ?? 0) + Number(h.quantity));
    }
    return {
      locations: (locations.data ?? []) as Array<{ code: string; name: string }>,
      variants: ((variants.data ?? []) as unknown as Array<Record<string, unknown>>).map((v) => {
        const levels = levelOf((v["inventory_levels"] ?? []) as never).map(l => ({ ...l, held: heldAt.get(`${String(v["id"])}:${l.code}`) ?? 0 }));
        const onHand = levels.reduce((n, l) => n + l.onHand, 0);
        const heldQty = held.get(String(v["id"])) ?? 0;
        return {
          id: String(v["id"]),
          sku: String(v["sku"]),
          size: String(v["size"] ?? ""),
          colour: String(v["colour"] ?? ""),
          material: String(v["material"] ?? ""),
          price: Number(v["price_usd"] ?? 0),
          attributes: (v["attributes"] ?? {}) as Record<string, string>,
          weight_kg: Number(v["weight_kg"] ?? 0),
          image: String(v["image"] ?? ""),
          unit: String(v["unit"] ?? "piece"),
          isActive: v["is_active"] === true,
          isDefault: v["is_default"] === true,
          reprintNeeded: v["label_reprint_needed"] === true,
          labelPrinted: v["label_printed_at"] != null,
          levels,
          onHand,
          held: heldQty,
          available: Math.max(0, levels.reduce((n, l) => n + l.onHand - l.reserved - l.damaged, 0) - heldQty),
        };
      }),
    };
  });

/** Why these saved variants cannot be deactivated right now (empty = allowed). Rechecked again on save. */
export const adminVariantRemovalCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ productId: z.string().uuid(), skus: z.array(z.string().min(1).max(60)).min(1).max(200) }).parse(d))
  .handler(async ({ data, context }): Promise<Array<{ sku: string; reasons: string[] }>> => {
    await assertAdmin(loose(context.supabase), context.userId);
    const { deactivationBlocks, loadVariantRows } = await import("./variant-identity.server");
    const db = await adminDb();
    const rows = (await loadVariantRows(db, data.productId)).filter((r) => !r.is_default && data.skus.includes(r.sku));
    return [...(await deactivationBlocks(db, rows)).entries()].map(([sku, reasons]) => ({ sku, reasons }));
  });

/** Sets the counted quantity of one variant at one location (ledger + audit entry). */
export const adminAdjustVariantStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ variantId: z.string().uuid(), location: z.string().min(1).max(20), quantity: z.number().finite().min(0).max(10_000_000), note: z.string().trim().min(3, "Give a reason").max(300) }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(loose(context.supabase), context.userId);
    const { error } = await context.supabase.rpc("adjust_variant_stock", { p_variant: data.variantId, p_location: data.location, p_quantity: data.quantity, p_note: data.note });
    if (error) {
      const known = ["Piece quantities must be whole numbers", "Quantity is below reserved and damaged stock", "Enter a valid quantity", "Choose a valid location", "Product variant is unavailable"].find((m) => error.message.includes(m));
      if (!known) console.error("[variant-stock]", error.message);
      throw new Error(known ? `${known}.` : "Could not correct the stock. Refresh and try again.");
    }
    return { ok: true };
  });

/** Suggested SKU for a product that has not been saved yet. */
export const adminSuggestSku = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ categories: z.array(z.string().max(80)).max(20), colour: z.string().max(60).default(""), brand: z.string().max(80).default("") }).parse(d))
  .handler(async ({ data, context }): Promise<{ sku: string }> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    if (!data.categories[0]) return { sku: "" };
    return { sku: await generateSku(db, data) };
  });

type RegenPreview = {
  current: string;
  proposed: string;
  changed: boolean;
  variants: Array<{ label: string; sku: string; proposed: string | null; labelPrinted: boolean }>;
  labelPrinted: boolean;
};

async function regenPreview(db: ReturnType<typeof loose>, slug: string): Promise<{ product: AdminProduct; raw: Record<string, unknown>; preview: RegenPreview }> {
  const { data: raw, error } = await db.from("products").select(PRODUCT_COLUMNS).eq("slug", slug).maybeSingle();
  if (error || !raw) throw new Error("Product not found. Save it first.");
  const product = mapRow(raw as Record<string, unknown>);
  const proposed = await generateSku(db, { categories: product.categories, colour: product.colour, brand: product.brand }, { currentSku: product.sku, excludeSlug: product.slug });
  const admin = await adminDb();
  const { data: printed } = await admin.from("product_variants").select("sku,label_printed_at").eq("product_id", product.id).limit(500);
  const wasPrinted = (sku: string) => ((printed ?? []) as Array<{ sku: string; label_printed_at: string | null }>).some((r) => r.sku === sku && r.label_printed_at != null);
  const renames = new Map(prefixRenames(product.sku, proposed, product.variants.map((v) => v.sku)).map((r) => [r.from, r.to]));
  return {
    product,
    raw: raw as Record<string, unknown>,
    preview: {
      current: product.sku,
      proposed,
      changed: proposed !== product.sku,
      labelPrinted: wasPrinted(product.sku),
      variants: product.variants.map((v) => ({
        label: [v.size, v.colour, v.material].filter(Boolean).join(" · "),
        sku: v.sku,
        proposed: renames.get(v.sku) ?? null,
        labelPrinted: wasPrinted(v.sku),
      })),
    },
  };
}

export const adminSkuRegenerationPreview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug: z.string().min(1).max(120) }).parse(d))
  .handler(async ({ data, context }): Promise<RegenPreview> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    return (await regenPreview(db, data.slug)).preview;
  });

/** Applies a previewed, confirmed SKU regeneration. Everything is renamed in place. */
export const adminRegenerateSku = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ slug: z.string().min(1).max(120), expected: z.string().min(1).max(60), updateVariantPrefixes: z.boolean() }).parse(d))
  .handler(async ({ data, context }): Promise<AdminProduct> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { product, raw, preview } = await regenPreview(db, data.slug);
    if (!preview.changed) throw new Error("The SKU already matches this product's category, design and colour.");
    if (preview.proposed !== data.expected) throw new Error("The proposed SKU has changed. Review the preview again.");
    const { findSkuConflicts, loadVariantRows, renameVariantRows } = await import("./variant-identity.server");
    const admin = await adminDb();
    const rows = await loadVariantRows(admin, product.id);
    const renames = data.updateVariantPrefixes ? preview.variants.flatMap((v) => (v.proposed ? [{ from: v.sku, to: v.proposed }] : [])) : [];
    const defaultRow = rows.find((r) => r.is_default && r.sku === product.sku);
    const conflicts = await findSkuConflicts(admin, [
      { sku: preview.proposed, ...(defaultRow ? { ownVariantId: defaultRow.id } : {}) },
      ...renames.map((r) => ({ sku: r.to, ownVariantId: rows.find((x) => x.sku === r.from)?.id ?? "" })),
    ]);
    if (conflicts.length) throw new Error(conflicts[0]!.reason);
    const back = renames.map((r) => ({ from: r.to, to: r.from }));
    await renameVariantRows(admin, product.id, renames);
    const all = [...renames, ...(defaultRow ? [{ from: product.sku, to: preview.proposed }] : [])];
    if (defaultRow) {
      // The simple product's own stock record is renamed in place, so its stock and history stay with it.
      const { error } = await admin.from("product_variants").update({ sku: preview.proposed }).eq("id", defaultRow.id);
      if (error) {
        await renameVariantRows(admin, product.id, back);
        throw new Error("Could not regenerate the SKU.");
      }
    }
    const to = new Map(renames.map((r) => [r.from, r.to]));
    const variants = (Array.isArray(raw["variants"]) ? (raw["variants"] as Array<Record<string, unknown>>) : []).map((v) => ({ ...v, sku: to.get(String(v["sku"])) ?? v["sku"] }));
    const { data: updated, error } = await db.from("products").update({ sku: preview.proposed, variants }).eq("id", product.id).select(PRODUCT_COLUMNS).single();
    if (error) {
      console.error("[variants] SKU regeneration failed", error);
      if (defaultRow) await admin.from("product_variants").update({ sku: product.sku }).eq("id", defaultRow.id);
      await renameVariantRows(admin, product.id, back);
      throw new Error("Could not regenerate the SKU.");
    }
    await writeRevision(db, { productId: product.id, slug: product.slug, snapshot: raw, changedFields: ["sku", ...(renames.length ? ["variants"] : [])], actorId: context.userId, actorLabel: email(context.claims), action: "update" });
    await writeAudit(db, {
      actorId: context.userId,
      actorLabel: email(context.claims),
      action: "product.sku_regenerate",
      entityId: product.id,
      summary: `Regenerated SKU of "${product.name}": ${product.sku} → ${preview.proposed}${renames.length ? ` (${renames.length} variant SKUs updated)` : ""}`,
      details: { renames: all },
    });
    return mapRow(updated as Record<string, unknown>);
  });

// ---------- Templates and abbreviations ----------

const T_COLS = "id,name,category_slugs,rows,sku_attributes,inherit_image,is_archived,updated_at";

export const adminVariantTemplates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ templates: VariantTemplate[]; abbreviations: VariantAbbreviation[] }> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const [t, a] = await Promise.all([
      db.from("variant_templates").select(T_COLS).order("name").limit(500),
      db.from("variant_abbreviations").select("id,kind,value,code,is_active").order("kind").order("value").limit(1000),
    ]);
    if (t.error || a.error) throw new Error("Could not load variant templates");
    return {
      templates: ((t.data ?? []) as Array<Record<string, unknown>>).map(mapTemplate),
      abbreviations: (a.data ?? []) as VariantAbbreviation[],
    };
  });

export const adminSaveVariantTemplate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => variantTemplateSchema.parse(d))
  .handler(async ({ data, context }): Promise<VariantTemplate> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { id, ...rest } = data;
    const q = id ? db.from("variant_templates").update(rest).eq("id", id) : db.from("variant_templates").insert({ ...rest, created_by: context.userId });
    const { data: row, error } = await q.select(T_COLS).single();
    if (error) throw new Error("Could not save the template");
    return mapTemplate(row as Record<string, unknown>);
  });

export const adminSaveAbbreviation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => abbreviationSchema.parse(d))
  .handler(async ({ data, context }): Promise<VariantAbbreviation> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { id, ...rest } = data;
    const q = id ? db.from("variant_abbreviations").update(rest).eq("id", id) : db.from("variant_abbreviations").insert(rest);
    const { data: row, error } = await q.select("id,kind,value,code,is_active").single();
    if (error) throw new Error(error.code === "23505" ? `An abbreviation for "${data.value}" already exists` : "Could not save the abbreviation");
    return row as VariantAbbreviation;
  });
