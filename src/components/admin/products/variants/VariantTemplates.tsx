import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Archive, ArchiveRestore, ArrowDown, ArrowUp, Copy, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCategoryTree } from "@/lib/categories";
import type { AdminVariant } from "@/lib/admin-products.types";
import { adminCheckVariantSkus, adminSaveAbbreviation, adminSaveVariantTemplate, adminVariantTemplates } from "@/lib/variant-admin.functions";
import {
  heaviestVariantWeight, templateDrafts, templateLabel, templateRowsFrom, variantKey,
  type SkuAttribute, type TemplateInclude, type TemplateRow,
} from "@/lib/variant-rules";
import { TEMPLATE_STARTERS, abbreviationSchema, variantTemplateSchema, type VariantAbbreviation, type VariantTemplate } from "@/lib/variant-templates";
import { draftVariant, reactivated, variantLabel, type InactiveVariant } from "./draft";

export const TEMPLATES_KEY = ["variant-templates"] as const;

export function useVariantTemplates(enabled = true) {
  const fn = useServerFn(adminVariantTemplates);
  return useQuery({ queryKey: TEMPLATES_KEY, queryFn: () => fn(), enabled, staleTime: 60_000 });
}

function useSaveTemplate() {
  const fn = useServerFn(adminSaveVariantTemplate);
  const client = useQueryClient();
  return useMutation({
    mutationFn: (t: unknown) => fn({ data: t as never }),
    onSuccess: () => client.invalidateQueries({ queryKey: TEMPLATES_KEY }),
    onError: (e) => toast.error(e.message),
  });
}

