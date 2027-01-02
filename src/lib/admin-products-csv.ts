// Client-safe CSV helpers for the admin products dashboard.
import Papa from "papaparse";
import { adminVariantSchema, PRODUCT_STATUSES } from "./admin-products.types";
import type { ExportProduct } from "./admin-products.functions";

export const CSV_COLUMNS = [
  "slug",
  "name",
  "sku",
  "brand",
  "supplier",
  "collection",
  "colour",
  "textile_technique",
  "garment_style",
  "tags",
  "price",
  "price_mode",
  "weight_mode",
  "sale_price",
  "cost_price",
  "weight_kg",
  "reorder_level",
  "track_inventory",
  "backorders",
  "location",
  "status",
  "website_visibility",
  "published_at",
  "categories",
  "images",
  "image_alts",
  "seo_title",
  "seo_description",
  "description",
  "care_instructions",
  "dimensions",
  "how_we_make_it",
  "variants",
] as const;

export type CsvColumn = (typeof CSV_COLUMNS)[number];

/** Information-only columns in exports; imports ignore them (stock changes go through Inventory). */
export const EXPORT_ONLY_COLUMNS = ["shop_stock", "studio_stock", "total_stock", "stock_by_variant", "image_filenames", "image_media_ids", "variant_media_references"] as const;

export function productToCsvRow(
  p: ExportProduct,
): Record<CsvColumn | (typeof EXPORT_ONLY_COLUMNS)[number], string> {
  return {
    slug: p.slug,
    name: p.name,
    sku: p.sku,
    brand: p.brand,
    supplier: p.supplier,
    collection: p.collection,
    colour: p.colour,
    textile_technique: p.textile_technique,
    garment_style: p.garment_style_name,
    tags: p.tags.join("|"),
    price: String(p.price),
    price_mode: p.price_mode,
    weight_mode: p.weight_mode,
    sale_price: p.sale_price == null ? "" : String(p.sale_price),
    cost_price: p.cost_price == null ? "" : String(p.cost_price),
    weight_kg: String(p.weight_kg),
    reorder_level: String(p.reorder_level),
    track_inventory: p.track_inventory ? "true" : "false",
    backorders: p.backorders ? "true" : "false",
    location: p.location,
    status: p.status,
    website_visibility: p.sell_online ? "true" : "false",
    published_at: p.published_at ?? "",
    categories: p.categories.join("|"),
    images: p.images.join("|"),
    image_alts: p.image_alts.join("|"),
    seo_title: p.seo_title,
    seo_description: p.seo_description,
    description: p.description,
    care_instructions: p.care_instructions,
    dimensions: p.dimensions,
    how_we_make_it: p.how_we_make_it,
    variants: p.variants.length ? JSON.stringify(p.variants.map(({ stock: _s, barcode: _b, original_sku: _o, reactivate: _r, key: _k, duplicate_suffix: _ds, ...v }) => v)) : "",
    shop_stock: String(p.shop_stock),
    studio_stock: String(p.studio_stock),
    total_stock: String(p.location_total),
    stock_by_variant: p.stock_by_variant,
    image_filenames: (p.image_filenames ?? []).join("|"),
    image_media_ids: (p.image_media_ids ?? []).join("|"),
    variant_media_references: p.variant_media_references ? JSON.stringify(p.variant_media_references) : "",
  };
}

export function toCsv(products: ExportProduct[]): string {
  return Papa.unparse({
    fields: [...CSV_COLUMNS, ...EXPORT_ONLY_COLUMNS],
    data: products.map(productToCsvRow),
  });
}

export function downloadCsv(csv: string, filename: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export type FieldMap = Partial<Record<CsvColumn, string>>;

export type ImportPreview = {
  headers: string[];
  rows: Array<Record<string, string>>;
};

export function parseCsv(text: string): ImportPreview {
  const parsed = Papa.parse<Record<string, string>>(text, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });
  const rows = (parsed.data ?? []).filter(Boolean);
  const headers = parsed.meta.fields ?? (rows[0] ? Object.keys(rows[0]) : []);
  return { headers, rows };
}

/** Best-effort automatic mapping between CSV headers and product fields. */
export function autoMap(headers: string[]): FieldMap {
  const map: FieldMap = {};
  for (const col of CSV_COLUMNS) {
    const match = headers.find(
      (h) => h.trim().toLowerCase().replace(/\s+/g, "_") === col,
    );
    if (match) map[col] = match;
  }
  return map;
}

