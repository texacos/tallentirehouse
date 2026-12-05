import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const adminReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({ from: day, to: day, source: z.enum(["all", "till", "website"]) }).refine((v) => v.from <= v.to, "Start date must be before end date").parse(d),
  )
  .handler(async ({ context, data }) => {
    const { data: role } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).eq("role", "admin").maybeSingle();
    if (!role) throw new Error("Only owners and admins can see reports.");
    const { loadReport } = await import("./reports.server");
    return loadReport(context.supabase, data.from, data.to, data.source);
  });
