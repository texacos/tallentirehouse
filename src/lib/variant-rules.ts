// Client-safe rules for product variants: SKU suggestions for NEW variants,
// identity planning on save, CSV matching, weights, bulk edits and templates.
// Saved SKUs are permanent: nothing here renames one without explicit confirmation.

export type SkuAttribute = "size" | "colour" | "material";
export type Abbreviation = { kind: SkuAttribute; value: string; code: string; is_active?: boolean };
export type VariantFields = { size: string; colour: string; material: string };

const same = (a: string, b: string) => a.trim().toUpperCase() === b.trim().toUpperCase();
const NUM = "\\d+(?:[.,]\\d+)?";
const UNIT = "(?:\\s*(?:cm|mm))?";
const INCH = `(?:\\s*(?:"|”|″|''|in\\.?|inch(?:es)?))`;
const METRIC = new RegExp(`^(${NUM})${UNIT}\\s*[x×]\\s*(${NUM})${UNIT}(?:\\s*[x×]\\s*(${NUM})${UNIT})?$`, "i");
const IMPERIAL = new RegExp(`^${NUM}${INCH}?\\s*[x×]\\s*${NUM}${INCH}?(?:\\s*[x×]\\s*${NUM}${INCH}?)?$`, "i");
const HAS_INCH = new RegExp(INCH, "i");
const SIZE_TOKEN = /^(?:X{0,3}S|M|X{0,3}L|\d{1,2}XL)$/i;
const WORDS = /^[A-Za-z][A-Za-z'’]*(?:[\s-]+[A-Za-z][A-Za-z'’]*)*$/;

/** `50 x 50 cm / 20" x 20"` → `50X50`. Only when the whole label is reliably a measurement. */
export function dimensionSuffix(label: string): string | null {
  const text = label.trim();
  let metric = text;
  let rest = "";
  const slash = text.indexOf("/");
  const bracket = /^(.*?)\s*\(([^()]*)\)$/.exec(text);
  if (slash >= 0) {
    metric = text.slice(0, slash).trim();
    rest = text.slice(slash + 1).trim();
  } else if (bracket) {
    metric = (bracket[1] ?? "").trim();
    rest = (bracket[2] ?? "").trim();
  }
  const m = METRIC.exec(metric);
  if (!m) return null;
  if (rest && !(IMPERIAL.test(rest) && HAS_INCH.test(rest))) return null;
  return [m[1], m[2], m[3]].filter((n): n is string => !!n).map((n) => n.replace(",", ".")).join("X");
}

/** `S/M` → `SM`, `L/XL` → `LXL`, `One Size` → `OS`. */
export function clothingSuffix(label: string): string | null {
  const text = label.trim();
  if (/^one[\s-]?size$/i.test(text)) return "OS";
  const parts = text.split("/").map((p) => p.trim());
  if (parts.length <= 3 && parts.every((p) => SIZE_TOKEN.test(p))) return parts.join("").toUpperCase();
  return null;
}

const initials = (words: string) =>
  words.split(/[\s-]+/).map((w) => w.replace(/[^A-Za-z]/g, "")).filter(Boolean).map((w) => w[0]!.toUpperCase()).join("");

function abbreviation(kind: SkuAttribute, value: string, list: Abbreviation[]): string | null {
  const hit = list.find((a) => a.kind === kind && a.is_active !== false && same(a.value, value));
  return hit ? hit.code.trim().toUpperCase() : null;
}

/** Short code for one attribute value, or "" when it cannot be recognised reliably. */
export function attributeCode(kind: SkuAttribute, value: string, list: Abbreviation[] = []): string {
  const text = value.trim();
  if (!text) return "";
  const known = abbreviation(kind, text, list);
  if (known) return known;
  if (kind === "size") {
    const sized = dimensionSuffix(text) ?? clothingSuffix(text);
    if (sized) return sized;
    // "Small (18x11x2cm)": a plain name followed by a recognised measurement.
    const named = /^(.*?)\s*\(([^()]*)\)$/.exec(text);
    if (named && WORDS.test((named[1] ?? "").trim()) && dimensionSuffix(named[2] ?? "")) return initials(named[1] ?? "");
  }
  return WORDS.test(text) ? initials(text) : "";
}

export const cleanSuffix = (value: string): string => value.trim().toUpperCase().replace(/\s+/g, "");
export const validSuffix = (value: string): boolean => /^[A-Z0-9][A-Z0-9./-]{0,39}$/.test(value);

export type SkuOptions = {
  suffix?: string;
  attributes?: SkuAttribute[];
  abbreviations?: Abbreviation[];
  productColour?: string;
};