const list = (v: string) =>
  v
    .split("|")
    .map((s) => s.trim())
    .filter(Boolean);

const BOOL = new Set(["true", "1", "yes", "false", "0", "no"]);
const NUMERIC = ["price", "sale_price", "cost_price", "weight_kg", "reorder_level"] as const;
const LISTS = ["tags", "categories", "images", "image_alts"] as const;

export type RowResult =
  | { ok: true; index: number; patch: Record<string, unknown>; isNew: boolean }
  | { ok: false; index: number; error: string };

/**
 * Turns each CSV row into a patch with only the filled-in cells, so empty cells never wipe data.
 * Rows without a SKU become new products; rows with a SKU update that product (checked on the server).
 */
export function validateRows(
  rows: Array<Record<string, string>>,
  map: FieldMap,
): RowResult[] {
  const seen = new Set<string>();
  return rows.map((row, i): RowResult => {
    const patch: Record<string, unknown> = {};
    for (const col of CSV_COLUMNS) {
      const header = map[col];
      const raw = header ? (row[header] ?? "").trim() : "";
      if (!raw) continue;
      if ((NUMERIC as readonly string[]).includes(col)) {
        const n = Number(raw.replace(/,/g, ""));
        if (!Number.isFinite(n) || n < 0) return { ok: false, index: i, error: `${col}: "${raw}" is not a number` };
        patch[col] = col === "reorder_level" ? Math.trunc(n) : n;
      } else if ((LISTS as readonly string[]).includes(col)) {
        patch[col] = col === "image_alts" ? raw.split("|").map(s => s.trim()) : list(raw);
      } else if (col === "track_inventory" || col === "backorders") {
        if (!BOOL.has(raw.toLowerCase())) return { ok: false, index: i, error: `${col}: use true or false` };
        patch[col] = ["true", "1", "yes"].includes(raw.toLowerCase());
      } else if (col === "website_visibility") {
        if (!BOOL.has(raw.toLowerCase())) return { ok: false, index: i, error: "website_visibility: use true or false" };
        patch["sell_online"] = ["true", "1", "yes"].includes(raw.toLowerCase());
      } else if (col === "status") {
        if (!(PRODUCT_STATUSES as readonly string[]).includes(raw)) return { ok: false, index: i, error: `status: "${raw}" is not a valid status` };
        patch[col] = raw;
      } else if (col === "price_mode" || col === "weight_mode") {
        if (!["automatic", "manual"].includes(raw)) return { ok: false, index: i, error: `${col}: use automatic or manual` };
        patch[col] = raw;
      } else if (col === "variants") {
        try {
          const parsed: unknown = JSON.parse(raw);
          if (!Array.isArray(parsed)) throw new Error();
          const vs = parsed.map((v) => {
            const rawVariant = v as Record<string, unknown>;
            const image = rawVariant["image"];
            const result: Record<string, unknown> = adminVariantSchema.parse({ stock: 0, ...rawVariant, ...(image === "[inherit]" ? { image: "" } : {}) });
            if (!Object.hasOwn(rawVariant, "price") || rawVariant["price"] === "") { delete result["price"]; result["attributes"] = rawVariant["attributes"] ?? {}; }
            // Blank/omitted means no assignment instruction; creation defaults to inheritance.
            if (image == null || (typeof image === "string" && !image.trim())) delete result["image"];
            return result;
          });
          patch[col] = vs;
        } catch {
          return { ok: false, index: i, error: "Variants column is not valid variant data" };
        }
      } else if (col === "slug") {
        patch[col] = raw.toLowerCase();
      } else {
        patch[col] = raw;
      }
    }
    const sku = String(patch["sku"] ?? "");
    if (sku) {
      const k = sku.toLowerCase();
      if (seen.has(k)) return { ok: false, index: i, error: `SKU "${sku}" appears more than once in the file` };
      seen.add(k);
    } else {
      if (!patch["name"]) return { ok: false, index: i, error: "A new product (no SKU) needs a name" };
      if (!patch["categories"]) return { ok: false, index: i, error: "A new product (no SKU) needs a category" };
    }
    if (Object.keys(patch).length === (sku ? 1 : 0)) return { ok: false, index: i, error: "Nothing to import in this row" };
    return { ok: true, index: i, patch, isNew: !sku };
  });
}

export function errorReportCsv(errors: Array<{ row: number; error: string }>): string {
  return Papa.unparse({
    fields: ["row", "error"],
    data: errors.map((r) => ({ row: String(r.row), error: r.error })),
  });
}
