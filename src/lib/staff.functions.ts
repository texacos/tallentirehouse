import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { createStaffSchema, pinSchema, updateStaffSchema, type StaffLocation, type StaffMember } from "./staff.types";

const label = (claims: unknown) => {
  const c = (claims ?? {}) as Record<string, unknown>;
  return typeof c["email"] === "string" ? c["email"] : "owner";
};

export const listStaffFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ staff: StaffMember[]; locations: StaffLocation[] }> => {
    const s = await import("./staff.server");
    await s.assertOwner(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: locs } = await (supabaseAdmin as any).from("locations").select("id,code,name").eq("is_active", true).order("code");
    return { staff: await s.listStaff(), locations: (locs ?? []) as StaffLocation[] };
  });

export const createStaffFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => createStaffSchema.parse(d))
  .handler(async ({ data, context }) => {
    const s = await import("./staff.server");
    await s.assertOwner(context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email, password: data.password, email_confirm: true,
      user_metadata: { display_name: data.displayName },
    });
    if (error || !created.user) {
      const msg = error?.message ?? "";
      const reason = /already|registered|exists/i.test(msg)
        ? "An account with this email already exists."
        : /weak|guess|pwned|leak/i.test(msg)
          ? "This password is too common or has appeared in a data leak. Please choose a different, less guessable password."
          : /password/i.test(msg)
            ? "The password isn't accepted. Use at least 8 characters with a mix of letters and numbers."
            : "Could not create the account.";
      return { ok: false as const, error: reason };
    }
    const id = created.user.id;
    await s.upsertProfile({
      user_id: id, display_name: data.displayName, home_location_id: data.homeLocationId,
      pin_hash: data.pin ? await s.hashPin(data.pin) : null, is_active: true,
    });
    await s.setRole(id, data.role);
    await s.audit(context.userId, label(context.claims), "staff.create", id, `Added ${data.displayName} as ${data.role}`);
    return { ok: true as const };
  });

export const updateStaffFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => updateStaffSchema.parse(d))
  .handler(async ({ data, context }) => {
    const s = await import("./staff.server");
    await s.assertOwner(context.userId);
    const list = await s.listStaff();
    const cur = list.find((m) => m.userId === data.userId);
    if (!cur) return { ok: false as const, error: "Staff member not found." };
    if (cur.role === "owner" && data.role !== "owner") {
      if (data.userId === context.userId) return { ok: false as const, error: "You can't remove your own owner access." };
      if (list.filter((m) => m.role === "owner" && m.isActive).length <= 1)
        return { ok: false as const, error: "There must always be at least one owner." };
    }
    await s.upsertProfile({ user_id: data.userId, display_name: data.displayName, home_location_id: data.homeLocationId, is_active: cur.isActive });
    await s.setRole(data.userId, data.role);
    await s.audit(context.userId, label(context.claims), "staff.update", data.userId, `Updated ${data.displayName} (${data.role})`);
    return { ok: true as const };
  });

export const setStaffPinFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid(), pin: pinSchema }).parse(d))
  .handler(async ({ data, context }) => {
    const s = await import("./staff.server");
    await s.assertOwner(context.userId);
    const cur = (await s.listStaff()).find((m) => m.userId === data.userId);
    if (!cur) return { ok: false as const, error: "Staff member not found." };
    await s.upsertProfile({
      user_id: data.userId, display_name: cur.displayName, pin_hash: await s.hashPin(data.pin),
      failed_pin_attempts: 0, locked_until: null, is_active: cur.isActive,
    });
    await s.audit(context.userId, label(context.claims), "staff.pin", data.userId, `Set till PIN for ${cur.displayName}`);
    return { ok: true as const };
  });

export const setStaffActiveFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid(), active: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const s = await import("./staff.server");
    await s.assertOwner(context.userId);
    if (data.userId === context.userId && !data.active) return { ok: false as const, error: "You can't deactivate yourself." };
    const list = await s.listStaff();
    const cur = list.find((m) => m.userId === data.userId);
    if (!cur) return { ok: false as const, error: "Staff member not found." };
    if (!data.active && cur.role === "owner" && list.filter((m) => m.role === "owner" && m.isActive).length <= 1)
      return { ok: false as const, error: "There must always be at least one owner." };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration: data.active ? "none" : "876000h" });
    if (error) return { ok: false as const, error: "Could not change sign-in access." };
    await s.upsertProfile({ user_id: data.userId, display_name: cur.displayName, is_active: data.active, failed_pin_attempts: 0, locked_until: null });
    await s.audit(context.userId, label(context.claims), data.active ? "staff.activate" : "staff.deactivate", data.userId,
      `${data.active ? "Reactivated" : "Deactivated"} ${cur.displayName}`);
    return { ok: true as const };
  });
