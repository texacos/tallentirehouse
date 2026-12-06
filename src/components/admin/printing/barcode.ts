// Code 128 drawn in the browser for labels; the barcode value itself is the stored SKU code.
export type BarcodeSvg = (code: string, heightMm: number) => string;

export async function loadBarcodeRenderer(): Promise<BarcodeSvg> {
  const { default: JsBarcode } = await import("jsbarcode");
  return (code, heightMm) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    try {
      JsBarcode(svg, code, { format: "CODE128", height: 40, width: 2, margin: 0, displayValue: false });
    } catch {
      return "";
    }
    const w = svg.getAttribute("width") ?? "100";
    if (!svg.getAttribute("viewBox")) svg.setAttribute("viewBox", `0 0 ${parseFloat(w)} 40`);
    svg.removeAttribute("width");
    svg.removeAttribute("height");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("style", `display:inline-block;width:100%;height:${heightMm}mm`);
    return svg.outerHTML;
  };
}

/** Print labels at their exact size, one label per page, through the installed label printer driver. */
export function printLabels(widthMm: number, heightMm: number, labels: string[]) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html><head><title>Labels</title><style>
    @page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }
    html, body { margin: 0; padding: 0; }
    .page { width: ${widthMm}mm; height: ${heightMm}mm; overflow: hidden; page-break-after: always; break-after: page; }
    .page:last-child { page-break-after: auto; break-after: auto; }
  </style></head><body>${labels.map((l) => `<div class="page">${l}</div>`).join("")}</body></html>`);
  doc.close();
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 1500);
}
