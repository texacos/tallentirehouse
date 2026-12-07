import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowDown, ArrowUp, Printer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DEFAULT_LABEL, LABEL_FIELDS, labelHtml, type Align, type FontFamily, type LabelItem, type TextSize } from "@/lib/print-templates";
import { labelRatesFn } from "@/lib/printing.functions";
import { LABELS_KEY, useLabelTemplates, type LabelTemplate } from "./useTemplates";
import { LabelPreview } from "./LabelPreview";
import { Choice } from "./Choice";
import { loadBarcodeRenderer, printLabels } from "./barcode";

export const SAMPLE_LABEL: LabelItem = {
  variantId: "sample", name: "Small Stem Travel Purse", variant: "Small / Vetiver", sku: "TP-SSV-S", barcode: "TP-SSV-S",
  usd: 44, unit: "piece", category: "Bags & Travel", design: "Stem",
};
const PRESETS = [{ w: 50, h: 20 }, { w: 50, h: 30 }, { w: 60, h: 40 }];

export function useLabelRates() {
  const fn = useServerFn(labelRatesFn);
  return useQuery({ queryKey: ["print", "label-rates"], queryFn: () => fn(), staleTime: 5 * 60_000 });
}

export function LabelDesigner() {
  const list = useLabelTemplates();
  const rates = useLabelRates();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<string | null>(null);
  const [t, setT] = useState<LabelTemplate | null>(null);
  const [busy, setBusy] = useState(false);
  const templates = list.data ?? [];
  useEffect(() => {
    if (!templates.length) return;
    const pick = templates.find((x) => x.id === selected) ?? templates.find((x) => x.is_default) ?? templates[0]!;
    setSelected(pick.id); setT(structuredClone(pick));
  }, [list.data, selected]); // eslint-disable-line react-hooks/exhaustive-deps

  if (list.isLoading || !t) return <p className="text-sm">Loading…</p>;
  const setField = (id: string, patch: Partial<LabelTemplate["settings"]["fields"][number]>) =>
    setT({ ...t, settings: { ...t.settings, fields: t.settings.fields.map((f) => (f.id === id ? { ...f, ...patch } : f)) } });
  const move = (i: number, d: -1 | 1) => {
    const f = [...t.settings.fields]; const j = i + d; if (j < 0 || j >= f.length) return;
    [f[i], f[j]] = [f[j]!, f[i]!]; setT({ ...t, settings: { ...t.settings, fields: f } });
  };
  const r = rates.data ?? { lkr: null, lkrDate: null, increment: 50, mode: "nearest" as const };

  async function save() {
    if (!t) return;
    setBusy(true);
    const { error } = await supabase.from("label_templates").update({
      name: t.name.trim() || "Label", width_mm: t.width_mm, height_mm: t.height_mm, offset_x_mm: t.offset_x_mm, offset_y_mm: t.offset_y_mm, settings: t.settings as never,
    }).eq("id", t.id);
    setBusy(false);
    if (error) return void toast.error("Could not save the label design.");
    toast.success("Label design saved.");
    void qc.invalidateQueries({ queryKey: LABELS_KEY });
  }
  async function create() {
    const { data, error } = await supabase.from("label_templates").insert({ name: "New label", width_mm: 50, height_mm: 20, settings: DEFAULT_LABEL as never }).select("id").single();
    if (error || !data) return void toast.error("Could not add a label design.");
    setSelected(data.id);
    await qc.invalidateQueries({ queryKey: LABELS_KEY });
  }
  async function makeDefault() {
    if (!t) return;
    await supabase.from("label_templates").update({ is_default: false }).neq("id", t.id);
    const { error } = await supabase.from("label_templates").update({ is_default: true }).eq("id", t.id);
    if (error) return void toast.error("Could not change the default label.");
    toast.success(`${t.name} is now the default label.`);
    void qc.invalidateQueries({ queryKey: LABELS_KEY });
  }
  async function remove() {
    if (!t || templates.length < 2) return;
    if (!window.confirm(`Delete the label design "${t.name}"?`)) return;
    const { error } = await supabase.from("label_templates").delete().eq("id", t.id);
    if (error) return void toast.error("Could not delete this label design.");
    setSelected(null);
    void qc.invalidateQueries({ queryKey: LABELS_KEY });
  }
  async function testPrint() {
    if (!t) return;
    const bc = await loadBarcodeRenderer();
    await printLabels(t.width_mm, t.height_mm, [labelHtml(t, SAMPLE_LABEL, r, bc)]);
  }
  const num = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Number(v) || 0));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-2">
        {templates.map((x) => (
          <Button key={x.id} variant={x.id === t.id ? "default" : "outline"} size="sm" onClick={() => setSelected(x.id)}>
            {x.name}{x.is_default ? " · default" : ""}
          </Button>
        ))}
        <Button variant="ghost" size="sm" onClick={() => void create()}>+ New label design</Button>
      </div>

      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1"><Label htmlFor="l-name">Design name</Label><Input id="l-name" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></div>
            <Choice label="Font" value={t.settings.font} onChange={(v) => setT({ ...t, settings: { ...t.settings, font: v as FontFamily } })}
              options={[{ value: "sans", label: "Clean" }, { value: "serif", label: "Classic" }, { value: "mono", label: "Typewriter" }]} />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Label size</p>
            <div className="flex flex-wrap items-center gap-2">
              {PRESETS.map((p) => (
                <Button key={`${p.w}x${p.h}`} size="sm" variant={t.width_mm === p.w && t.height_mm === p.h ? "default" : "outline"} onClick={() => setT({ ...t, width_mm: p.w, height_mm: p.h })}>{p.w} × {p.h} mm</Button>
              ))}
              <label className="flex items-center gap-1 text-sm">W <Input aria-label="Label width in mm" type="number" className="h-8 w-20" value={t.width_mm} onChange={(e) => setT({ ...t, width_mm: num(e.target.value, 15, 120) })} /> mm</label>
              <label className="flex items-center gap-1 text-sm">H <Input aria-label="Label height in mm" type="number" className="h-8 w-20" value={t.height_mm} onChange={(e) => setT({ ...t, height_mm: num(e.target.value, 10, 120) })} /> mm</label>
            </div>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">What is printed on the label (top to bottom)</p>
            <ul className="divide-y rounded-md border">
              {t.settings.fields.map((f, i) => (
                <li key={f.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <Checkbox id={`lf-${f.id}`} checked={f.show} onCheckedChange={(v) => setField(f.id, { show: v === true })} />
                  <label htmlFor={`lf-${f.id}`} className="min-w-0 flex-1 text-sm">{LABEL_FIELDS.find((x) => x.id === f.id)?.label}</label>
                  {f.show && f.id !== "rateDate" && (
                    <>
                      <Choice label="Size" value={f.size} onChange={(v) => setField(f.id, { size: v as TextSize })} options={[{ value: "S", label: "S" }, { value: "M", label: "M" }, { value: "L", label: "L" }]} />
                      {f.id !== "barcode" && <Button size="sm" variant={f.bold ? "default" : "outline"} className="w-9 font-bold" aria-label="Bold" aria-pressed={f.bold} onClick={() => setField(f.id, { bold: !f.bold })}>B</Button>}
                      <Choice label="Align" value={f.align} onChange={(v) => setField(f.id, { align: v as Align })} options={[{ value: "left", label: "◧" }, { value: "center", label: "▣" }, { value: "right", label: "◨" }]} />
                    </>
                  )}
                  <Button variant="ghost" size="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                  <Button variant="ghost" size="icon" aria-label="Move down" disabled={i === t.settings.fields.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">The rate date is printed on the LKR price line, so labels stay valid when the exchange rate is updated.</p>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Printer alignment</p>
            <div className="flex flex-wrap gap-6 text-sm">
              <label className="flex items-center gap-2">Move right <input type="range" min={-3} max={3} step={0.5} value={t.offset_x_mm} onChange={(e) => setT({ ...t, offset_x_mm: Number(e.target.value) })} aria-label="Move right" /> {t.offset_x_mm} mm</label>
              <label className="flex items-center gap-2">Move down <input type="range" min={-3} max={3} step={0.5} value={t.offset_y_mm} onChange={(e) => setT({ ...t, offset_y_mm: Number(e.target.value) })} aria-label="Move down" /> {t.offset_y_mm} mm</label>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save label design"}</Button>
            <Button variant="outline" onClick={() => void testPrint()}><Printer /> Print test label</Button>
            {!t.is_default && <Button variant="outline" onClick={() => void makeDefault()}>Make default</Button>}
            <Button variant="ghost" onClick={() => setT({ ...t, settings: structuredClone(DEFAULT_LABEL), offset_x_mm: 0, offset_y_mm: 0 })}>Reset to default</Button>
            {templates.length > 1 && <Button variant="ghost" className="text-destructive" onClick={() => void remove()}>Delete design</Button>}
          </div>
        </div>
        <aside className="space-y-3 lg:sticky lg:top-24 self-start">
          <p className="eyebrow text-foreground/60">Preview · {t.width_mm} × {t.height_mm} mm (shown 3× larger)</p>
          <LabelPreview template={t} item={SAMPLE_LABEL} rates={r} />
          {!r.lkr && <p className="text-xs text-destructive">No USD/LKR rate is saved, so the LKR price is left off.</p>}
        </aside>
      </div>
    </div>
  );
}
