// Thin server-function wrappers for the Hero Slider.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { createClient } from "@supabase/supabase-js";
import { createSchema, updateSchema, settingsSchema } from "./hero.schemas";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  MAX_SLIDES,
  MIN_DURATION,
  MAX_DURATION,
  type HeroConfig,
  type HeroSettings,
  type HeroSlide,
} from "./hero";
import { assertAdmin } from "./admin-products.server";
import {
  SLIDE_COLUMNS,
  countActive,
  loose,
  mapSlide,
  nextSortOrder,
  parseSettings,
  readSettings,
  writeSettings,
} from "./hero-rows.server";
import {
  HeroError,
  assertUuid,
  removeSlideAssets,
  storeSlideAssets,
} from "./hero.server";

/** Public homepage read — anon SELECT policy, safe during SSR/prerender. */
export const getHeroConfig = createServerFn({ method: "GET" }).handler(
  async (): Promise<HeroConfig> => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const db = loose(
      createClient(process.env["SUPABASE_URL"]!, key, {
        auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
      }),
    );
    try {
      const [{ data: slides }, settings] = await Promise.all([
        db
          .from("hero_slides")
          .select(SLIDE_COLUMNS)
          .eq("is_active", true)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true })
          .limit(MAX_SLIDES),
        readSettings(db),
      ]);
      return { settings, slides: (slides ?? []).map(mapSlide) };
    } catch {
      // A broken hero configuration must never break the homepage.
      return { settings: parseSettings(null), slides: [] };
    }
  },
);

export const adminHeroList = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<HeroConfig> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { data, error } = await db
      .from("hero_slides")
      .select(SLIDE_COLUMNS)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) throw new Error("Could not load the hero slides.");
    return { settings: await readSettings(db), slides: (data ?? []).map(mapSlide) };
  });

export const adminHeroCreate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => createSchema.parse(input))
  .handler(async ({ data, context }): Promise<HeroSlide> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);

    const replacing = data.replaceSlideId ? assertUuid(data.replaceSlideId) : null;
    let previous: Record<string, unknown> | null = null;
    if (replacing) {
      const { data: row } = await db
        .from("hero_slides")
        .select(SLIDE_COLUMNS)
        .eq("id", replacing)
        .maybeSingle();
      if (!row) throw new HeroError("That slide no longer exists.");
      previous = row as Record<string, unknown>;
    } else if ((await countActive(db)) >= MAX_SLIDES) {
      throw new HeroError(
        `The hero slider already has ${MAX_SLIDES} active slides. Deactivate or delete one first.`,
      );
    }

    const slideId = crypto.randomUUID();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { storeSharedImage } = await import("./media-library.server");
    const shared = await storeSharedImage(supabaseAdmin, context.userId, data, "hero");
    const stored = { basePath: shared.masterPath.split("/")[0]!, masterPath: shared.masterPath, variants: shared.variants };
    const values = {
      base_path: stored.basePath,
      master_path: stored.masterPath,
      variants: stored.variants,
      width: 1920,
      height: 1080,
      mime_type: data.master.mime,
      file_size: data.fileSize,
      original_filename: data.filename.slice(0, 255) || null,
    };

    try {
      if (previous) {
        // Replace: only after the new assets exist do we point the row at them.
        const { data: updated, error } = await db
          .from("hero_slides")
          .update(values)
          .eq("id", replacing!)
          .select(SLIDE_COLUMNS)
          .single();
        if (error) throw new HeroError("Could not update the slide.");
        await removeSlideAssets(db, String(previous["base_path"])).catch(() => undefined);
        return mapSlide(updated as Record<string, unknown>);
      }
      const { data: inserted, error } = await db
        .from("hero_slides")
        .insert({
          id: slideId,
          ...values,
          alt_text: data.altText,
          title: data.title,
          is_active: true,
          sort_order: await nextSortOrder(db),
        })
        .select(SLIDE_COLUMNS)
        .single();
      if (error) throw new HeroError("Could not save the slide.");
      return mapSlide(inserted as Record<string, unknown>);
    } catch (err) {
      await removeSlideAssets(db, stored.basePath).catch(() => undefined);
      throw err;
    }
  });

