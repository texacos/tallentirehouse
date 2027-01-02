// Thin server-function wrappers for the admin products dashboard.
// All heavy lifting lives in admin-products.server.ts (server-fn splitting rule).
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { alignImageAlts } from "./product-image-alts";
import { matchStyle } from "./garment-styles";
import { calculatedProduct } from "./variant-calculations";
import { duplicateProductDraft, variantPriceWarnings, assertDuplicationAddress, publicationPriceReviewNeeded } from "./product-duplication";
import { roundMetres } from "./stock-quantity";
import { z } from "zod";
import {
  adminProductSchema,
  bulkActionSchema,
  listFiltersSchema,
  validSimpleProductStock,
  type AdminProduct,
  type AuditEntry,
  type ProductFacets,
  type ProductImportBatch,
  type ProductStats,
  type RevisionEntry,
} from "./admin-products.types";
import {
  assertAdmin,
  readProductPreview,
  bulkPatch,
  computeMeta,
  copySlug,
  describeBulk,
  diffFields,
  duplicateSkuMessage,
  isUniqueViolation,
  generateSku,
  loose,
  mapRow,
  parseProductValues,
  PRODUCT_COLUMNS,
  queryProducts,
  toRow,
  writeAudit,
  writeRevision,
} from "./admin-products.server";

const actorLabel = (claims: unknown): string => {
  const c = (claims ?? {}) as Record<string, unknown>;
  return typeof c["email"] === "string" ? c["email"] : "admin";
};

export const adminListProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => listFiltersSchema.parse(input))
  .handler(async ({ data, context }): Promise<{ rows: AdminProduct[]; total: number }> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    return queryProducts(db, data);
  });

/** Private preview: never add drafts to the public catalogue. */
export const adminPreviewProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ slug: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { setResponseHeader } = await import("@tanstack/react-start/server");
    setResponseHeader("Cache-Control", "private, no-store");
    const db = loose(context.supabase);
    return readProductPreview(db, context.userId, data.slug);
  });

export const adminProductMeta = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(
    async ({
      context,
    }): Promise<{ stats: ProductStats; facets: ProductFacets; categories: string[]; importBatches: ProductImportBatch[] }> => {
      const db = loose(context.supabase);
      await assertAdmin(db, context.userId);
      return computeMeta(db);
    },
  );

type Db = ReturnType<typeof loose>;
type Actor = { userId: string; claims: unknown };

