import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin, loose } from "./admin-products.server";

export const getProductInventory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ productId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(loose(context.supabase), context.userId);
    const { data: variants, error } = await context.supabase.from("product_variants")
      .select("id,sku,size,colour,unit,inventory_levels(on_hand,reserved,damaged,locations(code))")
      .eq("product_id", data.productId).eq("is_active", true).order("sort_order").limit(200);
    if (error) throw new Error("Could not load product inventory.");
    return (variants ?? []).map((variant) => {
      const balance = (code: string) => {
        const levels = variant.inventory_levels.filter((level) => level.locations?.code === code);
        return {
          onHand: levels.reduce((sum, level) => sum + Number(level.on_hand), 0),
          available: levels.reduce((sum, level) => sum + Math.max(0, Number(level.on_hand) - Number(level.reserved) - Number(level.damaged)), 0),
        };
      };
      return { id: variant.id, sku: variant.sku, size: variant.size, colour: variant.colour, unit: variant.unit, studio: balance("STUDIO"), shop: balance("SHOP") };
    });
  });

export const transferProductStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ variantId: z.string().uuid(), from: z.enum(["STUDIO", "SHOP"]), quantity: z.number().finite().positive().max(10_000_000) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(loose(context.supabase), context.userId);
    const { error } = await context.supabase.rpc("transfer_product_stock", { p_variant: data.variantId, p_from: data.from, p_quantity: data.quantity });
    if (error) {
      if (error.message.includes("Not enough available stock")) throw new Error("Not enough available stock at the source location.");
      if (error.message.includes("Piece quantities")) throw new Error("Piece quantities must be whole numbers.");
      console.error("[inventory-transfer]", error.message);
      throw new Error("Could not transfer stock. Refresh inventory and try again.");
    }
    return { ok: true };
  });