import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { deleteBlocker, slugify } from "@/lib/category-rules";

type Cat = {
  id: string;
  slug: string;
  label: string;
  parent_id: string | null;
  sort_order: number;
  unit: string;
  is_active: boolean;
};

const KEY = ["admin-categories"];

export function CategoryEditor() {
  const qc = useQueryClient();
  const cats = useQuery({
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("categories")
        .select("id,slug,label,parent_id,sort_order,unit,is_active")
        .order("sort_order");
      if (error) throw error;
      return data as Cat[];
    },
  });
  const usage = useQuery({
    queryKey: ["admin-category-usage"],
    queryFn: async () => {
      const { data, error } = await supabase.from("products").select("categories");
      if (error) throw error;
      const m = new Map<string, number>();
      for (const p of data ?? []) for (const s of p.categories ?? []) m.set(s, (m.get(s) ?? 0) + 1);
      return m;
    },
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: KEY });
    void qc.invalidateQueries({ queryKey: ["categories"] });
  };
  const run = useMutation({
    mutationFn: async (fn: () => PromiseLike<{ error: { message: string } | null }>) => {
      const { error } = await fn();
      if (error) throw new Error(error.message);
    },
    onSuccess: refresh,
    onError: (e: Error) =>
      toast.error(e.message.includes("duplicate") ? "That web address is already used by another category." : "Could not save the change."),
  });

  const rows = cats.data ?? [];
  const groups = useMemo(() => rows.filter((r) => !r.parent_id).sort((a, b) => a.sort_order - b.sort_order), [rows]);
  const childrenOf = (id: string) => rows.filter((r) => r.parent_id === id).sort((a, b) => a.sort_order - b.sort_order);

  const update = (id: string, patch: Partial<Cat>) =>
    run.mutate(() => supabase.from("categories").update(patch).eq("id", id));

  const move = (list: Cat[], i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    const a = list[i], b = list[j];
    run.mutate(async () => {
      const r1 = await supabase.from("categories").update({ sort_order: j }).eq("id", a.id);
      if (r1.error) return r1;
      return supabase.from("categories").update({ sort_order: i }).eq("id", b.id);
    });
  };

  const add = (label: string, parent: Cat | null) => {
    const slug = slugify(label);
    if (!slug) return;
    const siblings = parent ? childrenOf(parent.id) : groups;
    run.mutate(() =>
      supabase.from("categories").insert({
        slug,
        label: label.trim(),
        parent_id: parent?.id ?? null,
        sort_order: siblings.length,
        unit: parent?.unit ?? "piece",
        is_active: true,
      }),
    );
  };

  const remove = (c: Cat) => {
    const blocker = deleteBlocker(childrenOf(c.id).length, usage.data?.get(c.slug) ?? 0);
    if (blocker) return toast.error(`Can't delete “${c.label}”. ${blocker}`);
    if (!window.confirm(`Delete “${c.label}”?`)) return;
    run.mutate(() => supabase.from("categories").delete().eq("id", c.id));
  };

  if (cats.isLoading) return <p className="mt-10 text-sm">Loading…</p>;
  if (cats.error) return <p className="mt-10 text-sm text-destructive">Could not load categories.</p>;

  return (
    <div className="mt-10 space-y-6">
      {groups.map((g, gi) => (
        <section key={g.id} className="border border-border">
          <Row
            cat={g}
            isGroup
            count={childrenOf(g.id).reduce((n, c) => n + (usage.data?.get(c.slug) ?? 0), 0)}
            onRename={(label) => update(g.id, { label })}
            onUnit={(unit) => update(g.id, { unit })}
            onToggle={() => update(g.id, { is_active: !g.is_active })}
            onUp={() => move(groups, gi, -1)}
            onDown={() => move(groups, gi, 1)}
            onDelete={() => remove(g)}
            onParent={null}
            groups={groups}
          />
          <div className="divide-y divide-border border-t border-border">
            {childrenOf(g.id).map((c, ci, list) => (
              <Row
                key={c.id}
                cat={c}
                count={usage.data?.get(c.slug) ?? 0}
                onRename={(label) => update(c.id, { label })}
                onUnit={(unit) => update(c.id, { unit })}
                onToggle={() => update(c.id, { is_active: !c.is_active })}
                onUp={() => move(list, ci, -1)}
                onDown={() => move(list, ci, 1)}
                onDelete={() => remove(c)}
                onParent={(pid) => update(c.id, { parent_id: pid, sort_order: childrenOf(pid).length })}
                groups={groups}
              />
            ))}
            <AddRow placeholder={`New category in ${g.label}`} onAdd={(l) => add(l, g)} />
          </div>
        </section>
      ))}
      <div className="border border-dashed border-border">
        <AddRow placeholder="New top-level group" onAdd={(l) => add(l, null)} />
      </div>
    </div>
  );
}