/** Shared create/update path for the editor and CSV import (same SKU rules). */
async function saveProductCore(db: Db, data: unknown, context: Actor, explicitImageAlts = false): Promise<AdminProduct> {
    let values = parseProductValues(data);
    const { data: category, error: categoryError } = await db
      .from("categories")
      .select("unit")
      .eq("slug", values.categories[0] ?? "")
      .maybeSingle();
    if (categoryError) throw new Error("Could not check the product's stock unit");
    const stockUnit = category?.unit === "metre" ? "metre" : "piece";
    const validStock = values.variants.length === 0
      ? validSimpleProductStock(values.stock, stockUnit)
      : values.variants.every((variant) => validSimpleProductStock(variant.stock, stockUnit));
    if (!validStock) {
      throw new Error(
        stockUnit === "metre"
          ? "Fabric stock must be in metres with at most one decimal place"
          : "Stock must be whole numbers for this product",
      );
    }
    let row = toRow(values);

    const { data: existing } = await db
      .from("products")
      .select(PRODUCT_COLUMNS)
      .eq("slug", values.slug)
      .maybeSingle();

    assertDuplicationAddress(values.duplication_draft === true, !!existing);
    if (!existing && values.duplication_draft) {
      row["stock"] = 0; row["stock_exact"] = values.variants.length ? null : 0;
      row["status"] = "draft"; row["sell_online"] = false; row["published_at"] = null;
      values.variants = values.variants.map(v => ({ ...v, stock: 0, original_sku: "", barcode: "" }));
    }
    const previous = existing ? mapRow(existing as Record<string, unknown>) : null;
    if (previous && data && typeof data === "object") {
      if (!Object.hasOwn(data, "price_mode")) values.price_mode = previous.price_mode;
      if (!Object.hasOwn(data, "weight_mode")) values.weight_mode = previous.weight_mode;
    }
    if (values.confirm_zero_prices) values.variants = values.variants.map(v => ({ ...v, attributes: { ...v.attributes, ...(v.price === 0 && v.attributes["price_source"] !== "missing" ? { zero_price_confirmed: "true" } : {}) } }));
    values = calculatedProduct(values);
    row = { ...row, ...toRow(values) };
    if (!explicitImageAlts && previous && JSON.stringify(values.images) !== JSON.stringify(previous.images) && JSON.stringify(values.image_alts) === JSON.stringify(previous.image_alts)) {
      row["image_alts"] = alignImageAlts(previous.images, previous.image_alts, values.images);
    }
    const priceChanged = publicationPriceReviewNeeded(values, previous);
    const priceWarnings = variantPriceWarnings(values);
    if (priceChanged && priceWarnings.length) {
      if (values.variants.some(v => v.attributes["price_source"] === "missing")) throw new Error("Enter the missing variant prices before publishing.");
      if (!values.confirm_zero_prices) throw new Error("Confirm intentionally zero-priced variants before publishing.");
    }
    let saved: Record<string, unknown>;
    const savedSku = existing ? String((existing as Record<string, unknown>)["sku"] ?? "").trim() : "";
    if (savedSku) {
      // A saved SKU is permanent: only "Regenerate SKU" changes it, after a preview and confirmation.
      row["sku"] = savedSku;
    } else if (!String(row["sku"] ?? "").trim()) {
      row["sku"] = await generateSku(db, values);
    }

    if (!savedSku && String(row["sku"] ?? "").trim()) {
      // A new product SKU must not collide with a variant or an old barcode that still scans.
      const { findSkuConflicts } = await import("./variant-identity.server");
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const clash = (await findSkuConflicts(loose(supabaseAdmin), [{ sku: String(row["sku"]) }]))[0];
      if (clash && !/used by the product/.test(clash.reason)) throw new Error(clash.reason);
    }

    // Backend uniqueness check: no two products may share a SKU (case-insensitive).
    const sku = String(row["sku"] ?? "").trim();
    if (sku) {
      const { data: clash } = await db
        .from("products")
        .select("id,slug,name")
        .ilike("sku", sku)
        .limit(2);
      const conflict = (clash ?? []).find(
        (r: { slug: string }) => String(r.slug) !== values.slug,
      );
      if (conflict) throw new Error(duplicateSkuMessage(sku));
    }

    const existingId = existing ? String((existing as Record<string, unknown>)["id"] ?? "") : null;
    const { resolveVariants, variantErrorMessage } = await import("./variant-identity.server");
    try {
      row["variants"] = await resolveVariants({
        productId: existingId,
        parentSku: sku,
        productColour: values.colour ?? "",
        incoming: values.variants,
        confirmSkuChanges: values.confirm_sku_changes === true,
      });
    } catch (e) {
      throw new Error(variantErrorMessage(e, "Could not check this product's variants"));
    }

    if (existing) {
      const { data: updated, error } = await db
        .from("products")
        .update(row)
        .eq("slug", values.slug)
        .select(PRODUCT_COLUMNS)
        .single();
      if (error) {
        console.error("[admin-products] update failed", error);
        throw new Error(isUniqueViolation(error) ? duplicateSkuMessage(sku) : variantErrorMessage(error, "Could not save the product"));
      }
      saved = updated as Record<string, unknown>;
    } else {
      const { data: inserted, error } = await db
        .from("products")
        .insert(row)
        .select(PRODUCT_COLUMNS)
        .single();
      if (error) {
        console.error("[admin-products] insert failed", error);
        throw new Error(isUniqueViolation(error) ? duplicateSkuMessage(sku) : "Could not create the product");
      }
      saved = inserted as Record<string, unknown>;
    }


    const product = mapRow(saved);
    const changed = diffFields(existing ? (existing as Record<string, unknown>) : null, row);
    await writeRevision(db, {
      productId: product.id,
      slug: product.slug,
      snapshot: (existing as Record<string, unknown>) ?? {},
      changedFields: changed,
      actorId: context.userId,
      actorLabel: actorLabel(context.claims),
      action: existing ? "update" : "create",
    });
    await writeAudit(db, {
      actorId: context.userId,
      actorLabel: actorLabel(context.claims),
      action: existing ? "product.update" : "product.create",
      entityId: product.id,
      summary: `${existing ? "Updated" : "Created"} "${product.name}"${
        changed.length ? ` (${changed.slice(0, 6).join(", ")})` : ""
      }`,
      details: { changed },
    });
    return product;
}

