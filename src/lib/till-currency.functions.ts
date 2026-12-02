import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
async function ownerDb(userId: string, client: { from: (table: "user_roles") => any }) {
  const { data, error } = await client
    .from("user_roles")
    .select("role")
    .eq("user_id", userId)
    .in("role", ["admin", "owner"])
    .limit(1);
  if (error || !data?.length) throw new Error("Not authorised.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}
export const getEuroTillRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await ownerDb(context.userId, context.supabase);
    const { data, error } = await db
      .from("currency_rates")
      .select("rate,rate_date,source")
      .eq("base", "USD")
      .eq("quote", "EUR")
      .order("rate_date", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error("Could not load EUR rate.");
    return data;
  });
export const saveEuroTillRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ rate: z.number().positive().max(100) }).parse(d))
  .handler(async ({ context, data }) => {
    const db = await ownerDb(context.userId, context.supabase);
    const { error } = await db
      .from("currency_rates")
      .upsert(
        {
          base: "USD",
          quote: "EUR",
          rate: data.rate,
          inverse_rate: 1 / data.rate,
          rate_date: new Date().toISOString().slice(0, 10),
          source: "Manual till rate",
          fetched_at: new Date().toISOString(),
        },
        { onConflict: "base,quote,rate_date" },
      );
    if (error) throw new Error("Could not save EUR rate.");
    return { ok: true };
  });
export const refreshEuroTillRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await ownerDb(context.userId, context.supabase);
    try {
      const response = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=EUR", {
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error("Rate source unavailable");
      const result = z
        .object({
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          rates: z.object({ EUR: z.number().positive().max(100) }),
        })
        .parse(await response.json());
      const { error } = await db
        .from("currency_rates")
        .upsert(
          {
            base: "USD",
            quote: "EUR",
            rate: result.rates.EUR,
            inverse_rate: 1 / result.rates.EUR,
            rate_date: result.date,
            source: "ECB via Frankfurter",
            fetched_at: new Date().toISOString(),
          },
          { onConflict: "base,quote,rate_date" },
        );
      if (error) throw error;
      return { ok: true as const };
    } catch {
      return {
        ok: false as const,
        error: "The ECB EUR rate could not be fetched. Try again or enter a rate manually.",
      };
    }
  });
