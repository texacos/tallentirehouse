import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { garmentStyleSchema, mapStyleRow, type GarmentStyle } from "./garment-styles";
import { fetchStyleRows } from "./catalog.server";
import { assertAdmin, loose } from "./admin-products.server";

const COLS = "id,slug,name,image_url,description,name_story,size_fit,measurements,category_slugs,is_active,sort_order";

/** Public: visible garment styles. */
export const fetchGarmentStyles = createServerFn({ method: "GET" }).handler(async () => fetchStyleRows());

export const adminListGarmentStyles = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<GarmentStyle[]> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { data, error } = await db.from("garment_styles").select(COLS).order("sort_order");
    if (error) throw new Error("Could not load garment styles");
    return ((data ?? []) as Array<Record<string, unknown>>).map(mapStyleRow);
  });

export const adminSaveGarmentStyle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => garmentStyleSchema.parse(d))
  .handler(async ({ data, context }): Promise<GarmentStyle> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { id, slug, ...rest } = data;
    // Web addresses stay fixed once a style exists.
    const q = id
      ? db.from("garment_styles").update(rest).eq("id", id)
      : db.from("garment_styles").insert({ slug, ...rest });
    const { data: row, error } = await q.select(COLS).single();
    if (error) throw new Error(error.code === "23505" ? "A style with this web address already exists" : "Could not save the style");
    return mapStyleRow(row as Record<string, unknown>);
  });

export const adminDeleteGarmentStyle = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { count } = await db.from("products").select("id", { count: "exact", head: true }).eq("garment_style_id", data.id);
    if ((count ?? 0) > 0) throw new Error("Products use this style. Hide it instead, or move the products first.");
    const { error } = await db.from("garment_styles").delete().eq("id", data.id);
    if (error) throw new Error("Could not delete the style");
    return { ok: true };
  });