export const adminSaveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => adminProductSchema.parse(input))
  .handler(async ({ data, context }): Promise<AdminProduct> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    return saveProductCore(db, data, context);
  });

export const adminBulkAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        ids: z.array(z.string().uuid()).min(1).max(1000),
        action: bulkActionSchema,
      })
      .parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{
      affected: number;
      undo: Array<{ id: string; patchJson: string }>;
      deleted: AdminProduct[];
    }> => {
      const db = loose(context.supabase);
      await assertAdmin(db, context.userId);
      const { data: rows, error } = await db
        .from("products")
        .select(PRODUCT_COLUMNS)
        .in("id", data.ids);
      if (error) throw new Error("Could not load the selected products");
      const products = (rows ?? []).map((r: Record<string, unknown>) => mapRow(r));
      const label = actorLabel(context.claims);
      const undo: Array<{ id: string; patchJson: string }> = [];

      if (data.action.type === "delete") {
        for (const p of products) {
          await writeRevision(db, {
            productId: p.id,
            slug: p.slug,
            snapshot: p as unknown as Record<string, unknown>,
            changedFields: ["*"],
            actorId: context.userId,
            actorLabel: label,
            action: "delete",
          });
        }
        const { error: delErr } = await db.from("products").delete().in("id", data.ids);
        if (delErr) throw new Error("Could not delete the selected products");

        // Product deletion detaches assignments only. Database snapshots retain
        // the old media values; shared/unused physical files are never purged.

        await writeAudit(db, {
          actorId: context.userId,
          actorLabel: label,
          action: "product.delete",
          summary: describeBulk(data.action, products.length),
          details: { slugs: products.map((p) => p.slug), imagesPurged: 0, mediaFilesRetained: true },
        });
        return { affected: products.length, undo: [], deleted: products };
      }

      if (data.action.type === "duplicate") {
        // Duplication must be reviewed as an unsaved draft, never inserted by a bulk action.
        throw new Error("Open duplication drafts from Products and review each copy before saving.");
      }

      if ((data.action.type === "status" && ["published", "scheduled"].includes(data.action.status)) || (data.action.type === "sell_online" && data.action.value)) {
        if (products.some(p => variantPriceWarnings(p).length)) throw new Error("Review missing or zero variant prices in the product editor before publishing.");
      }
      if (data.action.type === "inventory") throw new Error("Stock is managed by location. Open the product Inventory tab to correct or transfer stock.");
      let affected = 0;
      for (const p of products) {
        if (data.action.type === "price" && p.variants.length && p.price_mode === "automatic" && data.action.field === "price") throw new Error("Edit variant prices or switch to Manual pricing first.");
        const patch = bulkPatch(p, data.action);
        if (!patch) continue;
        // Saved SKUs are permanent: bulk category or design edits never regenerate them.
        const before: Record<string, unknown> = {};
        for (const key of Object.keys(patch)) {
          before[key] = key === "stock"
            ? Math.round(p.stock)
            : key === "stock_exact"
              ? p.stock
              : (p as unknown as Record<string, unknown>)[key];
        }
        const { error: upErr } = await db.from("products").update(patch).eq("id", p.id);
        if (upErr) continue;
        undo.push({ id: p.id, patchJson: JSON.stringify(before) });
        affected += 1;
      }
      await writeAudit(db, {
        actorId: context.userId,
        actorLabel: label,
        action: `product.bulk.${data.action.type}`,
        summary: describeBulk(data.action, affected),
        details: { action: data.action },
      });
      return { affected, undo, deleted: [] };
    },
  );

const PATCHABLE = new Set([
  "price",
  "sale_price",
  "cost_price",
  "stock",
  "stock_exact",
  "variants",
  "status",
  "sell_online",
  "published_at",
  "tags",
  "brand",
  "categories",
  "sku",
]);

