// Server-only staff helpers. Uses the admin client because staff rows and accounts
// are never writable from the browser.
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { rolesFor, STAFF_ROLES, type StaffMember, type StaffRole } from "./staff.types";

const ITER = 100_000; // Worker PBKDF2 limit is 100,000
const b64 = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))));

/** PBKDF2-SHA256 hash, stored as pbkdf2$iter$salt$hash. */
export async function hashPin(pin: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITER }, key, 256);
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(bits)}`;
}

const db = () => supabaseAdmin as any;

export async function isOwner(userId: string): Promise<boolean> {
  const { data } = await db().from("user_roles").select("role").eq("user_id", userId).in("role", ["admin", "owner"]);
  return (data ?? []).length > 0;
}

export async function assertOwner(userId: string): Promise<void> {
  if (!(await isOwner(userId))) throw new Error("Not authorised");
}

export async function listStaff(): Promise<StaffMember[]> {
  const [{ data: profiles }, { data: roles }, users] = await Promise.all([
    db().from("staff_profiles").select("*"),
    db().from("user_roles").select("user_id,role"),
    supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  const byUser = new Map<string, string[]>();
  for (const r of roles ?? []) byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r.role]);
  const prof = new Map<string, any>((profiles ?? []).map((p: any) => [p.user_id, p]));
  const out: StaffMember[] = [];
  for (const u of users.data?.users ?? []) {
    const rs = byUser.get(u.id) ?? [];
    const p = prof.get(u.id);
    const role: StaffRole | null = rs.includes("owner") || rs.includes("admin")
      ? "owner"
      : (STAFF_ROLES.find((r) => rs.includes(r)) ?? null);
    if (!p && !role) continue; // shoppers, not staff
    out.push({
      userId: u.id,
      email: u.email ?? "",
      displayName: p?.display_name || u.email?.split("@")[0] || "",
      role,
      homeLocationId: p?.home_location_id ?? null,
      hasPin: Boolean(p?.pin_hash),
      isActive: p ? p.is_active : true,
      lockedUntil: p?.locked_until ?? null,
      lastSignIn: u.last_sign_in_at ?? null,
    });
  }
  return out.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function setRole(userId: string, role: StaffRole): Promise<void> {
  const keep = rolesFor(role);
  const managed = [...STAFF_ROLES, "admin"];
  const del = managed.filter((r) => !keep.includes(r));
  const { error: e1 } = await db().from("user_roles").delete().eq("user_id", userId).in("role", del);
  if (e1) throw new Error("Could not update role");
  const { error: e2 } = await db().from("user_roles")
    .upsert(keep.map((r) => ({ user_id: userId, role: r })), { onConflict: "user_id,role", ignoreDuplicates: true });
  if (e2) throw new Error("Could not update role");
}

export async function upsertProfile(row: Record<string, unknown>): Promise<void> {
  const { error } = await db().from("staff_profiles").upsert({ ...row, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) throw new Error("Could not save staff profile");
}

export async function audit(actorId: string, actorLabel: string, action: string, entityId: string, summary: string) {
  await db().from("admin_audit_log").insert({
    actor_id: actorId, actor_label: actorLabel.slice(0, 160), action, entity: "staff",
    entity_id: entityId, summary, details: {},
  });
}

export async function countActiveOwners(): Promise<number> {
  const list = await listStaff();
  return list.filter((s) => s.role === "owner" && s.isActive).length;
}