/** Suggested SKU for a NEW variant, or "" when no reliable suggestion exists (never truncated or numbered). */
export function proposeVariantSku(parentSku: string, variant: VariantFields, options: SkuOptions = {}): string {
  const parent = parentSku.trim();
  if (!parent) return "";
  const explicit = cleanSuffix(options.suffix ?? "");
  let suffix = explicit;
  if (!suffix) {
    const parts: string[] = [];
    for (const kind of ["size", "colour", "material"] as const) {
      if (!(options.attributes ?? ["size", "colour"]).includes(kind)) continue;
      const value = variant[kind].trim();
      if (!value) continue;
      if (kind === "colour" && same(value, options.productColour ?? "")) continue;
      const code = attributeCode(kind, value, options.abbreviations);
      if (!code) return "";
      parts.push(code);
    }
    suffix = parts.join("-");
  }
  if (!suffix || !validSuffix(suffix)) return "";
  const sku = `${parent}-${suffix}`;
  return sku.length <= 60 ? sku : "";
}

/** The part of a variant SKU after its parent SKU, or "" for an independent SKU. */
export function suffixOf(parentSku: string, sku: string): string {
  const parent = parentSku.trim().toUpperCase();
  const value = sku.trim();
  return parent && value.toUpperCase().startsWith(`${parent}-`) ? value.slice(parent.length + 1) : "";
}

/** Variant SKUs that would follow a parent SKU change. Independent SKUs are left out. */
export function prefixRenames(oldParent: string, newParent: string, skus: string[]): Array<{ from: string; to: string }> {
  return skus.flatMap((sku) => {
    const suffix = suffixOf(oldParent, sku);
    return suffix && !same(oldParent, newParent) ? [{ from: sku, to: `${newParent.trim()}-${suffix}` }] : [];
  });
}

export const variantKey = (v: VariantFields): string =>
  [v.size, v.colour, v.material].map((x) => x.trim().toLowerCase().replace(/\s+/g, " ")).join("|");

// ---------- Saving: identity plan ----------

export type SavedVariantRow = VariantFields & { sku: string; is_active: boolean };
export type IncomingVariant = VariantFields & { sku: string; original_sku?: string; reactivate?: boolean };

export class VariantSaveError extends Error {}

export type VariantPlan<T> = {
  variants: Array<T & { sku: string }>;
  renames: Array<{ from: string; to: string }>;
  created: string[];
  reactivated: string[];
  removed: string[];
};

/**
 * Decides, without touching the database, what a save means for each variant:
 * kept, renamed (only with confirmation), reactivated, created or removed.
 * Identity is the saved SKU, never the row position.
 */
export function planVariantSave<T extends IncomingVariant>(input: {
  parentSku: string;
  productColour?: string;
  rows: SavedVariantRow[];
  incoming: T[];
  confirmSkuChanges?: boolean;
  abbreviations?: Abbreviation[];
}): VariantPlan<T> {
  const used = new Set<SavedVariantRow>();
  const plan: VariantPlan<T> = { variants: [], renames: [], created: [], reactivated: [], removed: [] };
  const finals = new Set<string>();
  for (const v of input.incoming) {
    const label = [v.size, v.colour, v.material].filter((x) => x.trim()).join(" · ");
    const original = (v.original_sku ?? "").trim();
    const typed = v.sku.trim();
    let row = original ? input.rows.find((r) => same(r.sku, original)) : undefined;
    if (!row && typed) row = input.rows.find((r) => same(r.sku, typed));
    let sku: string;
    if (row) {
      if (used.has(row)) throw new VariantSaveError(`SKU "${row.sku}" is used by more than one variant.`);
      used.add(row);
      sku = typed && !same(typed, row.sku) ? typed : row.sku;
      if (sku !== row.sku) {
        if (!input.confirmSkuChanges)
          throw new VariantSaveError(`Changing the saved SKU "${row.sku}" to "${sku}" needs your confirmation.`);
        plan.renames.push({ from: row.sku, to: sku });
      }
      if (!row.is_active) {
        if (!v.reactivate)
          throw new VariantSaveError(`"${row.sku}" is an inactive variant of this product. Reactivate it under "Show inactive variants" instead of adding it again.`);
        plan.reactivated.push(row.sku);
      }
    } else {
      const twin = input.rows.find((r) => !r.is_active && !used.has(r) && variantKey(r) === variantKey(v));
      if (twin)
        throw new VariantSaveError(`An inactive variant "${label}" (${twin.sku}) already exists. Reactivate it instead of creating a duplicate.`);
      sku = typed || proposeVariantSku(input.parentSku, v, {
        ...(input.abbreviations ? { abbreviations: input.abbreviations } : {}),
        ...(input.productColour ? { productColour: input.productColour } : {}),
      });
      if (!sku) throw new VariantSaveError(`Enter a SKU for the new variant "${label}".`);
      plan.created.push(sku);
    }
    if (finals.has(sku.toUpperCase())) throw new VariantSaveError(`SKU "${sku}" is used by more than one variant.`);
    finals.add(sku.toUpperCase());
    plan.variants.push({ ...v, sku });
  }
  plan.removed = input.rows.filter((r) => r.is_active && !used.has(r)).map((r) => r.sku);
  return plan;
}