export const adminApplyPatches = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        patches: z
          .array(z.object({ id: z.string().uuid(), patchJson: z.string().max(200_000) }))
          .min(1)
          .max(1000),
        reason: z.string().max(120).default("undo"),
      })
      .parse(input),
  )
  .handler(async ({ data, context }): Promise<{ affected: number }> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    let affected = 0;
    for (const item of data.patches) {
      let parsed: unknown;
      try {
        parsed = JSON.parse(item.patchJson);
      } catch {
        continue;
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) continue;
      const clean: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
        if (PATCHABLE.has(k)) clean[k] = v;
      }
      // Saved SKUs are permanent: an undo never rewrites one.
      delete clean["sku"];
      if (!Object.keys(clean).length) continue;
      const { error } = await db.from("products").update(clean).eq("id", item.id);
      if (!error) affected += 1;
    }
    await writeAudit(db, {
      actorId: context.userId,
      actorLabel: actorLabel(context.claims),
      action: "product.undo",
      summary: `${data.reason}: reverted ${affected} product${affected === 1 ? "" : "s"}`,
    });
    return { affected };
  });

export const adminRestoreProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ products: z.array(adminProductSchema).min(1).max(500) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ restored: number }> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const rows = data.products.map((p) => toRow(parseProductValues(p)));
    // A product that still exists keeps its saved SKU; only removed products get theirs back.
    const { data: current } = await db.from("products").select("slug,sku").in("slug", rows.map((r) => String(r["slug"])));
    const kept = new Map(((current ?? []) as Array<{ slug: string; sku: string | null }>).map((r) => [r.slug, String(r.sku ?? "")]));
    for (const r of rows) if (kept.get(String(r["slug"]))) r["sku"] = kept.get(String(r["slug"]));
    const { error } = await db.from("products").upsert(rows, { onConflict: "slug" });
    if (error) throw new Error("Could not restore the products");
    await writeAudit(db, {
      actorId: context.userId,
      actorLabel: actorLabel(context.claims),
      action: "product.restore",
      summary: `Restored ${rows.length} product${rows.length === 1 ? "" : "s"}`,
    });
    return { restored: rows.length };
  });

export const adminProductRevisions = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ productId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<RevisionEntry[]> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { data: rows, error } = await db
      .from("product_revisions")
      .select("id,product_slug,changed_fields,actor_label,action,created_at,snapshot")
      .eq("product_id", data.productId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw new Error("Could not load the change history");
    return (rows ?? []).map((r: Record<string, unknown>) => ({
      id: String(r["id"]),
      product_slug: String(r["product_slug"]),
      changed_fields: Array.isArray(r["changed_fields"]) ? (r["changed_fields"] as string[]) : [],
      actor_label: String(r["actor_label"] ?? ""),
      action: String(r["action"] ?? "update"),
      created_at: String(r["created_at"]),
      snapshotJson: JSON.stringify(r["snapshot"] ?? {}),
    }));
  });

export const adminAuditLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ limit: z.number().int().min(1).max(200).default(50) }).parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<AuditEntry[]> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { data: rows, error } = await db
      .from("admin_audit_log")
      .select("id,actor_label,action,entity,entity_id,summary,created_at")
      .order("created_at", { ascending: false })
      .limit(data.limit);
    if (error) throw new Error("Could not load the audit log");
    return (rows ?? []).map((r: Record<string, unknown>) => ({
      id: String(r["id"]),
      actor_label: String(r["actor_label"] ?? ""),
      action: String(r["action"] ?? ""),
      entity: String(r["entity"] ?? "product"),
      entity_id: r["entity_id"] == null ? null : String(r["entity_id"]),
      summary: String(r["summary"] ?? ""),
      created_at: String(r["created_at"]),
    }));
  });

const prefsSchema = z.object({
  visible_columns: z.array(z.string().max(40)).max(40).default([]),
  saved_filters: z
    .array(z.object({ name: z.string().max(60), filtersJson: z.string().max(8000) }))
    .max(30)
    .default([]),
  favourites: z.array(z.string().max(120)).max(200).default([]),
  recent_products: z.array(z.string().max(120)).max(20).default([]),
  page_size: z.number().int().min(25).max(500).default(50),
  variant_columns: z.array(z.string().max(40)).max(20).default([]),
});
export type AdminPrefs = z.infer<typeof prefsSchema>;

export const adminGetPrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<AdminPrefs | null> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { data, error } = await db
      .from("admin_preferences")
      .select("visible_columns,saved_filters,favourites,recent_products,page_size,variant_columns")
      .eq("user_id", context.userId)
      .maybeSingle();
    if (error || !data) return null;
    const parsed = prefsSchema.safeParse(data);
    return parsed.success ? parsed.data : null;
  });

