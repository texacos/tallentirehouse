// Server-only checkout helpers: pricing, order creation and settlement.
import type { SupabaseClient } from "@supabase/supabase-js";
import { validVariantPrice } from "./variant-calculations";
import { resolveWebsiteVariant } from "./website-variant";
import { shippingWeightFor } from "./products";
import { quoteShippingFor } from "./shipping-quote.server";
import { fetchPaymentIntent, mapStatus } from "./ziina.server";

type Db = SupabaseClient<any, any, any>;

export type CheckoutAddress = {
  name: string;
  line1: string;
  line2: string;
  city: string;
  region: string;
  postcode: string;
  country: string;
  email: string;
  phone: string;
};

export type CheckoutLine = {
  product_id: string | null;
  variant_id?: string;
  product_slug: string;
  product_name: string;
  sku: string;
  size: string;
  qty: number;
  unit_price: number;
  line_total: number;
  weight_kg: number;
};

const money = (n: number) => Math.round(n * 100) / 100;

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function orderNumber(): string {
  const d = new Date();
  const stamp = `${d.getUTCFullYear()}`.slice(2) +
    String(d.getUTCMonth() + 1).padStart(2, "0") +
    String(d.getUTCDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `TH-${stamp}-${rand}`;
}

/** Re-prices the basket from the database. Never trusts browser totals. */
export async function priceBasket(
  db: Db,
  items: { slug: string; size?: string; variantId?: string; qty: number }[],
): Promise<{ lines: CheckoutLine[]; subtotal: number; weightKg: number }> {
  const slugs = [...new Set(items.map((i) => i.slug))];
  const { data, error } = await db
    .from("products")
    .select("id,slug,name,sku,price,weight_kg,stock,variants")
    .or(
      `status.eq.published,and(status.eq.scheduled,published_at.lte.${new Date().toISOString()})`,
    )
    .eq("sell_online", true)
    .in("slug", slugs);
  if (error) throw new Error(error.message);
  const bySlug = new Map<string, any>((data ?? []).map((p: any) => [p.slug, p]));
  const { data: availRows, error: availErr } = await db.rpc("catalog_availability");
  if (availErr) throw new Error(availErr.message);
  const avail = new Map<string, number>((availRows ?? []).map((r: any) => [r.sku, Number(r.available)]));

  const { data: variantRows, error: variantError } = await db.from("product_variants").select("id,product_id,sku,is_active,is_default").in("product_id", (data ?? []).map((p: any) => p.id));
  if (variantError) throw new Error("Could not validate product options.");
  const lines: CheckoutLine[] = [];
  for (const item of items) {
    const p = bySlug.get(item.slug);
    if (!p) throw new Error(`A product in your basket is no longer available.`);
    const variants = Array.isArray(p.variants) ? p.variants : [];
    const choices = variants.map((v: any) => ({ ...v, id: (variantRows ?? []).find((r: any) => r.product_id === p.id && r.sku === v.sku && r.is_active)?.id }));
    const variant = resolveWebsiteVariant(choices, item);
    if (item.variantId && !(variantRows ?? []).some((r: any) => r.id === item.variantId && r.product_id === p.id && r.is_active)) throw new Error("Re-select a valid option for this product.");
    if (variants.length > 0 && !variant) {
      throw new Error(`Please re-select a size for ${p.name}.`);
    }
    if (variant && !validVariantPrice(variant)) throw new Error(`Pricing is not complete for ${p.name}. Please select another option.`);
    const identity = variant ? variant.id : (variantRows ?? []).find((r: any) => r.product_id === p.id && r.is_default && r.is_active)?.id;
    const sku = variant ? variant.sku : p.sku;
    const stock = Math.max(0, Number(avail.get(sku) ?? (variant ? variant.stock : p.stock)) || 0);
    if (item.qty > stock) {
      throw new Error(
        stock === 0
          ? `${p.name} is out of stock.`
          : `Only ${stock} of ${p.name} left in stock.`,
      );
    }
    const unit = money(Number(variant?.price ?? p.price) || 0);
    const weight = shippingWeightFor(p, variant);
    lines.push({
      product_id: p.id as string,
      ...(identity ? { variant_id: String(identity) } : {}),
      product_slug: p.slug as string,
      product_name: p.name as string,
      sku: String(variant?.sku || p.sku || ""),
      size: variant?.size ?? item.size ?? "",
      qty: item.qty,
      unit_price: unit,
      line_total: money(unit * item.qty),
      weight_kg: weight,
    });
  }

  const subtotal = money(lines.reduce((s, l) => s + l.line_total, 0));
  const quantities = new Map<string, number>();
  for (const line of lines) { const key=line.variant_id ?? line.sku; quantities.set(key,(quantities.get(key) ?? 0)+line.qty); if ((quantities.get(key) ?? 0) > Number(avail.get(line.sku) ?? 0)) throw new Error(`Not enough stock of ${line.product_name}.`); }
  const weightKg =
    Math.round(lines.reduce((s, l) => s + l.weight_kg * l.qty, 0) * 1000) / 1000;
  return { lines, subtotal, weightKg };
}

export async function isTestMode(db: Db): Promise<boolean> {
  const { data } = await db
    .from("site_settings")
    .select("value")
    .eq("key", "ziina_test_mode")
    .maybeSingle();
  if (!data) return true; // safe default until the admin switches to live
  return Boolean((data as any).value);
}

export async function shippingQuote(
  db: Db,
  args: {
    country: string;
    city?: string;
    weightKg: number;
    subtotal: number;
    carrierCode: string;
  },
) {
  return quoteShippingFor(db, args);
}


/** Applies stock once per order: Shop first, then Studio (post_online_order_stock). */
export async function applyStock(db: Db, order: any): Promise<void> {
  if (order.stock_applied) return;
  const { error } = await db.rpc("post_online_order_stock", { p_order: order.id });
  if (error) console.error("post_online_order_stock", error);
}

function addressHtml(a: CheckoutAddress | Record<string, unknown>): string {
  const v = (k: string) => escapeHtml(String((a as any)?.[k] ?? ""));
  return [v("name"), v("line1"), v("line2"), v("city"), v("region"), v("postcode"), v("country")]
    .filter(Boolean)
    .join("<br/>");
}

export function orderEmailHtml(order: any): string {
  const lines = (Array.isArray(order.items) ? order.items : []) as CheckoutLine[];
  const rows = lines
    .map(
      (l) => `<tr>
        <td>${escapeHtml(l.product_name)}${l.size ? ` <em>(${escapeHtml(l.size)})</em>` : ""}<br/><small>${escapeHtml(l.sku)}</small></td>
        <td align="center">${l.qty}</td>
        <td align="right">$${l.line_total.toFixed(2)}</td>
      </tr>`,
    )
    .join("");
  return `
    <div style="font-family:Georgia,serif;font-size:14px;color:#222">
      <h2>Thank you for your order</h2>
      <p>Order <strong>${escapeHtml(order.order_number)}</strong>${order.is_test ? " (TEST)" : ""}</p>
      <table cellpadding="8" style="border-collapse:collapse;width:100%">
        <thead><tr><th align="left">Item</th><th>Qty</th><th align="right">Total</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <p>
        Subtotal: $${Number(order.subtotal).toFixed(2)}<br/>
        Shipping (${escapeHtml(order.shipping_carrier_name || "—")}): $${Number(order.shipping_amount).toFixed(2)}<br/>
        <strong>Total: $${Number(order.total).toFixed(2)}</strong>
      </p>
      <h3>Delivery address</h3>
      <p>${addressHtml(order.delivery_address)}</p>
      <h3>Billing address</h3>
      <p>${addressHtml(order.billing_address)}</p>
      <p>Tallentire House — Fabrics for Life</p>
    </div>
  `;
}

export async function sendOrderEmails(
  db: Db,
  order: any,
): Promise<void> {
  if (order.email_status === "sent") return;
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const resendKey = process.env["RESEND_API_KEY"];
  const html = orderEmailHtml(order);
  const subject = `Order ${order.order_number} confirmed${order.is_test ? " (test)" : ""}`;

  if (!lovableKey || !resendKey) {
    await db
      .from("orders")
      .update({ email_status: "queued", email_error: "no_email_connection" })
      .eq("id", order.id);
    return;
  }

  const to = [order.email, "info@tallentirehouse.com"].filter(Boolean);
  try {
    const res = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${lovableKey}`,
        "X-Connection-Api-Key": resendKey,
      },
      body: JSON.stringify({
        from: "Tallentire House <onboarding@resend.dev>",
        to,
        subject,
        html,
      }),
    });
    if (!res.ok) {
      await db
        .from("orders")
        .update({
          email_status: "failed",
          email_error: `provider_${res.status}`,
          email_attempts: Number(order.email_attempts ?? 0) + 1,
        })
        .eq("id", order.id);
      return;
    }
    await db
      .from("orders")
      .update({
        email_status: "sent",
        email_error: null,
        email_sent_at: new Date().toISOString(),
        email_attempts: Number(order.email_attempts ?? 0) + 1,
      })
      .eq("id", order.id);
  } catch (e) {
    console.error("[checkout] email error", e);
    await db
      .from("orders")
      .update({
        email_status: "failed",
        email_error: "exception",
        email_attempts: Number(order.email_attempts ?? 0) + 1,
      })
      .eq("id", order.id);
  }
}

/** Idempotent settlement used by both the return page and the webhook. */
export async function settleOrder(
  db: Db,
  order: any,
): Promise<{ status: string }> {
  if (!order.payment_intent_id) return { status: order.status };
  if (order.status === "paid") return { status: "paid" };

  const intent = await fetchPaymentIntent(order.payment_intent_id);
  const status = mapStatus(intent.status ?? "");
  if (status === order.status) return { status };

  await db
    .from("orders")
    .update({
      status,
      paid_at: status === "paid" ? new Date().toISOString() : null,
    })
    .eq("id", order.id);

  if (status === "failed" || status === "cancelled") {
    await db.rpc("release_order_holds", { p_order: order.id });
  }
  if (status === "paid") {
    const fresh = { ...order, status, stock_applied: order.stock_applied };
    await applyStock(db, fresh);
    await sendOrderEmails(db, fresh);
    try {
      const { checkUaeVatThreshold } = await import("./reports.server");
      await checkUaeVatThreshold(db as never);
    } catch (e) { console.error("UAE VAT threshold check failed", e); }
  }
  return { status };
}
