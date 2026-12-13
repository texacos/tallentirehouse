import { z } from "zod";

/** Measurements table: one column per measurement, one row per size. */
export const measurementsSchema = z.object({
  columns: z.array(z.string().trim().max(40)).max(12).default([]),
  rows: z.array(z.object({ size: z.string().trim().max(20), values: z.array(z.string().trim().max(20)).max(12) })).max(20).default([]),
});
export type Measurements = z.infer<typeof measurementsSchema>;

export const garmentStyleSchema = z.object({
  id: z.string().uuid().optional(),
  slug: z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/, "Lowercase letters, numbers and dashes only"),
  name: z.string().trim().min(1, "Name is required").max(80),
  image_url: z.string().trim().max(500).default(""),
  description: z.string().trim().max(4000).default(""),
  name_story: z.string().trim().max(4000).default(""),
  size_fit: z.string().trim().max(4000).default(""),
  measurements: measurementsSchema.default({ columns: [], rows: [] }),
  category_slugs: z.array(z.string().min(1).max(80)).max(12).default([]),
  is_active: z.boolean().default(true),
  sort_order: z.coerce.number().int().min(0).max(10000).default(0),
});
export type GarmentStyleInput = z.input<typeof garmentStyleSchema>;
export type GarmentStyle = z.infer<typeof garmentStyleSchema> & { id: string };

export function styleSlug(name: string): string {
  return name.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);
}

export function mapStyleRow(r: Record<string, unknown>): GarmentStyle {
  const m = measurementsSchema.safeParse(r["measurements"]);
  return {
    id: String(r["id"]),
    slug: String(r["slug"] ?? ""),
    name: String(r["name"] ?? ""),
    image_url: String(r["image_url"] ?? ""),
    description: String(r["description"] ?? ""),
    name_story: String(r["name_story"] ?? ""),
    size_fit: String(r["size_fit"] ?? ""),
    measurements: m.success ? m.data : { columns: [], rows: [] },
    category_slugs: Array.isArray(r["category_slugs"]) ? (r["category_slugs"] as string[]) : [],
    is_active: r["is_active"] !== false,
    sort_order: Number(r["sort_order"] ?? 0),
  };
}

/** Styles shown on a category page: those listing the category or one of its sub-categories. */
export function stylesForCategories(styles: GarmentStyle[], slugs: string[]): GarmentStyle[] {
  const set = new Set(slugs);
  return styles.filter((s) => s.category_slugs.some((c) => set.has(c)));
}

/** Matches a CSV garment_style cell (style name or slug, any case) to a saved style. */
export function matchStyle<T extends { name: string; slug: string }>(styles: T[], cell: string): T | undefined {
  const k = cell.trim().toLowerCase();
  if (!k) return undefined;
  return styles.find((s) => s.name.toLowerCase() === k || s.slug === k);
}
