import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { queryProducts } from "./admin-products.server";
import { DEFAULT_FILTERS, listFiltersSchema } from "./admin-products.types";

/** Records every eq() the query builder is asked for, then resolves to an empty page. */
function recordingDb(calls: string[]): SupabaseClient<any, any, any> {
  const query: Record<string, unknown> = {
    then: (resolve: (r: unknown) => void) =>
      resolve({ data: [], error: null, count: 0 }),
  };
  for (const method of [
    "select",
    "eq",
    "in",
    "overlaps",
    "gte",
    "lte",
    "gt",
    "or",
    "order",
    "range",
  ]) {
    query[method] = (...args: unknown[]) => {
      if (method === "eq") calls.push(`${String(args[0])}=${String(args[1])}`);
      return query;
    };
  }
  return {
    from: () => query,
    rpc: async () => ({ data: [], error: null }),
  } as unknown as SupabaseClient<any, any, any>;
}

async function callsFor(sellOnline: "any" | "shown" | "hidden"): Promise<string[]> {
  const calls: string[] = [];
  await queryProducts(recordingDb(calls), {
    ...DEFAULT_FILTERS,
    sellOnline,
  });
  return calls;
}

describe("website visibility filter on the admin products list", () => {
  it("defaults to showing both shown and hidden products", () => {
    expect(DEFAULT_FILTERS.sellOnline).toBe("any");
  });

  it("keeps older saved filters working when they carry no website choice", () => {
    const parsed = listFiltersSchema.parse({ search: "canvas" });
    expect(parsed.sellOnline).toBe("any");
  });

  it("asks for hidden products only", async () => {
    expect(await callsFor("hidden")).toContain("sell_online=false");
  });

  it("asks for shown products only", async () => {
    expect(await callsFor("shown")).toContain("sell_online=true");
  });

  it("adds no website condition when the filter is untouched", async () => {
    const calls = await callsFor("any");
    expect(calls.some((c) => c.startsWith("sell_online="))).toBe(false);
  });
});