const ATTRS: Array<{ id: SkuAttribute; label: string }> = [{ id: "size", label: "Size" }, { id: "colour", label: "Colour" }, { id: "material", label: "Material" }];
const money = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function CategoryPicker({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const tree = useCategoryTree();
  const options = [...tree.groups.map((g) => ({ slug: g.slug, label: g.label, depth: 0 })), ...tree.categories.map((c) => ({ slug: c.slug, label: c.label, depth: c.depth ?? 1 }))];
  return (
    <div className="max-h-40 overflow-auto rounded-md border border-border p-2" role="group" aria-label="Associated categories">
      {options.map((o) => (
        <label key={o.slug} className="flex items-center gap-2 py-0.5 text-sm" style={{ paddingLeft: o.depth * 14 }}>
          <Checkbox checked={value.includes(o.slug)} onCheckedChange={(on) => onChange(on ? [...value, o.slug] : value.filter((s) => s !== o.slug))} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

// ---------- Apply ----------

export function ApplyTemplateDialog({
  productId, parentSku, productColour, productPrice, productWeight, existing, inactive, initialTemplateId, onApply, onManage, onClose,
}: {
  productId: string | null;
  parentSku: string;
  productColour: string;
  productPrice: number;
  productWeight: number;
  existing: AdminVariant[];
  inactive: InactiveVariant[];
  initialTemplateId?: string;
  onApply: (rows: AdminVariant[], productWeight: number | null) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  const query = useVariantTemplates();
  const templates = (query.data?.templates ?? []).filter((t) => !t.is_archived);
  const [id, setId] = useState(initialTemplateId ?? "");
  const [setWeight, setSetWeight] = useState(false);
  const [commonPrice, setCommonPrice] = useState("");
  const template = templates.find((t) => t.id === id) ?? (templates.length === 1 ? templates[0] : undefined);
  const rows = useMemo(() => {
    if (!template) return [];
    const taken = new Set(existing.map((v) => v.sku.toUpperCase()).filter(Boolean));
    const seen = new Set<string>();
    return templateDrafts(template.rows, { parentSku, productPrice: commonPrice.trim() ? Number(commonPrice) : 0, productColour, attributes: template.sku_attributes, abbreviations: query.data?.abbreviations ?? [] }).map((d) => {
      const key = variantKey(d);
      const duplicate = !!d.sku && (taken.has(d.sku.toUpperCase()) || seen.has(d.sku.toUpperCase()));
      if (d.sku) seen.add(d.sku.toUpperCase());
      const status = existing.some((v) => variantKey(v) === key) ? ("exists" as const) : inactive.some((v) => variantKey(v) === key) ? ("inactive" as const) : ("new" as const);
      return { draft: d, key, duplicate, status };
    });
  }, [template, existing, inactive, parentSku, productPrice, productColour, query.data, commonPrice]);
  const fresh = rows.filter((r) => r.status === "new" && r.draft.sku && !r.duplicate);
  const checkFn = useServerFn(adminCheckVariantSkus);
  const clashes = useQuery({
    queryKey: ["variant-sku-check", productId, "template", fresh.map((r) => r.draft.sku).join("|")],
    queryFn: () => checkFn({ data: { productId, entries: fresh.map((r) => ({ sku: r.draft.sku, original: "" })) } }),
    enabled: fresh.length > 0,
    staleTime: 10_000,
  });
  const clash = (sku: string) => (clashes.data ?? []).find((c) => c.sku.toUpperCase() === sku.toUpperCase())?.reason;
  const adding = rows.filter((r) => r.status !== "exists");
  const blocked = rows.some((r) => r.status === "new" && (r.duplicate || (r.draft.sku && clash(r.draft.sku))));
  const heaviest = heaviestVariantWeight(adding.filter((r) => r.status === "new").map((r) => r.draft));

  const confirm = () => {
    onApply(
      adding.flatMap((r) => {
        if (r.status === "inactive") {
          const match = inactive.find((v) => variantKey(v) === r.key);
          return match ? [reactivated(match)] : [];
        }
        return [draftVariant({ size: r.draft.size, colour: r.draft.colour, material: r.draft.material, sku: r.draft.sku, price: r.draft.price, attributes: { price_source: template?.rows[rows.indexOf(r)]?.price == null ? (commonPrice.trim() ? "explicit" : "missing") : "explicit" }, weight_kg: r.draft.weight_kg })];
      }),
      setWeight && heaviest != null ? heaviest : null,
    );
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-3xl overflow-auto">
        <DialogHeader>
          <DialogTitle>Apply template</DialogTitle>
          <DialogDescription>Adds missing variants as unsaved rows. Existing variants, stock and SKUs are never changed.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-56 flex-1 space-y-1.5">
            <Label>Template</Label>
            <Select value={template?.id ?? ""} onValueChange={setId}>
              <SelectTrigger aria-label="Template"><SelectValue placeholder={templates.length ? "Choose a template" : "No templates yet"} /></SelectTrigger>
              <SelectContent>{templates.map((t) => <SelectItem key={t.id} value={t.id}>{t.name} ({t.rows.length})</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button type="button" variant="outline" onClick={onManage}>Manage templates</Button>
        </div>
        <p className="text-xs text-muted-foreground">Blank template prices remain missing unless you explicitly apply a common price. Zero prices require confirmation before publication.</p>
        <div className="space-y-1"><Label htmlFor="template-common-price">Apply common price to unspecified variants (USD)</Label><Input id="template-common-price" type="number" min={0} value={commonPrice} placeholder="Leave missing" onChange={e => setCommonPrice(e.target.value)} /><Button type="button" variant="outline" onClick={() => setCommonPrice(String(productPrice))}>Use current product price explicitly</Button></div>
        {template && (
          <>
            <div className="max-h-72 overflow-auto rounded-md border border-border">
              <table className="w-full text-sm" aria-label="Template variants">
                <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                  <tr><th className="p-2 font-normal">Variant</th><th className="p-2 font-normal">SKU</th><th className="p-2 text-right font-normal">Price</th><th className="p-2 text-right font-normal">Weight</th><th className="p-2 font-normal">Result</th></tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const problem = r.status === "new" ? (r.duplicate ? "SKU already used in this product" : r.draft.sku ? clash(r.draft.sku) : undefined) : undefined;
                    return (
                      <tr key={`${r.key}-${i}`} className="border-t border-border">
                        <td className="p-2">{variantLabel(r.draft)}</td>
                        <td className="p-2 font-mono text-xs">{r.status === "new" ? r.draft.sku || <span className="font-sans text-muted-foreground">Enter after adding</span> : "—"}</td>
                        <td className="p-2 text-right tabular-nums">{template.rows[i]?.price == null ? commonPrice.trim() ? `Common price: USD ${money(Number(commonPrice))}` : "Not specified" : r.draft.price === 0 ? "USD 0.00 — intentionally free" : `USD ${money(r.draft.price)}`}</td>
                        <td className="p-2 text-right tabular-nums">{r.draft.weight_kg > 0 ? `${r.draft.weight_kg} kg` : "Product weight"}</td>
                        <td className={problem ? "p-2 text-xs text-destructive" : "p-2 text-xs text-muted-foreground"}>
                          {problem ?? (r.status === "exists" ? "Already exists — kept as is" : r.status === "inactive" ? "Inactive variant — will be reactivated" : "Will be added")}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!template.inherit_image && <p className="text-xs text-muted-foreground">This template expects each variant to get its own photograph; until then the main product image is used.</p>}
            {false && heaviest != null && heaviest !== productWeight && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={setWeight} onCheckedChange={(on) => setSetWeight(on === true)} />
                Set product weight to heaviest variant ({productWeight} kg → {heaviest} kg)
              </label>
            )}
          </>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm" role="status">{template ? <><strong>{adding.length} variant{adding.length === 1 ? "" : "s"} will be added</strong>{rows.length - adding.length > 0 && ` · ${rows.length - adding.length} already exist`}</> : "Choose a template to preview it."}</p>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="button" disabled={!template || adding.length === 0 || blocked} onClick={confirm}>Apply template</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Save existing variants as a template ----------

export function SaveTemplateDialog({ variants, parentSku, categories, onClose }: { variants: AdminVariant[]; parentSku: string; categories: string[]; onClose: () => void }) {
  const [name, setName] = useState("");
  const [cats, setCats] = useState<string[]>([]);
  const [include, setInclude] = useState<TemplateInclude>({ colour: false, material: false, sku_suffix: true, price: false, weight: false });
  const save = useSaveTemplate();
  const rows = templateRowsFrom(variants, parentSku, include);
  const options: Array<{ id: keyof TemplateInclude; label: string }> = [
    { id: "sku_suffix", label: "SKU suffixes" }, { id: "colour", label: "Colours" }, { id: "material", label: "Materials" }, { id: "price", label: "Prices" }, { id: "weight", label: "Weights" },
  ];
  const submit = async () => {
    const parsed = variantTemplateSchema.safeParse({ name, category_slugs: cats, rows, sku_attributes: ["size"], inherit_image: true });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the template"); return; }
    await save.mutateAsync(parsed.data);
    toast.success(`Template "${parsed.data.name}" saved`);
    onClose();
  };
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-2xl overflow-auto">
        <DialogHeader>
          <DialogTitle>Save as template</DialogTitle>
          <DialogDescription>Saves labels and the details you tick. Stock, full SKUs, barcodes, photographs and product links are never copied.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5"><Label htmlFor="tpl-name">Template name</Label><Input id="tpl-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder="e.g. Cotton Cushions" /></div>
        <fieldset className="flex flex-wrap gap-x-5 gap-y-2">
          <legend className="mb-1 text-sm font-medium">Include</legend>
          {options.map((o) => (
            <label key={o.id} className="flex items-center gap-2 text-sm"><Checkbox checked={include[o.id]} onCheckedChange={(on) => setInclude({ ...include, [o.id]: on === true })} />{o.label}</label>
          ))}
        </fieldset>
        <div className="space-y-1.5">
          <Label>Offer for these categories (optional)</Label>
          <CategoryPicker value={cats} onChange={setCats} />
          {categories.length > 0 && <Button type="button" variant="ghost" size="sm" onClick={() => setCats([...new Set([...cats, ...categories])])}>Add this product's categories</Button>}
        </div>
        <ul className="rounded-md border border-border text-sm" aria-label="Template preview">
          {rows.map((r, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 border-b border-border px-3 py-1.5 last:border-b-0">
              <span>{templateLabel(r)}{r.colour && ` · ${r.colour}`}{r.material && ` · ${r.material}`}</span>
              <span className="text-xs text-muted-foreground">{[r.sku_suffix && `suffix ${r.sku_suffix}`, r.price != null && `USD ${money(r.price)}`, r.weight_kg != null && `${r.weight_kg} kg`].filter(Boolean).join(" · ")}</span>
            </li>
          ))}
        </ul>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="button" disabled={save.isPending || !name.trim() || rows.length === 0} onClick={() => void submit()}>Save template</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Manage templates and abbreviations ----------

type Draft = { id?: string; name: string; category_slugs: string[]; rows: TemplateRow[]; sku_attributes: SkuAttribute[]; inherit_image: boolean; is_archived: boolean };
const blankRow = (): TemplateRow => ({ label: "", imperial: "", colour: "", material: "", sku_suffix: "", price: null, weight_kg: null });
const blankTemplate = (): Draft => ({ name: "", category_slugs: [], rows: [blankRow()], sku_attributes: ["size"], inherit_image: true, is_archived: false });
const num = (text: string): number | null => (text.trim() === "" || !Number.isFinite(Number(text)) ? null : Math.max(0, Number(text)));

function TemplateEditor({ initial, onDone }: { initial: Draft; onDone: () => void }) {
  const [t, setT] = useState<Draft>(initial);
  const save = useSaveTemplate();
  const tree = useCategoryTree();
  const setRow = (i: number, p: Partial<TemplateRow>) => setT({ ...t, rows: t.rows.map((r, idx) => (idx === i ? { ...r, ...p } : r)) });
  const move = (i: number, d: number) => {
    const rows = [...t.rows];
    const [row] = rows.splice(i, 1);
    if (row) rows.splice(i + d, 0, row);
    setT({ ...t, rows });
  };
  const submit = async () => {
    const parsed = variantTemplateSchema.safeParse(t);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the template"); return; }
    await save.mutateAsync(parsed.data);
    toast.success("Template saved. Products already created from it are not changed.");
    onDone();
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="space-y-1.5"><Label htmlFor="te-name">Template name</Label><Input id="te-name" value={t.name} maxLength={120} onChange={(e) => setT({ ...t, name: e.target.value })} /></div>
        {!t.id && (
          <Select onValueChange={(name) => { const s = TEMPLATE_STARTERS.find((x) => x.name === name); if (s) setT({ ...t, name: t.name || s.name, rows: s.rows.map((r) => ({ ...r })) }); }}>
            <SelectTrigger aria-label="Start from an example" className="w-56"><SelectValue placeholder="Start from an example" /></SelectTrigger>
            <SelectContent>{TEMPLATE_STARTERS.map((s) => <SelectItem key={s.name} value={s.name}>{s.name}</SelectItem>)}</SelectContent>
          </Select>
        )}
      </div>
      <div className="overflow-x-auto rounded-md border border-border">
        <table className="w-full min-w-[720px] text-sm" aria-label="Template variants">
          <thead className="text-left text-xs text-muted-foreground">
            <tr><th className="p-2 font-normal">Label / size</th><th className="p-2 font-normal">Imperial (optional)</th><th className="p-2 font-normal">Colour</th><th className="p-2 font-normal">Material</th><th className="p-2 font-normal">SKU suffix</th><th className="p-2 font-normal">Price</th><th className="p-2 font-normal">Weight kg</th><th className="p-2" /></tr>
          </thead>
          <tbody>
            {t.rows.map((r, i) => (
              <tr key={i} className="border-t border-border">
                <td className="p-1"><Input aria-label={`Label ${i + 1}`} className="h-8" value={r.label} maxLength={60} onChange={(e) => setRow(i, { label: e.target.value })} /></td>
                <td className="p-1"><Input aria-label={`Imperial ${i + 1}`} className="h-8" value={r.imperial} maxLength={40} placeholder={'20" x 20"'} onChange={(e) => setRow(i, { imperial: e.target.value })} /></td>
                <td className="p-1"><Input aria-label={`Colour ${i + 1}`} className="h-8" value={r.colour} maxLength={60} onChange={(e) => setRow(i, { colour: e.target.value })} /></td>
                <td className="p-1"><Input aria-label={`Material ${i + 1}`} className="h-8" value={r.material} maxLength={60} onChange={(e) => setRow(i, { material: e.target.value })} /></td>
                <td className="p-1"><Input aria-label={`SKU suffix ${i + 1}`} className="h-8 w-24 font-mono text-xs uppercase" value={r.sku_suffix} maxLength={40} placeholder="Auto" onChange={(e) => setRow(i, { sku_suffix: e.target.value })} /></td>
                <td className="p-1"><Input aria-label={`Price ${i + 1}`} className="h-8 w-20" type="number" min={0} step={0.5} value={r.price ?? ""} placeholder="Product price" onChange={(e) => setRow(i, { price: num(e.target.value) })} /></td>
                <td className="p-1"><Input aria-label={`Weight ${i + 1}`} className="h-8 w-20" type="number" min={0} step={0.01} value={r.weight_kg ?? ""} placeholder="Product price" onChange={(e) => setRow(i, { weight_kg: num(e.target.value) })} /></td>
                <td className="whitespace-nowrap p-1">
                  <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Move row ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                  <Button type="button" variant="ghost" size="icon" className="size-7" aria-label={`Move row ${i + 1} down`} disabled={i === t.rows.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                  <Button type="button" variant="ghost" size="icon" className="size-7 text-destructive" aria-label={`Remove row ${i + 1}`} disabled={t.rows.length === 1} onClick={() => setT({ ...t, rows: t.rows.filter((_, idx) => idx !== i) })}><Trash2 /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => setT({ ...t, rows: [...t.rows, blankRow()] })}><Plus /> Add row</Button>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <fieldset className="flex flex-wrap gap-x-4 gap-y-1">
            <legend className="mb-1 text-sm font-medium">Build the SKU suffix from</legend>
            {ATTRS.map((a) => (
              <label key={a.id} className="flex items-center gap-2 text-sm">
                <Checkbox checked={t.sku_attributes.includes(a.id)} onCheckedChange={(on) => setT({ ...t, sku_attributes: on ? [...t.sku_attributes, a.id] : t.sku_attributes.filter((x) => x !== a.id) })} />{a.label}
              </label>
            ))}
          </fieldset>
          <p className="text-xs text-muted-foreground">A suffix typed in a row always wins. Leave Colour unticked when the product SKU already contains the colour.</p>
          <label className="flex items-center gap-2 text-sm"><Switch checked={t.inherit_image} onCheckedChange={(on) => setT({ ...t, inherit_image: on })} />Variants use the main product image</label>
        </div>
        <div className="space-y-1.5">
          <Label>Offer for these categories</Label>
          <CategoryPicker value={t.category_slugs} onChange={(category_slugs) => setT({ ...t, category_slugs })} />
          {t.category_slugs.length > 0 && <p className="text-xs text-muted-foreground">{t.category_slugs.map((s) => tree.label(s)).join(", ")}</p>}
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>Cancel</Button>
        <Button type="button" disabled={save.isPending} onClick={() => void submit()}>Save template</Button>
      </div>
    </div>
  );
}

function Abbreviations({ list }: { list: VariantAbbreviation[] }) {
  const fn = useServerFn(adminSaveAbbreviation);
  const client = useQueryClient();
  const save = useMutation({ mutationFn: (a: unknown) => fn({ data: a as never }), onSuccess: () => client.invalidateQueries({ queryKey: TEMPLATES_KEY }), onError: (e) => toast.error(e.message) });
  const [draft, setDraft] = useState<{ kind: SkuAttribute; value: string; code: string }>({ kind: "size", value: "", code: "" });
  const submit = (a: unknown) => {
    const parsed = abbreviationSchema.safeParse(a);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Check the abbreviation"); return; }
    save.mutate(parsed.data);
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">Short codes used when a SKU is suggested for a new variant. Changing or disabling one never alters a SKU that is already saved.</p>
      <div className="flex flex-wrap items-end gap-2">
        <Select value={draft.kind} onValueChange={(kind) => setDraft({ ...draft, kind: kind as SkuAttribute })}>
          <SelectTrigger aria-label="Abbreviation type" className="w-32"><SelectValue /></SelectTrigger>
          <SelectContent>{ATTRS.map((a) => <SelectItem key={a.id} value={a.id}>{a.label}</SelectItem>)}</SelectContent>
        </Select>
        <Input aria-label="Value" className="min-w-40 flex-1" value={draft.value} placeholder="e.g. Indigo" maxLength={80} onChange={(e) => setDraft({ ...draft, value: e.target.value })} />
        <Input aria-label="Code" className="w-28 font-mono uppercase" value={draft.code} placeholder="IND" maxLength={20} onChange={(e) => setDraft({ ...draft, code: e.target.value })} />
        <Button type="button" variant="outline" disabled={save.isPending || !draft.value.trim() || !draft.code.trim()} onClick={() => { submit(draft); setDraft({ ...draft, value: "", code: "" }); }}><Plus /> Add</Button>
      </div>
      {list.length === 0 ? <p className="text-sm text-muted-foreground">No abbreviations yet.</p> : (
        <ul className="divide-y divide-border rounded-md border border-border text-sm" aria-label="Abbreviations">
          {list.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-2 px-3 py-1.5">
              <span className="w-20 text-xs text-muted-foreground">{ATTRS.find((x) => x.id === a.kind)?.label}</span>
              <span className={a.is_active ? "min-w-0 flex-1 truncate" : "min-w-0 flex-1 truncate text-muted-foreground line-through"}>{a.value}</span>
              <Input aria-label={`Code for ${a.value}`} className="h-8 w-24 font-mono text-xs uppercase" defaultValue={a.code} maxLength={20}
                onBlur={(e) => { if (e.target.value.trim().toUpperCase() !== a.code) submit({ ...a, code: e.target.value }); }} />
              <label className="flex items-center gap-1.5 text-xs"><Switch checked={a.is_active} onCheckedChange={(on) => submit({ ...a, is_active: on })} aria-label={`${a.value} active`} />Active</label>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TemplateManager() {
  const query = useVariantTemplates();
  const save = useSaveTemplate();
  const tree = useCategoryTree();
  const [editing, setEditing] = useState<Draft | null>(null);
  const [tab, setTab] = useState<"templates" | "abbreviations">("templates");
  const [archived, setArchived] = useState(false);
  const templates = (query.data?.templates ?? []).filter((t) => archived || !t.is_archived);
  const asDraft = (t: VariantTemplate): Draft => ({ id: t.id, name: t.name, category_slugs: t.category_slugs, rows: t.rows, sku_attributes: t.sku_attributes, inherit_image: t.inherit_image, is_archived: t.is_archived });
  const rename = (t: VariantTemplate) => {
    const name = window.prompt("Template name", t.name)?.trim();
    if (name && name !== t.name) save.mutate({ ...asDraft(t), name });
  };
  if (editing) return <TemplateEditor key={editing.id ?? "new"} initial={editing} onDone={() => setEditing(null)} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Template sections" className="flex gap-2">
          <Button type="button" role="tab" aria-selected={tab === "templates"} size="sm" variant={tab === "templates" ? "default" : "outline"} onClick={() => setTab("templates")}>Templates</Button>
          <Button type="button" role="tab" aria-selected={tab === "abbreviations"} size="sm" variant={tab === "abbreviations" ? "default" : "outline"} onClick={() => setTab("abbreviations")}>Abbreviations</Button>
        </div>
        {tab === "templates" && (
          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs"><Switch checked={archived} onCheckedChange={setArchived} />Show archived</label>
            <Button type="button" size="sm" onClick={() => setEditing(blankTemplate())}><Plus /> Create template</Button>
          </div>
        )}
      </div>
      {query.isPending ? <p className="text-sm text-muted-foreground">Loading…</p> : query.isError ? <p className="text-sm text-destructive">Could not load templates.</p> : tab === "abbreviations" ? (
        <Abbreviations list={query.data.abbreviations} />
      ) : templates.length === 0 ? (
        <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No templates yet. Create one, or use "Save as Template" in a product's Variants tab.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border" aria-label="Variant templates">
          {templates.map((t) => (
            <li key={t.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2">
              <div className="min-w-0">
                <p className="truncate font-medium">{t.name}{t.is_archived && <span className="ml-2 text-xs font-normal text-muted-foreground">Archived</span>}</p>
                <p className="truncate text-xs text-muted-foreground">{t.rows.length} variant{t.rows.length === 1 ? "" : "s"}: {t.rows.map((r) => r.label).join(", ")}{t.category_slugs.length > 0 && ` · ${t.category_slugs.map((s) => tree.label(s)).join(", ")}`}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(asDraft(t))}><Pencil /> Edit</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => rename(t)}>Rename</Button>
                <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`Duplicate ${t.name}`} onClick={() => { const { id: _id, ...copy } = asDraft(t); setEditing({ ...copy, name: `${t.name} (copy)`, is_archived: false }); }}><Copy /></Button>
                <Button type="button" variant="ghost" size="icon" className="size-8" aria-label={`${t.is_archived ? "Restore" : "Archive"} ${t.name}`} onClick={() => save.mutate({ ...asDraft(t), is_archived: !t.is_archived })}>{t.is_archived ? <ArchiveRestore /> : <Archive />}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function TemplateManagerDialog({ onClose }: { onClose: () => void }) {
  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-4xl overflow-auto">
        <DialogHeader>
          <DialogTitle>Variant templates</DialogTitle>
          <DialogDescription>Reusable variant sets and SKU abbreviations. Editing a template never changes existing products.</DialogDescription>
        </DialogHeader>
        <TemplateManager />
      </DialogContent>
    </Dialog>
  );
}