function Row(props: {
  cat: Cat;
  isGroup?: boolean;
  count: number;
  groups: Cat[];
  onRename: (l: string) => void;
  onUnit: (u: string) => void;
  onToggle: () => void;
  onUp: () => void;
  onDown: () => void;
  onDelete: () => void;
  onParent: ((pid: string) => void) | null;
}) {
  const { cat } = props;
  const [label, setLabel] = useState(cat.label);
  return (
    <div className={`flex flex-wrap items-center gap-3 px-4 py-3 ${props.isGroup ? "bg-muted/40" : "pl-8"} ${cat.is_active ? "" : "opacity-60"}`}>
      <Input
        aria-label={`Name of ${cat.label}`}
        value={label}
        onChange={(e) => setLabel(e.target.value)}
        onBlur={() => label.trim() && label.trim() !== cat.label && props.onRename(label.trim())}
        className={`min-w-0 flex-1 basis-48 ${props.isGroup ? "font-display text-lg" : ""}`}
      />
      <span className="w-28 shrink-0 truncate text-xs text-muted-foreground" title={`/${cat.slug}`}>/{cat.slug}</span>
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{props.count} product{props.count === 1 ? "" : "s"}</span>
      <select
        aria-label={`Unit for ${cat.label}`}
        value={cat.unit}
        onChange={(e) => props.onUnit(e.target.value)}
        className="h-9 shrink-0 border border-input bg-background px-2 text-sm"
      >
        <option value="piece">Pieces</option>
        <option value="metre">Metres</option>
        <option value="unique">One of a kind</option>
      </select>
      {props.onParent && (
        <select
          aria-label={`Group for ${cat.label}`}
          value={cat.parent_id ?? ""}
          onChange={(e) => props.onParent!(e.target.value)}
          className="h-9 shrink-0 border border-input bg-background px-2 text-sm"
        >
          {props.groups.map((g) => (
            <option key={g.id} value={g.id}>{g.label}</option>
          ))}
        </select>
      )}
      <div className="flex shrink-0 gap-1">
        <Button size="icon" variant="ghost" aria-label="Move up" onClick={props.onUp}><ArrowUp className="h-4 w-4" /></Button>
        <Button size="icon" variant="ghost" aria-label="Move down" onClick={props.onDown}><ArrowDown className="h-4 w-4" /></Button>
        <Button size="icon" variant="ghost" aria-label={cat.is_active ? "Hide from shop" : "Show in shop"} onClick={props.onToggle}>
          {cat.is_active ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
        </Button>
        <Button size="icon" variant="ghost" aria-label={`Delete ${cat.label}`} onClick={props.onDelete}><Trash2 className="h-4 w-4" /></Button>
      </div>
    </div>
  );
}

function AddRow({ placeholder, onAdd }: { placeholder: string; onAdd: (label: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      className="flex items-center gap-3 px-4 py-3 pl-8"
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.trim()) return;
        onAdd(v);
        setV("");
      }}
    >
      <Input value={v} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="min-w-0 flex-1" />
      <Button type="submit" variant="outline" size="sm"><Plus className="mr-1 h-4 w-4" />Add</Button>
    </form>
  );
}