export const adminSavePrefs = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => prefsSchema.partial().parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { error } = await db
      .from("admin_preferences")
      .upsert({ user_id: context.userId, ...data }, { onConflict: "user_id" });
    if (error) {
      console.error("[admin-products] prefs save failed", error);
      throw new Error("Could not save your preferences");
    }
    return { ok: true };
  });

const importRowSchema = z.object({
  row: z.number().int().min(1),
  patch: z.record(z.string(), z.unknown()),
});

export const adminImportProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ rows: z.array(importRowSchema).min(1).max(200), batchId: z.string().uuid().optional() }).parse(input),
  )
  .handler(
    async ({
      data,
      context,
    }): Promise<{ created: number; updated: number; rejected: Array<{ row: number; error: string }>; mediaMatches: Array<{ row: number; reference: string; status: string }> }> => {
      const db = loose(context.supabase);
      await assertAdmin(db, context.userId);
      // Each file is one batch so label printing can select "Latest CSV import".
      if (data.batchId)
        await db.from("product_import_batches").upsert({ id: data.batchId, imported_by: context.userId }, { onConflict: "id", ignoreDuplicates: true });
      const all: Array<Record<string, unknown>> = [];
      for (let from = 0; ; from += 1000) {
        const { data: page, error } = await db.from("products").select(PRODUCT_COLUMNS).range(from, from + 999);
        if (error) throw new Error("Could not load the products for the import");
        all.push(...((page ?? []) as Array<Record<string, unknown>>));
        if (!page || page.length < 1000) break;
      }
      const bySku = new Map<string, Record<string, unknown>>();
      const slugs = new Set<string>();
      for (const r of all) {
        const k = String(r["sku"] ?? "").trim().toLowerCase();
        if (k) bySku.set(k, r);
        slugs.add(String(r["slug"]));
      }
      const { data: styleRows } = await db.from("garment_styles").select("id,name,slug");
      const styles = (styleRows ?? []) as Array<{ id: string; name: string; slug: string }>;
      const seen = new Set<string>();
      const rejected: Array<{ row: number; error: string }> = [];
      const mediaMatches: Array<{ row: number; reference: string; status: string }> = [];
      let created = 0;
      let updated = 0;
      for (const { row, patch } of data.rows) {
        const { stock: _ignoredStock, barcode: _ignoredBarcode, garment_style: styleCell, ...fields } = patch;
        if (typeof styleCell === "string" && styleCell.trim()) {
          // Styles are created in Admin → Garment styles first, so a typo never creates a duplicate.
          const style = matchStyle(styles, styleCell);
          if (!style) {
            rejected.push({ row, error: `Garment style "${styleCell}" was not found. Create it in Admin → Garment styles first.` });
            continue;
          }
          fields["garment_style_id"] = style.id;
        }
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { resolveCsvMedia } = await import("./media-library.server");
          const matches = await resolveCsvMedia(supabaseAdmin, fields);
          mediaMatches.push(...matches.map(m => ({ row, reference: m.reference, status: m.status })));
        } catch (e) {
          rejected.push({ row, error: e instanceof Error ? e.message : "Could not match CSV media references." });
          continue;
        }
        const sku = String(fields["sku"] ?? "").trim();
        let merged: Record<string, unknown>;
        if (!sku) {
          const name = String(fields["name"] ?? "").trim();
          const baseSlug = slugify(String(fields["slug"] ?? "") || name) || "product";
          let slug = baseSlug;
          for (let n = 2; slugs.has(slug); n += 1) slug = `${baseSlug.slice(0, 110)}-${n}`;
          const variants = Array.isArray(fields["variants"])
            ? (fields["variants"] as Array<Record<string, unknown>>).map((v) => ({ ...v, original_sku: "", stock: 0 }))
            : [];
          // Owner rule: imported new products stay hidden from the website unless the file says otherwise.
          merged = { price: 0, weight_kg: 0.5, categories: [], sell_online: false, ...fields, slug, sku: "", stock: 0, variants };
        } else {
          const key = sku.toLowerCase();
          if (seen.has(key)) {
            rejected.push({ row, error: `SKU "${sku}" appears more than once in the file` });
            continue;
          }
          seen.add(key);
          const existingRow = bySku.get(key);
          if (!existingRow) {
            rejected.push({ row, error: `SKU "${sku}" was not found in the shop` });
            continue;
          }
          const ex = mapRow(existingRow);
          merged = { ...ex, ...fields, slug: ex.slug, sku: ex.sku, stock: ex.stock, variants: ex.variants };
          if (Array.isArray(fields["images"]) && !Object.hasOwn(fields, "image_alts")) {
            merged["image_alts"] = alignImageAlts(ex.images, ex.image_alts, fields["images"] as string[]);
          }
          if (Array.isArray(fields["variants"])) {
            // Identity is the SKU or an unambiguous label, never the row position.
            const { matchCsvVariants } = await import("./variant-rules");
            const file = (fields["variants"] as Array<Record<string, unknown>>).map((v) => ({
              ...v,
              size: String(v["size"] ?? ""),
              colour: String(v["colour"] ?? ""),
              material: String(v["material"] ?? ""),
              sku: String(v["sku"] ?? ""),
            }));
            const matched = matchCsvVariants(ex.variants, file);
            if (!matched.ok) {
              rejected.push({ row, error: matched.error });
              continue;
            }
            merged["variants"] = matched.variants.map((v) => ({
              ...v,
              price: Object.hasOwn(v, "price") ? (v as unknown as Record<string, unknown>)["price"] : ex.variants.find(e => e.sku === v.original_sku)?.price ?? 0,
              attributes: Object.hasOwn(v, "price") ? (v as unknown as Record<string, unknown>)["attributes"] : { ...ex.variants.find(e => e.sku === v.original_sku)?.attributes, ...((v as unknown as Record<string, unknown>)["attributes"] as Record<string, string> ?? {}) },
              image: Object.hasOwn(v, "image") ? (v as Record<string, unknown>)["image"] : ex.variants.find(e => e.sku === v.original_sku)?.image ?? "",
              stock: ex.variants.find((e) => e.sku === v.original_sku)?.stock ?? 0,
            }));
          }
        }
        delete merged["confirm_sku_changes"];
        const parsed = adminProductSchema.safeParse(merged);
        if (!parsed.success) {
          const issue = parsed.error.issues[0];
          rejected.push({ row, error: `${issue?.path.join(".") || "row"}: ${issue?.message ?? "invalid"}` });
          continue;
        }
        try {
          const saved = await saveProductCore(db, parsed.data, context, Object.hasOwn(fields, "image_alts"));
          slugs.add(saved.slug);
          if (data.batchId) await db.from("products").update({ import_batch_id: data.batchId }).eq("slug", saved.slug);
          if (saved.sku) bySku.set(saved.sku.toLowerCase(), { ...saved });
          if (sku) updated += 1;
          else created += 1;
        } catch (e) {
          rejected.push({ row, error: e instanceof Error ? e.message : "Could not save this row" });
        }
      }
      await writeAudit(db, {
        actorId: context.userId,
        actorLabel: actorLabel(context.claims),
        action: "product.import",
        summary: `Imported CSV: ${created} created, ${updated} updated, ${rejected.length} rejected`,
      });
      return { created, updated, rejected, mediaMatches };
    },
  );

