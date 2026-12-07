import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Printer } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { DEFAULT_RECEIPT, RECEIPT_BLOCKS, type Align, type FontFamily, type ReceiptSettings, type TextSize } from "@/lib/print-templates";
import type { SaleReceipt } from "@/lib/till-sale";
import { ReceiptView } from "@/components/till/ReceiptView";
import { printSlip } from "@/components/till/print-slip";
import { RECEIPT_KEY, useReceiptTemplate } from "./useTemplates";
import { Choice } from "./Choice";

const SAMPLE = {
  receiptNo: "S-000123", createdAt: new Date().toISOString(), staffName: "Duminda", method: "cash", currency: "LKR",
  payments: [{ method: "cash", amount: 20000, currency: "LKR" }],
  lines: [
    { name: "Small Stem Travel Purse", detail: "Vetiver", sku: "TP-SSV-S", quantity: 1, unit: "piece", grossTotal: 13300, discountTotal: 0, lineTotal: 13300, discount: null },
    { name: "Cotton Canvas", detail: "Indigo", sku: "CC-IND", quantity: 1.5, unit: "metre", grossTotal: 6000, discountTotal: 600, lineTotal: 5400, discount: { type: "percent", value: 10 } },
  ],
  grossTotal: 19300, subtotal: 18700, itemDiscountTotal: 600, discountTotal: 600, basketDiscountTotal: 0, billDiscount: null,
  total: 18700, cardFee: 0, vatApplied: false, vatAmount: 0, change: 1300, customer: "Anna Perera",
} as unknown as SaleReceipt;

/** Shrink and flatten an uploaded logo so it prints cleanly on an 80 mm thermal roll. */
async function logoDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = bad; i.src = url; });
    const scale = Math.min(1, 576 / img.width);
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/png");
  } finally { URL.revokeObjectURL(url); }
}

const SIZES: { value: TextSize; label: string }[] = [{ value: "S", label: "Small" }, { value: "M", label: "Normal" }, { value: "L", label: "Large" }];

