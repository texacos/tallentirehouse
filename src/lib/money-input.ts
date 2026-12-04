// Typed money amounts are shown with thousands separators, like every other
// money figure in the app, while the state keeps a string that still parses.

/** Keep only what a person may type into a decimal money box. */
export function sanitizeAmountInput(text: string): string {
  return text.replace(/[^0-9.,]/g, "");
}

/** Read a typed amount back as a number, ignoring separators. */
export function parseAmountInput(text: string): number {
  const cleaned = text.replace(/[^\d.]/g, "");
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** Group a number with thousands separators and two decimals. */
export function formatAmountNumber(n: number): string {
  if (!Number.isFinite(n)) return "";
  return n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Reformat whatever was typed, e.g. "13300" -> "13,300.00". */
export function formatAmountInput(text: string): string {
  const trimmed = text.trim();
  if (!trimmed || !/\d/.test(trimmed)) return "";
  return formatAmountNumber(parseAmountInput(trimmed));
}