function slugify(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 110);
}

export const adminExportProducts = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    listFiltersSchema.extend({ ids: z.array(z.string().uuid()).max(5000).optional() }).parse(input),
  )
  .handler(async ({ data, context }): Promise<ExportProduct[]> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const rows: AdminProduct[] = [];
    for (let page = 1; page <= 100; page += 1) {
      const { ids: _ids, ...filters } = data;
      const result = await queryProducts(db, { ...filters, page, pageSize: 500 });
      rows.push(...result.rows);
      if (result.rows.length < 500 || rows.length >= result.total) break;
    }
    const wanted = data.ids ? new Set(data.ids) : null;
    const stock = await loadLocationStock(db);
    const { data: styleRows } = await db.from("garment_styles").select("id,name");
    const styleName = new Map(((styleRows ?? []) as Array<{ id: string; name: string }>).map((s) => [s.id, s.name]));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const urls = [...new Set(rows.flatMap(p => [...p.images, ...p.variants.map(v => v.image).filter(Boolean)]))] as string[];
    const media = urls.length ? await supabaseAdmin.rpc("media_describe_urls", { p_urls: urls }) : { data: {}, error: null };
    if (media.error) throw new Error("Could not load media references for the export");
    const mediaMap = media.data as unknown as Record<string, { id: string; filename: string | null }>;
    return rows.filter((p) => !wanted || wanted.has(p.id)).map((p) => {
      const lines = stock.get(p.id) ?? [];
      const shop = roundMetres(lines.reduce((t, l) => t + l.shop, 0));
      const studio = roundMetres(lines.reduce((t, l) => t + l.studio, 0));
      const byVariant =
        p.variants.length > 0
          ? lines
              .filter((l) => !l.isDefault || lines.length === 1)
              .map((l) => `${l.label || l.sku}: Shop ${l.shop} / Studio ${l.studio}`)
              .join("; ")
          : "";
      return { ...p, image_filenames: p.images.map(url => mediaMap[url]?.filename ?? ""), image_media_ids: p.images.map(url => mediaMap[url] ? `media:${mediaMap[url]!.id}` : ""), variant_media_references: p.variants.map(v => ({ sku: v.sku, mode: v.image ? "explicit" : "inherited", reference: v.image && mediaMap[v.image] ? `media:${mediaMap[v.image]!.id}` : v.image ?? "", filename: v.image ? mediaMap[v.image]?.filename ?? "" : "" })), garment_style_name: p.garment_style_id ? styleName.get(p.garment_style_id) ?? "" : "", shop_stock: shop, studio_stock: studio, location_total: roundMetres(shop + studio), stock_by_variant: byVariant };
    });
  });

