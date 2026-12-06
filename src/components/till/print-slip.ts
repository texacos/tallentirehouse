/**
 * Prints a till slip through an isolated frame so the page around it is never
 * captured. The slip is laid out for an 80 mm receipt roll.
 */
export function printSlip(elementId: string) {
  const el = document.getElementById(elementId);
  if (!el) return;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  const width = Number(el.getAttribute("data-width-mm")) || 80;
  doc.open();
  doc.write(`<!doctype html><html><head><title>Slip</title><style>
    @page { size: ${width}mm auto; margin: 4mm; }
    body { font: 11px/1.35 ui-monospace, Menlo, monospace; margin: 0; width: ${width - 8}mm; color: #000; }
    .text-center { text-align: center; } .flex { display: flex; justify-content: space-between; gap: 6px; }
    .border-y { border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 4px 0; margin: 4px 0; }
    .text-sm { font-size: 12px; } .font-semibold { font-weight: 700; } p { margin: 0; }
    .shrink-0 { white-space: nowrap; } .space-y-3 > * + * { margin-top: 6px; } .sr-only { display: none; }
  </style></head><body>${el.outerHTML}</body></html>`);
  doc.close();
  frame.contentWindow!.focus();
  frame.contentWindow!.print();
  setTimeout(() => frame.remove(), 1000);
}