// ---------- CSV: match file variants to saved variants ----------

export type CsvVariantMatch<T> = { ok: true; variants: Array<T & { original_sku: string }> } | { ok: false; error: string };

/** Matches by SKU, then by an unambiguous label; never by row position, and never drops a saved variant. */
export function matchCsvVariants<T extends VariantFields & { sku: string }>(
  existing: Array<VariantFields & { sku: string }>,
  file: T[],
): CsvVariantMatch<T> {
  const free = new Set(existing);
  const out: Array<T & { original_sku: string }> = [];
  const unmatched: T[] = [];
  for (const v of file) {
    const sku = v.sku.trim();
    if (sku) {
      const hit = [...free].find((e) => same(e.sku, sku));
      if (hit) free.delete(hit);
      out.push({ ...v, sku: hit ? hit.sku : sku, original_sku: hit ? hit.sku : "" });
      continue;
    }
    const hits = [...free].filter((e) => variantKey(e) === variantKey(v));
    if (hits.length > 1) return { ok: false, error: `Variant "${v.size}" matches more than one existing variant; add its SKU to the file` };
    const hit = hits[0];
    if (hit) {
      free.delete(hit);
      out.push({ ...v, sku: hit.sku, original_sku: hit.sku });
    } else {
      unmatched.push(v);
      out.push({ ...v, sku: "", original_sku: "" });
    }
  }
  if (free.size && unmatched.length)
    return { ok: false, error: `Variant "${unmatched[0]!.size}" has no SKU and cannot be matched to an existing variant; add the variant SKUs to the file` };
  if (free.size)
    return { ok: false, error: `The file leaves out existing variant ${[...free].map((e) => e.sku).join(", ")}; variants are deactivated in the product editor, not by import` };
  return { ok: true, variants: out };
}

// ---------- Weights ----------

export type WeightState = "explicit" | "inherited" | "missing";
export function weightState(variantWeight: number, productWeight: number): WeightState {
  if (Number.isFinite(variantWeight) && variantWeight > 0) return "explicit";
  return Number.isFinite(productWeight) && productWeight > 0 ? "inherited" : "missing";
}
export function heaviestVariantWeight(variants: Array<{ weight_kg: number }>): number | null {
  const weights = variants.map((v) => Number(v.weight_kg)).filter((w) => Number.isFinite(w) && w > 0);
  return weights.length ? Math.max(...weights) : null;
}

// ---------- Generator ----------

