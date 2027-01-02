// Renaming a variant SKU briefly stores the old code behind this prefix so two
// codes can never clash for a moment. It is a throwaway value: it must never be
// kept as an "old code" in the inventory tab or scanned at the till.
export const TEMP_SKU_PREFIX = "__RENAME__";

export function isTempSku(value: string): boolean {
  return value.startsWith(TEMP_SKU_PREFIX);
}
