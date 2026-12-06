import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";

const searchSchema = z.object({
  search: z.string().max(100).optional(),
  code: z.string().max(100).optional(),
  categories: z.array(z.string().max(120)).max(200).optional(),
  minUsd: z.number().min(0).optional(),
  maxUsd: z.number().min(0).optional(),
  location: z.enum(["any", "SHOP", "STUDIO"]).optional(),
  inStock: z.boolean().optional(),
  preset: z.enum(["none", "reprint", "latestImport"]).optional(),
});

export const labelSearch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => searchSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { assertLabelAccess, searchLabelItems, labelRates } = await import("./printing.server");
    await assertLabelAccess(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [result, rates] = await Promise.all([searchLabelItems(supabaseAdmin, data), labelRates(supabaseAdmin)]);
    return { ...result, rates };
  });

export const markLabelsPrinted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        templateId: z.string().uuid().nullable(),
        items: z.array(z.object({ variantId: z.string().uuid(), quantity: z.number().int().min(1).max(500) })).min(1).max(1000),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    const { assertLabelAccess } = await import("./printing.server");
    await assertLabelAccess(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ids = [...new Set(data.items.map((i) => i.variantId))];
    const { error } = await supabaseAdmin
      .from("product_variants")
      .update({ label_reprint_needed: false, label_printed_at: new Date().toISOString() })
      .in("id", ids);
    if (error) throw new Error("Labels printed, but the reprint list could not be updated.");
    await supabaseAdmin.from("label_print_jobs").insert({ template_id: data.templateId, printed_by: context.userId, items: data.items });
    return { ok: true };
  });

export const labelRatesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertLabelAccess, labelRates } = await import("./printing.server");
    await assertLabelAccess(context.supabase, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return labelRates(supabaseAdmin);
  });
