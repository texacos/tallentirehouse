import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin-products.server";
import { bulkPhotoCheckSchema, bulkPhotoStageSchema, bulkPhotoAttachSchema } from "./bulk-photos.schemas";
import { checkBulkPhotos, stageBulkPhoto, attachBulkPhotos } from "./bulk-photos.server";

export const adminCheckBulkPhotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((input: unknown) => bulkPhotoCheckSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase as never, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return checkBulkPhotos(supabaseAdmin, data);
  });
export const adminStageBulkPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((input: unknown) => bulkPhotoStageSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase as never, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return stageBulkPhoto(supabaseAdmin, data, context.userId);
  });
export const adminAttachBulkPhotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth]).inputValidator((input: unknown) => bulkPhotoAttachSchema.parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase as never, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return attachBulkPhotos(supabaseAdmin, data,context.userId);
  });