export const adminHeroUpdate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => updateSchema.parse(input))
  .handler(async ({ data, context }): Promise<HeroSlide> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    if (data.isActive === true && (await countActive(db, data.id)) >= MAX_SLIDES) {
      throw new HeroError(`Only ${MAX_SLIDES} slides can be active at once.`);
    }
    const patch: Record<string, unknown> = {};
    if (data.title !== undefined) patch["title"] = data.title;
    if (data.altText !== undefined) patch["alt_text"] = data.altText;
    if (data.isActive !== undefined) patch["is_active"] = data.isActive;
    if (data.duration !== undefined) patch["display_duration"] = data.duration;
    if (data.transition !== undefined) patch["transition"] = data.transition;
    const { data: row, error } = await db
      .from("hero_slides")
      .update(patch)
      .eq("id", data.id)
      .select(SLIDE_COLUMNS)
      .single();
    if (error || !row) throw new HeroError("Could not update the slide.");
    return mapSlide(row as Record<string, unknown>);
  });

export const adminHeroReorder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ ids: z.array(z.string().uuid()).min(1).max(50) }).parse(input),
  )
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    for (const [index, id] of data.ids.entries()) {
      const { error } = await db
        .from("hero_slides")
        .update({ sort_order: index + 1 })
        .eq("id", id);
      if (error) throw new HeroError("Could not save the new order.");
    }
    return { ok: true };
  });

export const adminHeroDelete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    const { data: row } = await db
      .from("hero_slides")
      .select("base_path")
      .eq("id", data.id)
      .maybeSingle();
    if (!row) return { ok: true };
    const { error } = await db.from("hero_slides").delete().eq("id", data.id);
    if (error) throw new HeroError("Could not delete the slide.");
    await removeSlideAssets(db, String((row as Record<string, unknown>)["base_path"])).catch(
      () => undefined,
    );
    return { ok: true };
  });

export const adminHeroSaveSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => settingsSchema.parse(input))
  .handler(async ({ data, context }): Promise<HeroSettings> => {
    const db = loose(context.supabase);
    await assertAdmin(db, context.userId);
    return writeSettings(db, data);
  });

/** Assign a ready Hero representation without another upload; retain the slide's settings. */
export const adminHeroUseMedia = createServerFn({ method: 'POST' })
 .middleware([requireSupabaseAuth])
 .inputValidator((v: unknown) => z.object({assetId:z.string().uuid(),replaceSlideId:z.string().uuid().optional()}).parse(v))
 .handler(async({data,context}):Promise<HeroSlide>=>{
  const userDb=loose(context.supabase);await assertAdmin(userDb,context.userId);
  const {supabaseAdmin:typed}=await import('@/integrations/supabase/client.server');const db=loose(typed);
  const version=await db.from('media_versions').select('*').eq('asset_id',data.assetId).eq('upload_state','ready').order('version',{ascending:false}).limit(1).single();
  if(version.error||version.data?.bucket_id!=='hero-slides')throw new HeroError('Select a Hero image with existing 1920 × 1080 representations.');
  const derivatives=await db.from('media_derivatives').select('*').eq('version_id',version.data.id).eq('role','rendition');
  if(derivatives.error||!derivatives.data?.length)throw new HeroError('This image does not have the required Hero representations.');
  const variants=derivatives.data.map((d:any)=>({w:Number(d.width),h:Number(d.height),path:d.object_path,mime:d.mime_type,bytes:Number(d.bytes)}));
  if(!variants.some((d:any)=>d.w===1920&&d.h===1080))throw new HeroError('This image is missing the 1920 × 1080 Hero representation.');
  const values={base_path:version.data.object_path.split('/')[0],master_path:version.data.object_path,variants,width:1920,height:1080,mime_type:version.data.mime_type??'image/jpeg',file_size:Number(version.data.bytes),original_filename:version.data.original_filename};
  if(data.replaceSlideId){const r=await db.from('hero_slides').update(values).eq('id',data.replaceSlideId).select(SLIDE_COLUMNS).single();if(r.error)throw new HeroError('Could not assign this Hero image.');return mapSlide(r.data);}
  if(await countActive(db)>=MAX_SLIDES)throw new HeroError(`The Hero slider already has ${MAX_SLIDES} active slides.`);
  const asset=await db.from('media_assets').select('name,alt_text').eq('id',data.assetId).single();if(asset.error)throw new HeroError('Could not read media details.');
  const r=await db.from('hero_slides').insert({id:crypto.randomUUID(),...values,title:asset.data.name.slice(0,120),alt_text:asset.data.alt_text,is_active:true,sort_order:await nextSortOrder(db)}).select(SLIDE_COLUMNS).single();if(r.error)throw new HeroError('Could not add the shared Hero image.');return mapSlide(r.data);
 });
