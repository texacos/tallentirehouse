import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { basketSchema, discountSchema, tokenSchema, canUseTill } from "./till.types";
import { paymentSchema, saleInput } from "./till-sale";
import { saveCustomerSchema } from "./till-customer";
const tokenInput = z.object({ token: tokenSchema });
export const tillBootstrap = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const s = await import("./till.server");
    const db = await s.tillDb(context.userId, context.supabase);
    const [{ data: staff, error }, { data: roles, error: re }, { data: register, error: ge }] =
      await Promise.all([
        db
          .from("staff_profiles")
          .select("user_id,display_name,is_active,pin_hash")
          .eq("is_active", true)
          .order("display_name")
          .limit(200),
        db
          .from("user_roles")
          .select("user_id,role")
          .in("role", ["admin", "owner", "manager", "assistant"])
          .order("user_id")
          .limit(1000),
        db
          .from("registers")
          .select("id,name,location_id,locations!inner(code)")
          .eq("is_active", true)
          .eq("locations.code", "SHOP")
          .order("code")
          .limit(1)
          .maybeSingle(),
      ]);
    if (error || re || ge || !register) throw new Error("Could not load the Shop till.");
    return {
      staff: (staff ?? [])
        .filter((p) =>
          canUseTill(
            (roles ?? []).filter((r) => r.user_id === p.user_id).map((r) => r.role),
            p.is_active,
          ),
        )
        .map((p) => ({ id: p.user_id, name: p.display_name, hasPin: Boolean(p.pin_hash) })),
      register: { id: register.id, name: register.name },
      rules: await s.priceRules(db),
    };
  });
export const unlockTill = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z
      .object({
        staffId: z.string().uuid(),
        pin: z.string().regex(/^\d{4,6}$/),
        registerId: z.string().uuid(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server"),
      pins = await import("./till-pin.server");
    const db = await s.tillDb(context.userId, context.supabase);
    const { data: p } = await db
      .from("staff_profiles")
      .select("pin_hash,is_active,locked_until")
      .eq("user_id", data.staffId)
      .maybeSingle();
    const { data: reg } = await db
      .from("registers")
      .select("id,locations!inner(code)")
      .eq("id", data.registerId)
      .eq("is_active", true)
      .eq("locations.code", "SHOP")
      .maybeSingle();
    if (!p?.is_active || !p.pin_hash || !reg)
      return {
        ok: false as const,
        error: "PIN unavailable. Ask an owner to set a till PIN in Staff.",
      };
    if (p.locked_until && new Date(p.locked_until).getTime() > Date.now())
      return {
        ok: false as const,
        error: "PIN locked. Try again in 15 minutes or ask an owner to reset it.",
      };
    const check = await pins.checkTillPin(data.pin, p.pin_hash);
    if (check === "unavailable") return { ok: false as const, error: pins.PIN_CHECK_UNAVAILABLE };
    const token = pins.newTillToken();
    const { data: result, error } = await db.rpc("finish_till_pin_attempt", {
      p_staff: data.staffId,
      p_host: context.userId,
      p_register: data.registerId,
      p_expected_hash: p.pin_hash,
      p_verified: check === "ok",
      p_token_hash: await pins.digestToken(token),
    });
    if (error) throw new Error("Could not unlock the till.");
    if (result !== "ok")
      return {
        ok: false as const,
        error:
          result === "locked"
            ? "PIN locked after five attempts. Try again in 15 minutes."
            : "Incorrect PIN.",
      };
    return { ok: true as const, token };
  });
export const lockTill = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server"),
      p = await import("./till-pin.server");
    const db = await s.tillDb(context.userId, context.supabase);
    const { error } = await db
      .from("till_unlock_sessions")
      .delete()
      .eq("token_hash", await p.digestToken(data.token))
      .eq("host_user_id", context.userId);
    if (error) throw new Error("Could not lock the till.");
    return { ok: true };
  });
export const tillCatalog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput
      .extend({
        search: z.string().max(100).default(""),
        categories: z.array(z.string().max(100)).max(200).default([]),
        page: z.number().int().min(0).max(10000).default(0),
        includeUnstocked: z.boolean().default(false),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    const [items, rules] = await Promise.all([
      s.loadTillItems(t.db, t.register.location_id, data),
      s.priceRules(t.db),
    ]);
    return {
      ...items,
      rules,
      staffName: t.staffName,
    };
  });
export const scanTillCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.extend({ code: z.string().max(100), forReturn: z.boolean().default(false) }).parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.findTillItemByCode(t.db, t.register.location_id, data.code, data.forReturn);
  });
export const checkTillBasket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.extend({ lines: basketSchema }).parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return {
      items: await s.validateBasket(t.db, t.register.location_id, data.lines),
      rules: await s.priceRules(t.db),
    };
  });
export const heldTillBaskets = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    const { data: rows, error } = await t.db
      .from("till_held_baskets")
      .select("id,name,created_at,lines,bill_discount")
      .eq("register_id", t.register.id)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Could not load held baskets.");
    return rows ?? [];
  });