export const splitValues = (text: string): string[] => {
  const seen = new Set<string>();
  return text.split(/[,\n;]+/).map((x) => x.trim()).filter((x) => {
    const k = x.toLowerCase();
    if (!x || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

export function combinations(sizes: string[], colours: string[], materials: string[]): VariantFields[] {
  const out: VariantFields[] = [];
  for (const size of sizes.length ? sizes : [""])
    for (const colour of colours.length ? colours : [""])
      for (const material of materials.length ? materials : [""]) {
        // Every variant needs a label: fall back to colour, then material.
        const label = size || colour || material;
        if (!label) continue;
        out.push({ size: label, colour: size ? colour : "", material: size || colour ? material : "" });
      }
  return out;
}

// ---------- Bulk edits (draft state only; never stock) ----------

export type BulkEdit =
  | { type: "price"; value: number }
  | { type: "price_percent"; percent: number }
  | { type: "weight"; value: number }
  | { type: "colour"; value: string }
  | { type: "material"; value: string }
  | { type: "image"; value: string };

const cents = (n: number) => Math.round(n * 100) / 100;

export function applyBulkEdit<T extends VariantFields & { price: number; weight_kg: number; image: string; attributes?: Record<string, string> }>(
  variants: T[],
  selected: (v: T, index: number) => boolean,
  edit: BulkEdit,
): T[] {
  return variants.map((v, i) => {
    if (!selected(v, i)) return v;
    switch (edit.type) {
      case "price": return { ...v, price: cents(Math.max(0, edit.value)), attributes: { ...v.attributes, price_source: "explicit", zero_price_confirmed: "" } };
      case "price_percent": return { ...v, price: cents(Math.max(0, v.price * (1 + edit.percent / 100))), attributes: { ...v.attributes, zero_price_confirmed: "" } };
      case "weight": return { ...v, weight_kg: Math.max(0, edit.value) };
      case "colour": return { ...v, colour: edit.value.trim() };
      case "material": return { ...v, material: edit.value.trim() };
      case "image": return { ...v, image: edit.value };
    }
  });
}

// ---------- Columns ----------

export const VARIANT_COLUMNS = ["image", "size", "colour", "material", "sku", "price", "stock", "weight"] as const;
export type VariantColumn = (typeof VARIANT_COLUMNS)[number];
export const OPTIONAL_VARIANT_COLUMNS: VariantColumn[] = ["image", "colour", "material", "weight"];

/**
 * Colour and Material show only when used; an administrator's explicit choice
 * (saved as "+column" or "-column") wins. Columns with errors are always shown.
 */
export function visibleVariantColumns(
  variants: VariantFields[],
  saved: string[],
  withErrors: VariantColumn[] = [],
): VariantColumn[] {
  return VARIANT_COLUMNS.filter((c) => {
    if (!OPTIONAL_VARIANT_COLUMNS.includes(c) || withErrors.includes(c)) return true;
    if (saved.includes(`+${c}`)) return true;
    if (saved.includes(`-${c}`)) return false;
    return c === "colour" ? variants.some((v) => v.colour.trim()) : c === "material" ? variants.some((v) => v.material.trim()) : true;
  });
}

// ---------- Templates ----------

export type TemplateRow = {
  label: string;
  imperial: string;
  colour: string;
  material: string;
  sku_suffix: string;
  price: number | null;
  weight_kg: number | null;
};

export const templateLabel = (row: Pick<TemplateRow, "label" | "imperial">): string =>
  row.imperial.trim() ? `${row.label.trim()} / ${row.imperial.trim()}` : row.label.trim();

/** Draft variants from a template: never IDs, stock, full SKUs, barcodes or photos. */
export function templateDrafts(
  rows: TemplateRow[],
  ctx: { parentSku: string; productPrice: number; productColour?: string; attributes: SkuAttribute[]; abbreviations?: Abbreviation[] },
): Array<VariantFields & { sku: string; price: number; weight_kg: number; stock: 0; image: "" }> {
  return rows.map((row) => {
    const fields = { size: templateLabel(row), colour: row.colour.trim(), material: row.material.trim() };
    return {
      ...fields,
      sku: proposeVariantSku(ctx.parentSku, { ...fields, size: row.label }, {
        suffix: row.sku_suffix,
        attributes: ctx.attributes,
        ...(ctx.abbreviations ? { abbreviations: ctx.abbreviations } : {}),
        ...(ctx.productColour ? { productColour: ctx.productColour } : {}),
      }),
      price: row.price ?? ctx.productPrice,
      weight_kg: row.weight_kg ?? 0,
      stock: 0,
      image: "",
    };
  });
}

export type TemplateInclude = { colour: boolean; material: boolean; sku_suffix: boolean; price: boolean; weight: boolean };

/** Template rows from a product's variants; only the ticked attributes are copied. */
export function templateRowsFrom(
  variants: Array<VariantFields & { sku: string; price: number; weight_kg: number }>,
  parentSku: string,
  include: TemplateInclude,
): TemplateRow[] {
  return variants.map((v) => {
    const slash = v.size.indexOf("/");
    const dimensional = slash >= 0 && dimensionSuffix(v.size) !== null;
    return {
      label: dimensional ? v.size.slice(0, slash).trim() : v.size.trim(),
      imperial: dimensional ? v.size.slice(slash + 1).trim() : "",
      colour: include.colour ? v.colour.trim() : "",
      material: include.material ? v.material.trim() : "",
      sku_suffix: include.sku_suffix ? suffixOf(parentSku, v.sku) : "",
      price: include.price ? v.price : null,
      weight_kg: include.weight && v.weight_kg > 0 ? v.weight_kg : null,
    };
  });
}

/** Active templates linked to any of these categories or their parent categories. */
export function templatesForCategories<T extends { category_slugs: string[]; is_archived: boolean }>(
  templates: T[],
  categories: string[],
  ancestry: (slug: string) => Array<{ slug: string }>,
): T[] {
  const slugs = new Set(categories.flatMap((c) => [c, ...ancestry(c).map((a) => a.slug)]));
  return templates.filter((t) => !t.is_archived && t.category_slugs.some((s) => slugs.has(s)));
}
