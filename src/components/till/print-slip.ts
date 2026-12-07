/**
 * Prints a till slip through an isolated frame so the page around it is never
 * captured. Use the rendered slip height, not the driver's default page length.
 */
export async function printSlip(elementId: string) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  const width = Number(el.getAttribute("data-width-mm")) || 80;
  frame.style.cssText = `position:fixed;left:0;top:0;width:${width}mm;height:1px;border:0;visibility:hidden;pointer-events:none`;
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) { frame.remove(); return; }
  doc.open();
  doc.write(`<!doctype html><html><head><title></title><style>
    @page { margin: 0; }
    html { margin: 0; padding: 0; }
    body { box-sizing: border-box; font: 11px/1.35 ui-monospace, Menlo, monospace; margin: 0; padding: 4mm 4mm 0; width: ${width}mm; color: #000; }
    .text-center { text-align: center; } .flex { display: flex; justify-content: space-between; gap: 6px; }
    .border-y { border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 4px 0; margin: 4px 0; }
    .text-sm { font-size: 12px; } .font-semibold { font-weight: 700; } p { margin: 0; }
    .shrink-0 { white-space: nowrap; } .space-y-3 > * + * { margin-top: 6px; } .sr-only { display: none; }
    /* A tiny printed mark prevents thermal drivers trimming the blank cut gap. */
    .receipt-cut-gap { height: 15mm; position: relative; break-inside: avoid; }
    .receipt-cut-mark { position: absolute; left: 50%; bottom: 0; width: 0.3mm; height: 0.3mm; transform: translateX(-50%); }
  </style></head><body>${el.outerHTML}<div class="receipt-cut-gap" aria-hidden="true"><svg class="receipt-cut-mark" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="black" /></svg></div></body></html>`);
  doc.close();
  // Logos must finish loading before their height is included in the paper size.
  await Promise.all(Array.from(doc.images, (image) => image.decode().catch(() => {})));
  await doc.fonts.ready;
  await new Promise<void>((resolve) => win.requestAnimationFrame(() => resolve()));
  const heightMm = Math.ceil(doc.body.getBoundingClientRect().height * 25.4 / 96 * 10) / 10;
  const pageStyle = doc.createElement("style");
  pageStyle.textContent = `@page { size: ${width}mm ${heightMm}mm; margin: 0; }`;
  doc.head.appendChild(pageStyle);
  // Keep the frame alive until the print dialog is finished, including Safari.
  win.addEventListener("afterprint", () => frame.remove(), { once: true });
  setTimeout(() => frame.remove(), 300_000);
  win.focus();
  win.print();
}