export const holdTillBasket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput
      .extend({
        name: z.string().trim().min(1).max(80),
        lines: basketSchema,
        billDiscount: discountSchema.nullable().default(null),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    await s.validateBasket(t.db, t.register.location_id, data.lines);
    const { error } = await t.db
      .from("till_held_baskets")
      .insert({
        register_id: t.register.id,
        staff_user_id: t.session.staff_user_id,
        name: data.name,
        lines: data.lines,
        bill_discount: data.billDiscount,
      });
    if (error) throw new Error("Could not hold this basket.");
    return { ok: true };
  });
export const removeHeldTillBasket = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.extend({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    const { error } = await t.db
      .from("till_held_baskets")
      .delete()
      .eq("id", data.id)
      .eq("register_id", t.register.id);
    if (error) throw new Error("Could not remove held basket.");
    return { ok: true };
  });
export const completeTillSale = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => saleInput.parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.postSale(t, data);
  });

/* ── Saved customers ─────────────────────────────────────────────────────── */

export const tillCustomers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput.extend({ search: z.string().max(80).default("") }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.searchCustomers(t.db, data.search);
  });

export const saveTillCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput.and(saveCustomerSchema).parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.saveCustomer(t.db, {
      id: data.id,
      firstName: data.firstName,
      familyName: data.familyName,
      companyName: data.companyName,
      phone: data.phone,
      email: data.email,
      notes: data.notes,
    });
  });

/* ── Gift vouchers ───────────────────────────────────────────────────────── */

export const tillVoucherLookup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.extend({ code: z.string().max(60) }).parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.voucherBalance(t.db, data.code);
  });

export const issueTillVoucher = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput
      .extend({
        amountLkr: z.number().finite().positive().max(1e7),
        payments: z.array(paymentSchema).min(1, "Add a payment.").max(8),
        note: z.string().trim().max(120).default(""),
        customerId: z.string().uuid().nullable().default(null),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.issueVoucher(t, data);
  });

/* ── Refunds, returns and manager approval ───────────────────────────────── */

export const approveTillRefund = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput
      .extend({
        staffId: z.string().uuid(),
        pin: z.string().regex(/^\d{4,6}$/),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.approveTillAction(
      t.db,
      t.session.host_user_id,
      data.staffId,
      data.pin,
      s.REFUND_NO_RECEIPT_ACTION,
    );
  });

export const tillRefundLookup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.extend({ receiptNo: z.string().max(40) }).parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.loadSaleForRefund(t.db, data.receiptNo);
  });

export const tillRefundSaleSearch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput
      .extend({
        query: z.string().trim().max(80).default(""),
        day: z.union([z.literal(""), z.string().regex(/^\d{4}-\d{2}-\d{2}$/)]).default(""),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.searchSalesForRefund(t.db, data.query, data.day);
  });

export const completeTillRefund = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput
      .extend({
        refundId: z.string().uuid(),
        receiptNo: z.string().trim().max(40).default(""),
        requests: z
          .array(
            z.object({
              variantId: z.string().uuid(),
              quantity: z.number().finite().positive().max(100000),
            }),
          )
          .min(1)
          .max(200),
        goodwillAmount: z.number().finite().min(0).max(1e7).nullable().default(null),
        destination: z.enum(["original", "store_credit"]),
        restock: z.enum(["sellable", "damaged", "none"]).default("sellable"),
        customerId: z.string().uuid().nullable().default(null),
        note: z.string().trim().max(200).default(""),
        approvalToken: z.string().nullable().default(null),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.postRefund(t, data);
  });

/* ── Daily opening and closing ───────────────────────────────────────────── */

const amountsSchema = z
  .object({ LKR: z.number().finite().min(0).max(1e9), USD: z.number().finite().min(0).max(1e9), EUR: z.number().finite().min(0).max(1e9) })
  .partial();

export const tillDayStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server"), d = await import("./till-day.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return d.currentDay(t.db, t.session.register_id);
  });

export const openTillDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => tokenInput.extend({ float: amountsSchema }).parse(d))
  .handler(async ({ context, data }) => {
    const s = await import("./till.server"), d = await import("./till-day.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return d.openDay(t, data.float);
  });

export const approveTillDayClose = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput.extend({ staffId: z.string().uuid(), pin: z.string().regex(/^\d{4,6}$/) }).parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server"), { CLOSE_DAY_ACTION } = await import("./till-day");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return s.approveTillAction(t.db, t.session.host_user_id, data.staffId, data.pin, CLOSE_DAY_ACTION);
  });

export const closeTillDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    tokenInput
      .extend({
        dayId: z.string().uuid(),
        counted: amountsSchema,
        cardTerminalTotal: z.number().finite().min(0).max(1e9).nullable(),
        floatKept: amountsSchema,
        note: z.string().max(500).default(""),
        approvalToken: z.string().nullable().default(null),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    const s = await import("./till.server"), d = await import("./till-day.server");
    const t = await s.requireTill(context.userId, context.supabase, data.token);
    return d.closeDay(t, await s.priceRules(t.db), data);
  });

export const adminTillDays = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ page: z.number().int().min(0).default(0) }).parse(d))
  .handler(async ({ context, data }) => {
    const d = await import("./till-day.server");
    return d.listDays(context.supabase, data.page);
  });

export const adminTillDayReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ context, data }) => {
    const d = await import("./till-day.server");
    return d.dayReport(context.supabase, data.id);
  });
