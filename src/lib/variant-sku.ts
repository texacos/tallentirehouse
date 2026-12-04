// Variant SKUs follow the product SKU: <product SKU>-<size code>.
// The size code is the initials of the size name (text before any brackets),
// e.g. "Small (18x11x2cm)" -> S. Colour is added when a variant's colour
// differs from the product's; a number is added only to break a tie.

function initials(value: string): string {
  return value
    .replace(/\(.*?\)/g, " ")
    .replace(/[_/]+/g, "-")
    .split(/[\s-]+/)
    .map((w) => w.replace(/[^A-Za-z0-9]/g, ""))
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) ? w : w[0]!.toUpperCase()))
    .join("");
}

export function variantSkus(
  productSku: string,
  productColour: string,
  variants: Array<{ size?: string | null; colour?: string | null }>,
): string[] {
  const base = productSku.trim();
  const used = new Set<string>();
  return variants.map((v, i) => {
    const parts: string[] = [];
    const size = initials(v.size ?? "");
    if (size) parts.push(size);
    const colour = initials(v.colour ?? "");
    if (colour && colour !== initials(productColour)) parts.push(colour);
    let code = parts.join("") || String(i + 1);
    let sku = `${base}-${code}`;
    let n = 2;
    while (used.has(sku.toUpperCase())) sku = `${base}-${code}${n++}`;
    used.add(sku.toUpperCase());
    return sku;
  });
}

// Renaming a variant SKU briefly stores the old code behind this prefix so two
// codes can never clash for a moment. It is a throwaway value: it must never be
// kept as an "old code" in the inventory tab or scanned at the till.
export const TEMP_SKU_PREFIX = "__RENAME__";

export function isTempSku(value: string): boolean {
  return value.startsWith(TEMP_SKU_PREFIX);
}
