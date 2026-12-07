import { RoleEyebrow } from "@/components/admin/RoleEyebrow";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createStaffFn, listStaffFn, setStaffActiveFn, setStaffPinFn, updateStaffFn } from "@/lib/staff.functions";
import { pinProblem, ROLE_HINT, ROLE_LABEL, STAFF_ROLES, type StaffLocation, type StaffMember, type StaffRole } from "@/lib/staff.types";

export const Route = createFileRoute("/admin/staff")({
  head: () => ({ meta: [{ title: "Staff — Admin — Tallentire House" }, { name: "robots", content: "noindex" }] }),
  component: StaffAdmin,
});

const KEY = ["admin", "staff"];

function StaffAdmin() {
  const { user, isAdmin, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => { if (!loading && !user) navigate({ to: "/login" }); }, [loading, user, navigate]);
  if (loading) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">Loading…</div>;
  if (!isAdmin) return <div className="mx-auto max-w-6xl px-6 py-20 text-sm">You need admin access to view this page.</div>;
  return <StaffBody selfId={user!.id} />;
}

type Editing = { mode: "new" } | { mode: "edit"; m: StaffMember } | { mode: "pin"; m: StaffMember } | null;

function StaffBody({ selfId }: { selfId: string }) {
  const list = useServerFn(listStaffFn);
  const q = useQuery({ queryKey: KEY, queryFn: () => list() });
  const qc = useQueryClient();
  const toggle = useServerFn(setStaffActiveFn);
  const active = useMutation({
    mutationFn: (v: { userId: string; active: boolean }) => toggle({ data: v }),
    onSuccess: (r) => { r.ok ? toast.success("Saved") : toast.error(r.error); qc.invalidateQueries({ queryKey: KEY }); },
    onError: () => toast.error("Could not save"),
  });
  const [editing, setEditing] = useState<Editing>(null);
  const locs = q.data?.locations ?? [];
  const locName = (id: string | null) => locs.find((l) => l.id === id)?.name ?? "—";

  return (
    <div className="mx-auto max-w-5xl px-6 lg:px-10 py-14">
      <p className="eyebrow text-foreground/60"><RoleEyebrow /></p>
      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <h1 className="font-display text-4xl md:text-5xl">Staff</h1>
        <Button onClick={() => setEditing({ mode: "new" })}>Add staff member</Button>
      </div>
      <p className="mt-3 max-w-xl text-sm text-muted-foreground">
        People who can sign in to the till or this admin area. Each person signs in with their email and password, and uses a personal PIN to unlock the till.
      </p>

      {q.isLoading ? <p className="mt-10 text-sm">Loading…</p> : q.isError ? <p className="mt-10 text-sm text-destructive">Could not load staff.</p> : (
        <div className="mt-10 divide-y border-y">
          {(q.data?.staff ?? []).map((m) => (
            <div key={m.userId} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium">{m.displayName}</span>
                  {m.userId === selfId && <Badge variant="outline">You</Badge>}
                  <Badge variant="secondary">{m.role ? ROLE_LABEL[m.role] : "No role"}</Badge>
                  {!m.isActive && <Badge variant="destructive">Deactivated</Badge>}
                  {m.lockedUntil && new Date(m.lockedUntil) > new Date() && <Badge variant="destructive">PIN locked</Badge>}
                </div>
                <p className="mt-1 truncate text-xs text-muted-foreground">
                  {m.email} · {locName(m.homeLocationId)} · {m.hasPin ? "PIN set" : "No PIN yet"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => setEditing({ mode: "edit", m })}>Edit</Button>
                <Button size="sm" variant="outline" onClick={() => setEditing({ mode: "pin", m })}>{m.hasPin ? "Reset PIN" : "Set PIN"}</Button>
                {m.userId !== selfId && (
                  <Button size="sm" variant="outline" disabled={active.isPending}
                    onClick={() => active.mutate({ userId: m.userId, active: !m.isActive })}>
                    {m.isActive ? "Deactivate" : "Reactivate"}
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <section className="mt-12 grid gap-3 sm:grid-cols-2">
        {STAFF_ROLES.map((r) => (
          <div key={r} className="border p-4">
            <p className="text-sm font-medium">{ROLE_LABEL[r]}</p>
            <p className="mt-1 text-xs text-muted-foreground">{ROLE_HINT[r]}</p>
          </div>
        ))}
      </section>

      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          {editing?.mode === "pin" ? <PinForm m={editing.m} onDone={() => setEditing(null)} />
            : editing ? <MemberForm m={editing.mode === "edit" ? editing.m : null} locations={locs} onDone={() => setEditing(null)} />
            : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MemberForm({ m, locations, onDone }: { m: StaffMember | null; locations: StaffLocation[]; onDone: () => void }) {
  const qc = useQueryClient();
  const create = useServerFn(createStaffFn);
  const update = useServerFn(updateStaffFn);
  const shop = locations.find((l) => l.code === "SHOP")?.id ?? null;
  const [name, setName] = useState(m?.displayName ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pin, setPin] = useState("");
  const [role, setRole] = useState<StaffRole>(m?.role ?? "assistant");
  const [loc, setLoc] = useState<string | null>(m ? m.homeLocationId : shop);
  const pinErr = pin ? pinProblem(pin) : null;
  const save = useMutation({
    mutationFn: (): Promise<{ ok: boolean; error?: string }> => m
      ? update({ data: { userId: m.userId, displayName: name, role, homeLocationId: loc } })
      : create({ data: { email, displayName: name, password, role, homeLocationId: loc, pin: pin || null } }),
    onSuccess: (r) => {
      if (!r.ok) return toast.error(r.error ?? "Could not save");
      toast.success(m ? "Saved" : "Staff member added");
      qc.invalidateQueries({ queryKey: KEY });
      onDone();
    },
    onError: () => toast.error("Please check the details and try again."),
  });
  const valid = name.trim() && (m || (/\S+@\S+\.\S+/.test(email) && password.length >= 8 && !pinErr));
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }} className="grid gap-4">
      <DialogHeader><DialogTitle>{m ? `Edit ${m.displayName}` : "Add staff member"}</DialogTitle></DialogHeader>
      <div className="grid gap-1.5"><Label htmlFor="s-name">Name</Label><Input id="s-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></div>
      {!m && <>
        <div className="grid gap-1.5"><Label htmlFor="s-email">Email</Label><Input id="s-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
        <div className="grid gap-1.5"><Label htmlFor="s-pass">Starting password</Label><Input id="s-pass" type="text" value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">At least 8 characters. Give it to them in person; they can change it after signing in.</p></div>
      </>}
      <div className="grid gap-1.5"><Label htmlFor="s-role">Role</Label>
        <select id="s-role" className="h-9 border bg-background px-2 text-sm" value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
          {STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
        <p className="text-xs text-muted-foreground">{ROLE_HINT[role]}</p></div>
      <div className="grid gap-1.5"><Label htmlFor="s-loc">Works at</Label>
        <select id="s-loc" className="h-9 border bg-background px-2 text-sm" value={loc ?? ""} onChange={(e) => setLoc(e.target.value || null)}>
          <option value="">—</option>
          {locations.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select></div>
      {!m && <div className="grid gap-1.5"><Label htmlFor="s-pin">Till PIN (optional)</Label>
        <Input id="s-pin" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        {pinErr && <p className="text-xs text-destructive">{pinErr}</p>}</div>}
      <DialogFooter><Button type="submit" disabled={!valid || save.isPending}>{save.isPending ? "Saving…" : "Save"}</Button></DialogFooter>
    </form>
  );
}

function PinForm({ m, onDone }: { m: StaffMember; onDone: () => void }) {
  const qc = useQueryClient();
  const setPinFn = useServerFn(setStaffPinFn);
  const [pin, setPin] = useState("");
  const err = pin ? pinProblem(pin) : null;
  const save = useMutation({
    mutationFn: () => setPinFn({ data: { userId: m.userId, pin } }),
    onSuccess: (r) => { if (!r.ok) return toast.error(r.error); toast.success("PIN saved"); qc.invalidateQueries({ queryKey: KEY }); onDone(); },
    onError: (e) => toast.error(e instanceof Error ? `Could not save PIN: ${e.message}` : "Could not save PIN"),
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (pin && !err) save.mutate(); }} className="grid gap-4">
      <DialogHeader><DialogTitle>Till PIN for {m.displayName}</DialogTitle></DialogHeader>
      <div className="grid gap-1.5"><Label htmlFor="p-pin">New PIN (4–6 digits)</Label>
        <Input id="p-pin" inputMode="numeric" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
        {err && <p className="text-xs text-destructive">{err}</p>}
        <p className="text-xs text-muted-foreground">Saving also unlocks the PIN if it was locked after wrong attempts. PINs are stored scrambled and can't be viewed later.</p></div>
      <DialogFooter><Button type="submit" disabled={!pin || !!err || save.isPending}>Save PIN</Button></DialogFooter>
    </form>
  );
}
