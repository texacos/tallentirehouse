/** Descriptive display names for photographs attached by SKU (owner rules, 2 Jan 2027). */
export type NameVariant = { colour?: string | null; size?: string | null };

const words = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);

/** `60 x 40cm / 24" x 16"` becomes `60 × 40 cm`; other sizes stay as written. */
export function tidySize(size: string): string {
  const metric = (size.split(" / ")[0] ?? "").trim();
  const match = /^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(cm|mm|m)?$/i.exec(metric);
  if (!match) return metric;
  return `${match[1]} × ${match[2]}${match[3] ? ` ${match[3].toLowerCase()}` : ""}`;
}

/** The saved product name, plus variant colour then size when the name does not already contain them. */
export function associationBaseName(productName: string, variant?: NameVariant): string {
  const name = productName.trim();
  const have = new Set(words(name));
  const parts = [name];
  const add = (value: string) => {
    const tokens = words(value);
    if (!tokens.length || tokens.every((t) => have.has(t))) return;
    parts.push(value);
    tokens.forEach((t) => have.add(t));
  };
  const colour = (variant?.colour ?? "").trim();
  // `Various` is never appended as an extra colour; it stays wherever the saved name has it.
  if (colour && colour.toLowerCase() !== "various") add(colour);
  const size = tidySize(variant?.size ?? "");
  if (size) add(size);
  return parts.join(" – ");
}

export const associationName = (base: string, sequence: number) => `${base} – ${String(sequence).padStart(2, "0")}`;
