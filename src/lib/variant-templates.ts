// Client-safe shapes for reusable variant templates and abbreviations.
import { z } from "zod";
import { cleanSuffix, validSuffix, type TemplateRow } from "./variant-rules";

const suffix = z.string().trim().max(40).transform(cleanSuffix).refine((v) => !v || validSuffix(v), "Use letters, digits, . / or -");

export const templateRowSchema = z.object({
  label: z.string().trim().min(1, "Label is required").max(60),
  imperial: z.string().trim().max(40).default(""),
  colour: z.string().trim().max(60).default(""),
  material: z.string().trim().max(60).default(""),
  sku_suffix: suffix.default(""),
  price: z.preprocess(v => typeof v === "string" && !v.trim() ? null : v, z.coerce.number().min(0).max(1_000_000).nullable().default(null)),
  weight_kg: z.coerce.number().min(0).max(1000).nullable().default(null),
});

export const variantTemplateSchema = z.object({
  id: z.string().uuid().optional(),
  name: z.string().trim().min(1, "Name is required").max(120),
  category_slugs: z.array(z.string().min(1).max(80)).max(60).default([]),
  rows: z.array(templateRowSchema).min(1, "Add at least one variant").max(100),
  sku_attributes: z.array(z.enum(["size", "colour", "material"])).max(3).default(["size"]),
  inherit_image: z.boolean().default(true),
  is_archived: z.boolean().default(false),
});
export type VariantTemplate = z.infer<typeof variantTemplateSchema> & { id: string; updated_at: string };

export const abbreviationSchema = z.object({
  id: z.string().uuid().optional(),
  kind: z.enum(["size", "colour", "material"]),
  value: z.string().trim().min(1, "Value is required").max(80),
  code: z.string().trim().max(20).transform(cleanSuffix).refine((v) => /^[A-Z0-9][A-Z0-9./]{0,19}$/.test(v), "Use letters, digits, . or /"),
  is_active: z.boolean().default(true),
});
export type VariantAbbreviation = z.infer<typeof abbreviationSchema> & { id: string };

export function mapTemplate(row: Record<string, unknown>): VariantTemplate {
  const rows = z.array(templateRowSchema).safeParse(row["rows"]);
  return {
    id: String(row["id"]),
    name: String(row["name"] ?? ""),
    category_slugs: Array.isArray(row["category_slugs"]) ? (row["category_slugs"] as string[]) : [],
    rows: rows.success ? rows.data : [],
    sku_attributes: (Array.isArray(row["sku_attributes"]) ? row["sku_attributes"] : ["size"]).filter(
      (a): a is "size" | "colour" | "material" => a === "size" || a === "colour" || a === "material",
    ),
    inherit_image: row["inherit_image"] !== false,
    is_archived: row["is_archived"] === true,
    updated_at: String(row["updated_at"] ?? ""),
  };
}

const row = (label: string, imperial = "", sku_suffix = ""): TemplateRow => ({ label, imperial, colour: "", material: "", sku_suffix, price: null, weight_kg: null });

/** Optional starting points shown in "Create template". Nothing here is saved until the administrator saves it. */
export const TEMPLATE_STARTERS: Array<{ name: string; rows: TemplateRow[] }> = [
  { name: "Cotton Cushions", rows: [row("50 x 50 cm", '20" x 20"', "50X50"), row("60 x 60 cm", '24" x 24"', "60X60"), row("60 x 40 cm", '24" x 16"', "60X40")] },
  { name: "Clothing – Standard", rows: ["XS", "S", "M", "L", "XL"].map((s) => row(s, "", s)) },
  { name: "Clothing – Combined Sizes", rows: [row("S/M", "", "SM"), row("M/L", "", "ML"), row("L/XL", "", "LXL")] },
  { name: "Travel Purses", rows: [row("Small", "", "S"), row("Large", "", "L")] },
  { name: "One Size", rows: [row("One Size", "", "OS")] },
];