export function ReceiptDesigner() {
  const q = useReceiptTemplate();
  const qc = useQueryClient();
  const [s, setS] = useState<ReceiptSettings>(DEFAULT_RECEIPT);
  const [logo, setLogo] = useState("");
  const [width, setWidth] = useState(80);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.data) { setS(q.data.settings); setLogo(q.data.logo_path); setWidth(q.data.paper_width_mm); } }, [q.data]);
  const set = <K extends keyof ReceiptSettings>(k: K, v: ReceiptSettings[K]) => setS((p) => ({ ...p, [k]: v }));
  const move = (i: number, d: -1 | 1) => setS((p) => {
    const b = [...p.blocks]; const j = i + d; if (j < 0 || j >= b.length) return p;
    [b[i], b[j]] = [b[j]!, b[i]!]; return { ...p, blocks: b };
  });

  async function save() {
    if (!q.data?.id) return;
    setBusy(true);
    const { error } = await supabase.from("receipt_templates").update({ settings: s as never, logo_path: logo, paper_width_mm: width }).eq("id", q.data.id);
    setBusy(false);
    if (error) return void toast.error("Could not save the receipt design.");
    toast.success("Receipt design saved. The till uses it from the next receipt.");
    void qc.invalidateQueries({ queryKey: RECEIPT_KEY });
  }

  if (q.isLoading) return <p className="text-sm">Loading…</p>;
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className="font-display text-2xl">Logo</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="max-w-xs" aria-label="Upload logo"
              onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setLogo(await logoDataUrl(f)); } catch { toast.error("This image could not be read."); } } }} />
            {logo && <Button variant="outline" size="sm" onClick={() => setLogo("")}>Remove logo</Button>}
          </div>
          <p className="text-xs text-muted-foreground">Best: a black logo on a white or transparent background, as a PNG about 600&ndash;800 px wide (for example 800 &times; 300) and roughly 2&ndash;3 times wider than tall. Bigger files are shrunk to 576 px wide, transparent areas print white, and small or blurry images print poorly.</p>
          {logo && (
            <div className="flex flex-wrap items-center gap-6">
              <label className="flex items-center gap-2 text-sm">Width
                <input type="range" min={20} max={100} step={5} value={s.logoWidthPct} onChange={(e) => set("logoWidthPct", Number(e.target.value))} aria-label="Logo width" />
                <span className="w-10 tabular-nums">{s.logoWidthPct}%</span>
              </label>
              <Choice label="Position" value={s.logoAlign} onChange={(v) => set("logoAlign", v as Align)} options={[{ value: "left", label: "Left" }, { value: "center", label: "Centre" }, { value: "right", label: "Right" }]} />
            </div>
          )}
          <p className="text-xs text-muted-foreground">Thermal printers print in black only, so the preview shows the logo in black and white.</p>
        </section>

        <section className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="r-header">Header text</Label>
            <Textarea id="r-header" rows={5} value={s.headerText} onChange={(e) => set("headerText", e.target.value)} placeholder={"Shop name\nAddress\nPhone · website\nVAT no."} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="r-footer">Footer text</Label>
            <Textarea id="r-footer" rows={5} value={s.footerText} onChange={(e) => set("footerText", e.target.value)} placeholder={"Return policy\nInstagram\nThank you"} />
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-2xl">What is shown, and in which order</h2>
          <ul className="divide-y rounded-md border">
            {s.blocks.map((b, i) => (
              <li key={b.id} className="flex items-center gap-3 px-3 py-2">
                <Checkbox id={`blk-${b.id}`} checked={b.show} onCheckedChange={(v) => setS((p) => ({ ...p, blocks: p.blocks.map((x) => x.id === b.id ? { ...x, show: v === true } : x) }))} />
                <label htmlFor={`blk-${b.id}`} className="min-w-0 flex-1 text-sm">{RECEIPT_BLOCKS.find((x) => x.id === b.id)?.label}</label>
                <Button variant="ghost" size="icon" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
                <Button variant="ghost" size="icon" aria-label="Move down" disabled={i === s.blocks.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
              </li>
            ))}
          </ul>
          <label className="flex items-center gap-2 text-sm"><Checkbox checked={s.showItemSku} onCheckedChange={(v) => set("showItemSku", v === true)} /> Show the SKU under each item</label>
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-2xl">Look</h2>
          <Choice label="Font" value={s.font} onChange={(v) => set("font", v as FontFamily)} options={[{ value: "mono", label: "Typewriter" }, { value: "sans", label: "Clean" }, { value: "serif", label: "Classic" }]} />
          {([["header", "Header"], ["items", "Items"], ["total", "Total"]] as const).map(([k, label]) => (
            <div key={k} className="flex flex-wrap items-center gap-4">
              <Choice label={`${label} size`} value={s[`${k}Size`]} onChange={(v) => set(`${k}Size`, v as TextSize)} options={SIZES} />
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={s[`${k}Bold`]} onCheckedChange={(v) => set(`${k}Bold`, v === true)} /> Bold</label>
            </div>
          ))}
          <Choice label="Paper width" value={String(width)} onChange={(v) => setWidth(Number(v))} options={[{ value: "80", label: "80 mm (TM-T82)" }, { value: "58", label: "58 mm" }]} />
        </section>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save()} disabled={busy}>{busy ? "Saving…" : "Save receipt design"}</Button>
          <Button variant="outline" onClick={() => printSlip("receipt-preview")}><Printer /> Print test receipt</Button>
          <Button variant="ghost" onClick={() => { setS(DEFAULT_RECEIPT); setWidth(80); }}>Reset to default</Button>
        </div>
      </div>
      <aside className="lg:sticky lg:top-24 self-start">
        <p className="eyebrow mb-3 text-foreground/60">Preview (sample sale)</p>
        <div className="rounded-md border bg-white p-4 shadow-sm">
          <ReceiptView id="receipt-preview" receipt={SAMPLE} settings={s} logo={logo} widthMm={width} />
        </div>
      </aside>
    </div>
  );
}
