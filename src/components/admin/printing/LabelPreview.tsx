import { useEffect, useState } from "react";
import { labelHtml, type LabelItem, type LabelRates } from "@/lib/print-templates";
import { loadBarcodeRenderer, type BarcodeSvg } from "./barcode";
import type { LabelTemplate } from "./useTemplates";

export function useBarcodeRenderer(): BarcodeSvg | null {
  const [fn, setFn] = useState<BarcodeSvg | null>(null);
  useEffect(() => { void loadBarcodeRenderer().then((f) => setFn(() => f)).catch(() => setFn(() => () => "")); }, []);
  return fn;
}

/** Real-size label preview (scaled up for the screen) with a warning when text is cut off. */
export function LabelPreview({ template, item, rates, scale = 3 }: { template: LabelTemplate; item: LabelItem; rates: LabelRates; scale?: number }) {
  const bc = useBarcodeRenderer();
  const [overflow, setOverflow] = useState(false);
  const html = bc ? labelHtml(template, item, rates, bc) : "";
  const id = `lp-${template.id}`;
  useEffect(() => {
    const el = document.getElementById(id)?.querySelector<HTMLElement>(".lbl");
    if (!el) return;
    const cut = el.scrollHeight > el.clientHeight + 1 || [...el.children].some((c) => (c as HTMLElement).scrollWidth > (c as HTMLElement).clientWidth + 1);
    setOverflow(cut);
  }, [html, id]);
  return (
    <div>
      <div style={{ width: `${template.width_mm * scale}mm`, height: `${template.height_mm * scale}mm` }} className="overflow-hidden rounded border bg-white shadow-sm">
        <div id={id} style={{ transform: `scale(${scale})`, transformOrigin: "top left" }} dangerouslySetInnerHTML={{ __html: html }} />
      </div>
      {overflow && <p role="alert" className="mt-2 text-xs text-destructive">Some text does not fit this label. Use smaller text, fewer fields or a bigger label.</p>}
    </div>
  );
}