export type ExportProduct = AdminProduct & {
  image_filenames?: string[];
  image_media_ids?: string[];
  variant_media_references?: Array<{ sku: string; mode: string; reference: string; filename: string }>;
  garment_style_name: string;
  shop_stock: number;
  studio_stock: number;
  location_total: number;
  stock_by_variant: string;
};

type StockLine = { sku: string; label: string; isDefault: boolean; shop: number; studio: number };

async function loadLocationStock(db: Db): Promise<Map<string, StockLine[]>> {
  const out = new Map<string, StockLine[]>();
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("product_variants")
      .select("product_id,sku,size,colour,is_default,sort_order,inventory_levels(on_hand,locations(code))")
      .eq("is_active", true)
      .order("product_id")
      .order("sort_order")
      .range(from, from + 999);
    if (error) throw new Error("Could not load stock by location");
    for (const v of (data ?? []) as Array<Record<string, unknown>>) {
      const levels = (v["inventory_levels"] ?? []) as Array<{ on_hand: number; locations: { code: string } | null }>;
      const at = (code: string) =>
        roundMetres(levels.filter((l) => l.locations?.code === code).reduce((t, l) => t + Number(l.on_hand), 0));
      const line: StockLine = {
        sku: String(v["sku"] ?? ""),
        label: [v["size"], v["colour"]].filter((x) => String(x ?? "").trim()).join(" · "),
        isDefault: Boolean(v["is_default"]),
        shop: at("SHOP"),
        studio: at("STUDIO"),
      };
      const pid = String(v["product_id"]);
      out.set(pid, [...(out.get(pid) ?? []), line]);
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}

/** Prepare copies without creating products, inventory or media files. */
export const adminPrepareProductDuplicates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ ids: z.array(z.string().uuid()).min(1).max(200), includeImages: z.boolean() }).parse(input))
  .handler(async ({ data, context }) => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { data: rows, error } = await db.from("products").select(PRODUCT_COLUMNS).in("id", data.ids);
    if (error || (rows ?? []).length !== new Set(data.ids).size) throw new Error("Could not load the products to duplicate.");
    const drafts = [];
    const taken = new Set<string>();
    for (const raw of rows ?? []) {
      const source = mapRow(raw as Record<string, unknown>);
      let slug = `${source.slug}-copy`;
      for (let i = 1; ; i++) {
        const { data: found, error: lookupError } = await db.from("products").select("id").eq("slug", slug).maybeSingle();
        if (lookupError) throw new Error("Could not check the draft's address.");
        if (!found && !taken.has(slug)) break;
        slug = `${source.slug}-copy-${i + 1}`;
      }
      taken.add(slug);
      drafts.push(duplicateProductDraft(source, slug, data.includeImages));
    }
    return drafts;
  });
