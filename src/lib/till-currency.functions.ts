import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
export const getEuroTillRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ownerCurrencyDb } = await import('./till-currency.server');
    const db = await ownerCurrencyDb(context.userId, context.supabase);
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
    const { ownerCurrencyDb } = await import('./till-currency.server');
    const db = await ownerCurrencyDb(context.userId, context.supabase);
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
    const { ownerCurrencyDb } = await import('./till-currency.server');
    const db = await ownerCurrencyDb(context.userId, context.supabase);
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

/* ── Extra till cash currencies (e.g. AUD) ─────────────────────────────── */

const codeSchema = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, "Use a 3-letter currency code, e.g. AUD.");

export const listTillCurrencies = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ownerCurrencyDb } = await import("./till-currency.server");
    const db = await ownerCurrencyDb(context.userId, context.supabase);
    const [{ data: cur, error }, { data: rates, error: re }] = await Promise.all([
      db.from("till_currencies").select("code,name,is_active,is_builtin,sort_order").order("sort_order").order("code"),
      db.from("currency_rates").select("quote,rate,rate_date,source").eq("base", "USD").order("rate_date", { ascending: false }).limit(1000),
    ]);
    if (error || re) throw new Error("Could not load till currencies.");
    return (cur ?? []).map((c) => {
      const r = c.code === "USD" ? null : rates?.find((x) => x.quote === c.code);
      return {
        code: c.code, name: c.name, active: c.is_active, builtin: c.is_builtin,
        rate: c.code === "USD" ? 1 : r ? Number(r.rate) : null, rateDate: r?.rate_date ?? null, source: c.code === "USD" ? "Base currency" : (r?.source ?? ""),
      };
    });
  });

export const addTillCurrency = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ code: codeSchema, name: z.string().trim().max(60).default("") }).parse(d))
  .handler(async ({ context, data }) => {
    const { ownerCurrencyDb } = await import("./till-currency.server");
    const db = await ownerCurrencyDb(context.userId, context.supabase);
    const { error } = await db.from("till_currencies").upsert({ code: data.code, name: data.name, is_active: true }, { onConflict: "code" });
    if (error) throw new Error("Could not add the currency.");
    // Give it a rounding rule if it has none yet (whole units), editable in the rounding card.
    await db.from("currency_rounding").upsert({ currency: data.code, increment: 1, mode: "nearest" }, { onConflict: "currency", ignoreDuplicates: true });
    return { ok: true };
  });

export const setTillCurrencyActive = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ code: codeSchema, active: z.boolean() }).parse(d))
  .handler(async ({ context, data }) => {
    const { ownerCurrencyDb } = await import("./till-currency.server");
    const db = await ownerCurrencyDb(context.userId, context.supabase);
    const { error } = await db.from("till_currencies").update({ is_active: data.active }).eq("code", data.code).eq("is_builtin", false);
    if (error) throw new Error("Could not save the currency.");
    return { ok: true };
  });

export const saveTillCurrencyRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ code: codeSchema, rate: z.number().positive().max(1e6) }).parse(d))
  .handler(async ({ context, data }) => {
    if (data.code === "USD" || data.code === "LKR") throw new Error("This rate is set elsewhere on this page.");
    const { ownerCurrencyDb } = await import("./till-currency.server");
    const db = await ownerCurrencyDb(context.userId, context.supabase);
    const { error } = await db.from("currency_rates").upsert(
      { base: "USD", quote: data.code, rate: data.rate, inverse_rate: 1 / data.rate, rate_date: new Date().toISOString().slice(0, 10), source: "Manual till rate", fetched_at: new Date().toISOString() },
      { onConflict: "base,quote,rate_date" },
    );
    if (error) throw new Error("Could not save the rate.");
    return { ok: true };
  });

/** Fetches today's ECB reference rates (via Frankfurter) for the active extra currencies. Owner-triggered only. */
export const refreshTillCurrencyRates = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { ownerCurrencyDb } = await import("./till-currency.server");
    const db = await ownerCurrencyDb(context.userId, context.supabase);
    const { data: cur } = await db.from("till_currencies").select("code").eq("is_active", true);
    const codes = (cur ?? []).map((c) => c.code).filter((c) => c !== "USD" && c !== "LKR");
    if (!codes.length) return { ok: true as const, updated: [] as string[], missing: [] as string[] };
    try {
      const res = await fetch(`https://api.frankfurter.dev/v1/latest?base=USD&symbols=${codes.join(",")}`, { signal: AbortSignal.timeout(10000) });
      if (!res.ok && res.status !== 404) throw new Error("Rate source unavailable");
      const parsed = res.ok
        ? z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), rates: z.record(z.string(), z.number().positive()) }).parse(await res.json())
        : { date: "", rates: {} as Record<string, number> };
      const rows = Object.entries(parsed.rates).filter(([c]) => codes.includes(c)).map(([quote, rate]) => ({
        base: "USD", quote, rate, inverse_rate: 1 / rate, rate_date: parsed.date, source: "ECB via Frankfurter", fetched_at: new Date().toISOString(),
      }));
      if (rows.length) {
        const { error } = await db.from("currency_rates").upsert(rows, { onConflict: "base,quote,rate_date" });
        if (error) throw error;
      }
      const updated = rows.map((r) => r.quote);
      return { ok: true as const, updated, missing: codes.filter((c) => !updated.includes(c)) };
    } catch {
      return { ok: false as const, error: "The ECB rates could not be fetched. Try again or enter rates manually." };
    }
  });
