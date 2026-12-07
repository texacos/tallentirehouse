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

/**
 * Print labels at their exact size, one label per page, through the installed label printer driver.
 * No @page size: a wider-than-tall size makes Firefox force landscape (90°) on the Zebra, overriding its 0° default.
 * The paper size comes from the printer driver's saved defaults instead.
 */
export async function printLabels(widthMm: number, heightMm: number, labels: string[]) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = `position:fixed;left:0;top:0;width:${widthMm}mm;height:${heightMm}mm;border:0;visibility:hidden;pointer-events:none`;
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) { frame.remove(); return; }
  doc.open();
  doc.write(`<!doctype html><html><head><title></title><style>
    @page { margin: 0; }
    html, body { margin: 0; padding: 0; }
    .page { width: ${widthMm}mm; height: ${heightMm}mm; overflow: hidden; page-break-after: always; break-after: page; }
    .page:last-child { page-break-after: auto; break-after: auto; }
  </style></head><body>${labels.map((l) => `<div class="page">${l}</div>`).join("")}</body></html>`);
  doc.close();
  await Promise.all(Array.from(doc.images, (image) => image.decode().catch(() => {})));
  await doc.fonts.ready;
  await new Promise<void>((resolve) => win.requestAnimationFrame(() => resolve()));
  // Keep the rendered labels available while the printer dialog captures them.
  win.addEventListener("afterprint", () => frame.remove(), { once: true });
  setTimeout(() => frame.remove(), 300_000);
  win.focus();
  win.print();
}
