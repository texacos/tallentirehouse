// Admin-only server functions for product image uploads.
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { productImageDeleteSchema, productImageUploadSchema } from "./product-images.schemas";
import { assertAdmin } from "./admin-products.server";
import { removeProductImage } from "./product-images.server";

export const adminProductImageUpload = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => productImageUploadSchema.parse(input))
  .handler(async ({ data, context }): Promise<{ id: string; url: string }> => {
    const db = context.supabase as never;
    await assertAdmin(db, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { storeSharedImage } = await import("./media-library.server");
    const stored = await storeSharedImage(supabaseAdmin, context.userId, data, "product");
    return { id: stored.id, url: stored.url };
  });

export const adminProductImageDelete = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => productImageDeleteSchema.parse(input))
  .handler(async ({ data, context }): Promise<{ ok: true }> => {
    const db = context.supabase as never;
    await assertAdmin(db, context.userId);
    await removeProductImage(db, data.id);
    return { ok: true };
  });
