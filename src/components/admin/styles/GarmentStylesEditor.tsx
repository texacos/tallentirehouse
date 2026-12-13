import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { ImageUploader } from "@/components/admin/products/ImageUploader";
import { useCategoryTree } from "@/lib/categories";
import { styleSlug, type GarmentStyle, type GarmentStyleInput, type Measurements } from "@/lib/garment-styles";
import { adminDeleteGarmentStyle, adminListGarmentStyles, adminSaveGarmentStyle } from "@/lib/garment-styles.functions";

const KEY = ["admin", "garment-styles"];

export function GarmentStylesEditor() {
  const list = useServerFn(adminListGarmentStyles);
  const { data: styles = [], isLoading } = useQuery({ queryKey: KEY, queryFn: () => list() });
  const [editing, setEditing] = useState<GarmentStyleInput | null>(null);
  const tree = useCategoryTree();

  // Clothing categories only (everything below the clothing group).
  const clothing = useMemo(() => {
    const group = tree.getGroup("group-clothing");
    const ids = new Set(group?.children ?? []);
    return tree.categories.filter((c) => ids.has(c.slug)).map((c) => {
      const parent = c.depth === 2 && c.parent ? tree.getCategory(c.parent) : undefined;
      return { slug: c.slug, label: parent ? `${parent.label} › ${c.label}` : c.label };
    });
  }, [tree]);
  const catLabel = (slug: string) => clothing.find((c) => c.slug === slug)?.label ?? slug;

  if (editing) return <StyleForm initial={editing} clothing={clothing} onDone={() => setEditing(null)} />;

  return (
    <div className="mt-10">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-muted-foreground">{styles.length} styles</p>
        <Button
          onClick={() =>
            setEditing({ slug: "", name: "", category_slugs: [], sort_order: (styles.at(-1)?.sort_order ?? 0) + 1 })
          }
        >
          <Plus className="mr-1 h-4 w-4" /> Add style
        </Button>
      </div>
      {isLoading ? (
        <p className="mt-6 text-sm">Loading…</p>
      ) : (
        <ul className="mt-4 divide-y divide-border border-y border-border">
          {styles.map((s) => (
            <li key={s.id} className="grid grid-cols-[3rem_minmax(0,1fr)_auto] items-center gap-4 py-3">
              <div className="h-12 w-12 overflow-hidden bg-muted">
                {s.image_url && <img src={s.image_url} alt="" className="h-full w-full object-cover" />}
              </div>
              <div className="min-w-0">
                <p className="truncate font-medium">{s.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {s.category_slugs.map(catLabel).join(", ") || "No category"} · /clothing/style/{s.slug}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {s.is_active ? <Eye className="h-4 w-4 text-muted-foreground" aria-label="Visible" /> : <EyeOff className="h-4 w-4 text-muted-foreground" aria-label="Hidden" />}
                <Button variant="outline" size="sm" onClick={() => setEditing(s)}>Edit</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StyleForm({
  initial,
  clothing,
  onDone,
}: {
  initial: GarmentStyleInput;
  clothing: Array<{ slug: string; label: string }>;
  onDone: () => void;
}) {
  const qc = useQueryClient();
  const saveFn = useServerFn(adminSaveGarmentStyle);
  const deleteFn = useServerFn(adminDeleteGarmentStyle);
  const [v, setV] = useState<GarmentStyleInput>(initial);
  const isNew = !initial.id;
  const set = (p: Partial<GarmentStyleInput>) => setV((x) => ({ ...x, ...p }));
  const m: Measurements = { columns: v.measurements?.columns ?? [], rows: v.measurements?.rows ?? [] };
  const setM = (next: Measurements) => set({ measurements: next });

  const save = useMutation({
    mutationFn: () => saveFn({ data: { ...v, slug: isNew ? styleSlug(v.slug || v.name) : v.slug } }),
    onSuccess: () => {
      toast.success("Style saved");
      void qc.invalidateQueries({ queryKey: KEY });
      void qc.invalidateQueries({ queryKey: ["garment-styles"] });
      onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save"),
  });
  const remove = useMutation({
    mutationFn: () => deleteFn({ data: { id: initial.id! } }),
    onSuccess: () => {
      toast.success("Style deleted");
      void qc.invalidateQueries({ queryKey: KEY });
      onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not delete"),
  });

  return (
    <div className="mt-10 space-y-6">
      <div className="grid gap-5 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="s-name">Name</Label>
          <Input id="s-name" value={v.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="s-slug">Web address</Label>
          <Input
            id="s-slug"
            value={isNew ? styleSlug(v.slug || v.name) : v.slug}
            disabled={!isNew}
            onChange={(e) => set({ slug: e.target.value })}
          />
          <p className="text-xs text-muted-foreground">
            /clothing/style/{isNew ? styleSlug(v.slug || v.name) : v.slug}{isNew ? " · fixed once saved" : ""}
          </p>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Photo</Label>
        <ImageUploader
          images={v.image_url ? [v.image_url] : []}
          onChange={(imgs) => set({ image_url: imgs[0] ?? "" })}
          max={1}
          withAlts={false}
          compact
        />
      </div>

      <div className="space-y-1.5">
        <Label>Shown under</Label>
        <div className="grid grid-cols-2 gap-1.5 rounded-md border border-border p-3 md:grid-cols-3">
          {clothing.map((c) => {
            const checked = (v.category_slugs ?? []).includes(c.slug);
            return (
              <label key={c.slug} className={`flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-xs ${checked ? "bg-accent text-accent-foreground" : "hover:bg-accent/40"}`}>
                <input
                  type="checkbox"
                  className="accent-foreground"
                  checked={checked}
                  onChange={() =>
                    set({ category_slugs: checked ? (v.category_slugs ?? []).filter((x) => x !== c.slug) : [...(v.category_slugs ?? []), c.slug] })
                  }
                />
                <span className="truncate">{c.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="s-desc">Silhouette & design</Label>
        <Textarea id="s-desc" rows={4} maxLength={4000} value={v.description ?? ""} onChange={(e) => set({ description: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-story">Story behind the name (optional)</Label>
        <Textarea id="s-story" rows={3} maxLength={4000} value={v.name_story ?? ""} onChange={(e) => set({ name_story: e.target.value })} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="s-fit">Size & fit</Label>
        <Textarea id="s-fit" rows={3} maxLength={4000} value={v.size_fit ?? ""} onChange={(e) => set({ size_fit: e.target.value })} />
      </div>

      <div className="space-y-2">
        <Label>Measurements</Label>
        <div className="overflow-x-auto">
          <table className="text-sm">
            <thead>
              <tr>
                <th className="p-1 text-left text-xs font-normal text-muted-foreground">Size</th>
                {m.columns.map((col, ci) => (
                  <th key={ci} className="p-1">
                    <div className="flex items-center gap-1">
                      <Input aria-label={`Measurement ${ci + 1}`} className="h-8 w-28" value={col} placeholder="e.g. Bust (cm)"
                        onChange={(e) => setM({ ...m, columns: m.columns.map((c, i) => (i === ci ? e.target.value : c)) })} />
                      <button type="button" aria-label="Remove measurement" className="text-muted-foreground hover:text-foreground"
                        onClick={() => setM({ columns: m.columns.filter((_, i) => i !== ci), rows: m.rows.map((r) => ({ ...r, values: r.values.filter((_, i) => i !== ci) })) })}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {m.rows.map((row, ri) => (
                <tr key={ri}>
                  <td className="p-1">
                    <div className="flex items-center gap-1">
                      <Input aria-label={`Size ${ri + 1}`} className="h-8 w-20" value={row.size} placeholder="S"
                        onChange={(e) => setM({ ...m, rows: m.rows.map((r, i) => (i === ri ? { ...r, size: e.target.value } : r)) })} />
                      <button type="button" aria-label="Remove size" className="text-muted-foreground hover:text-foreground"
                        onClick={() => setM({ ...m, rows: m.rows.filter((_, i) => i !== ri) })}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                  {m.columns.map((_, ci) => (
                    <td key={ci} className="p-1">
                      <Input aria-label={`Size ${row.size || ri + 1} measurement ${ci + 1}`} className="h-8 w-28" value={row.values[ci] ?? ""}
                        onChange={(e) => setM({ ...m, rows: m.rows.map((r, i) => {
                          if (i !== ri) return r;
                          const values = [...r.values];
                          while (values.length < m.columns.length) values.push("");
                          values[ci] = e.target.value;
                          return { ...r, values };
                        }) })} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => setM({ ...m, rows: [...m.rows, { size: "", values: m.columns.map(() => "") }] })}>Add size</Button>
          <Button type="button" variant="outline" size="sm" disabled={m.columns.length >= 12}
            onClick={() => setM({ columns: [...m.columns, ""], rows: m.rows.map((r) => ({ ...r, values: [...r.values, ""] })) })}>Add measurement</Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-6">
        <label className="flex items-center gap-2 text-sm">
          <Switch checked={v.is_active !== false} onCheckedChange={(c) => set({ is_active: c })} /> Visible on website
        </label>
        <div className="flex items-center gap-2">
          <Label htmlFor="s-order">Display order</Label>
          <Input id="s-order" type="number" min={0} className="h-9 w-24" value={String(v.sort_order ?? 0)} onChange={(e) => set({ sort_order: Number(e.target.value) || 0 })} />
        </div>
      </div>

      <div className="flex flex-wrap gap-3 border-t border-border pt-6">
        <Button onClick={() => save.mutate()} disabled={save.isPending || !v.name.trim()}>{save.isPending ? "Saving…" : "Save style"}</Button>
        <Button variant="outline" onClick={onDone}>Cancel</Button>
        {!isNew && (
          <Button variant="ghost" className="ml-auto text-destructive" disabled={remove.isPending}
            onClick={() => { if (window.confirm(`Delete ${v.name}?`)) remove.mutate(); }}>
            Delete
          </Button>
        )}
      </div>
    </div>
  );
}

export type { GarmentStyle };
