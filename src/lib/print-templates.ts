// Client-safe receipt and price-label design rules shared by Admin → Printing and the till.
import { roundToIncrement, type RoundingMode } from "./rounding";

export type TextSize = "S" | "M" | "L";
export type Align = "left" | "center" | "right";
export type FontFamily = "mono" | "sans" | "serif";
export const FONT_STACK: Record<FontFamily, string> = {
  mono: "ui-monospace, Menlo, Consolas, monospace",
  sans: "Helvetica, Arial, sans-serif",
  serif: "Georgia, 'Times New Roman', serif",
};

// ---------- Receipts ----------
export const RECEIPT_BLOCKS = [
  { id: "logo", label: "Logo" },
  { id: "header", label: "Header text (shop name, address…)" },
  { id: "title", label: "Receipt number" },
  { id: "date", label: "Date and time" },
  { id: "staff", label: "Served by" },
  { id: "customer", label: "Customer name" },
  { id: "items", label: "Items" },
  { id: "discounts", label: "Discounts" },
  { id: "total", label: "Total" },
  { id: "vat", label: "VAT (only when the VAT rules allow)" },
  { id: "payments", label: "Payments" },
  { id: "change", label: "Change" },
  { id: "footer", label: "Footer text (returns, thank you…)" },
] as const;
export type ReceiptBlockId = (typeof RECEIPT_BLOCKS)[number]["id"];
export type ReceiptSettings = {
  blocks: { id: ReceiptBlockId; show: boolean }[];
  font: FontFamily;
  headerSize: TextSize;
  headerBold: boolean;
  itemsSize: TextSize;
  itemsBold: boolean;
  totalSize: TextSize;
  totalBold: boolean;
  showItemSku: boolean;
  headerText: string;
  footerText: string;
  logoWidthPct: number;
  logoAlign: Align;
};
export const DEFAULT_RECEIPT: ReceiptSettings = {
  blocks: RECEIPT_BLOCKS.map((b) => ({ id: b.id, show: true })),
  font: "mono",
  headerSize: "M",
  headerBold: true,
  itemsSize: "M",
  itemsBold: false,
  totalSize: "L",
  totalBold: true,
  showItemSku: true,
  headerText: "Tallentire House\nShop, Galle Fort",
  footerText: "Returns within 14 days with this receipt.\nThank you",
  logoWidthPct: 60,
  logoAlign: "center",
};
export const RECEIPT_PX: Record<TextSize, number> = { S: 10, M: 11, L: 14 };

const isSize = (v: unknown): v is TextSize => v === "S" || v === "M" || v === "L";
const isAlign = (v: unknown): v is Align => v === "left" || v === "center" || v === "right";
const isFont = (v: unknown): v is FontFamily => v === "mono" || v === "sans" || v === "serif";

/** Fill a saved receipt design with defaults; unknown blocks dropped, missing ones appended. */
export function normalizeReceipt(raw: unknown): ReceiptSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_RECEIPT;
  const known = new Set<string>(RECEIPT_BLOCKS.map((b) => b.id));
  const saved = Array.isArray(r["blocks"]) ? (r["blocks"] as Array<Record<string, unknown>>) : [];
  const blocks: ReceiptSettings["blocks"] = [];
  for (const b of saved) {
    const id = String(b["id"]);
    if (known.has(id) && !blocks.some((x) => x.id === id)) blocks.push({ id: id as ReceiptBlockId, show: b["show"] !== false });
  }
  for (const b of RECEIPT_BLOCKS) if (!blocks.some((x) => x.id === b.id)) blocks.push({ id: b.id, show: true });
  const bool = (k: keyof ReceiptSettings, def: boolean) => (typeof r[k] === "boolean" ? (r[k] as boolean) : def);
  const pct = Number(r["logoWidthPct"]);
  return {
    blocks,
    font: isFont(r["font"]) ? r["font"] : d.font,
    headerSize: isSize(r["headerSize"]) ? r["headerSize"] : d.headerSize,
    headerBold: bool("headerBold", d.headerBold),
    itemsSize: isSize(r["itemsSize"]) ? r["itemsSize"] : d.itemsSize,
    itemsBold: bool("itemsBold", d.itemsBold),
    totalSize: isSize(r["totalSize"]) ? r["totalSize"] : d.totalSize,
    totalBold: bool("totalBold", d.totalBold),
    showItemSku: bool("showItemSku", d.showItemSku),
    headerText: typeof r["headerText"] === "string" ? r["headerText"] : d.headerText,
    footerText: typeof r["footerText"] === "string" ? r["footerText"] : d.footerText,
    logoWidthPct: Number.isFinite(pct) ? Math.min(100, Math.max(20, pct)) : d.logoWidthPct,
    logoAlign: isAlign(r["logoAlign"]) ? r["logoAlign"] : d.logoAlign,
  };
}

// ---------- Labels ----------
export const LABEL_FIELDS = [
  { id: "name", label: "Product name" },
  { id: "variant", label: "Size / colour" },
  { id: "design", label: "Collection / design" },
  { id: "category", label: "Category" },
  { id: "sku", label: "SKU" },
  { id: "barcode", label: "Barcode (scannable at the till)" },
  { id: "usd", label: "USD price" },
  { id: "lkr", label: "LKR price" },
  { id: "rateDate", label: "Date of the LKR rate" },
] as const;
export type LabelFieldId = (typeof LABEL_FIELDS)[number]["id"];
export type LabelField = { id: LabelFieldId; show: boolean; size: TextSize; bold: boolean; align: Align };
export type LabelSettings = { fields: LabelField[]; font: FontFamily };
export const DEFAULT_LABEL_SHOWN: LabelFieldId[] = ["name", "variant", "barcode", "usd", "lkr", "rateDate"];
export const DEFAULT_LABEL: LabelSettings = {
  font: "sans",
  fields: LABEL_FIELDS.map((f) => ({
    id: f.id,
    show: DEFAULT_LABEL_SHOWN.includes(f.id),
    size: f.id === "name" || f.id === "lkr" ? "M" : "S",
    bold: f.id === "name" || f.id === "lkr",
    align: "center",
  })),
};
/** Text height in mm per size; barcode bar height in mm per size. */
export const LABEL_MM: Record<TextSize, number> = { S: 2.2, M: 2.8, L: 3.6 };
export const BARCODE_MM: Record<TextSize, number> = { S: 5, M: 7, L: 9 };

export function normalizeLabel(raw: unknown): LabelSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const saved = Array.isArray(r["fields"]) ? (r["fields"] as Array<Record<string, unknown>>) : [];
  const fields: LabelField[] = [];
  for (const f of saved) {
    const def = DEFAULT_LABEL.fields.find((x) => x.id === f["id"]);
    if (!def || fields.some((x) => x.id === def.id)) continue;
    fields.push({
      id: def.id,
      show: typeof f["show"] === "boolean" ? f["show"] : def.show,
      size: isSize(f["size"]) ? f["size"] : def.size,
      bold: typeof f["bold"] === "boolean" ? f["bold"] : def.bold,
      align: isAlign(f["align"]) ? f["align"] : def.align,
    });
  }
  for (const def of DEFAULT_LABEL.fields) if (!fields.some((x) => x.id === def.id)) fields.push({ ...def });
  return { fields, font: isFont(r["font"]) ? r["font"] : DEFAULT_LABEL.font };
}

/** Short numeric date for labels, e.g. 2026-12-06 -> 6/12/26. */
export function shortDate(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!m) return "";
  return `${Number(m[3])}/${Number(m[2])}/${m[1]!.slice(2)}`;
}

export type LabelRates = { lkr: number | null; lkrDate: string | null; increment: number; mode: RoundingMode };
/** LKR label price from USD with the saved rate and LKR rounding; null without a rate. */
export function labelLkr(usd: number, rates: LabelRates): number | null {
  if (!rates.lkr || rates.lkr <= 0 || !Number.isFinite(usd) || usd < 0) return null;
  return roundToIncrement(usd * rates.lkr, rates.increment > 0 ? rates.increment : 50, rates.mode);
}

/** Default number of labels: one per unit of Shop stock, at least one; fabric by the metre gets one. */
export function defaultLabelQuantity(shopQty: number, unit: string): number {
  if (unit === "metre") return 1;
  const n = Math.floor(Number(shopQty) || 0);
  return Math.min(500, Math.max(1, n));
}

export const money0 = (n: number) => n.toLocaleString("en-GB", { maximumFractionDigits: 0 });
export const money2 = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export type LabelItem = {
  variantId: string;
  name: string;
  variant: string;
  sku: string;
  barcode: string;
  usd: number;
  unit: string;
  category: string;
  design: string;
};

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] ?? c);

/** One label's inner HTML (mm-based, print-safe inline styles). barcodeSvg renders a Code 128 SVG string. */
export function labelHtml(
  t: { width_mm: number; height_mm: number; offset_x_mm: number; offset_y_mm: number; settings: LabelSettings },
  item: LabelItem,
  rates: LabelRates,
  barcodeSvg: (code: string, heightMm: number) => string,
): string {
  const per = item.unit === "metre" ? " / m" : "";
  const fields = t.settings.fields.filter((f) => f.show);
  const showDate = fields.some((f) => f.id === "rateDate");
  const rows: string[] = [];
  for (const f of fields) {
    const style = `font-size:${LABEL_MM[f.size]}mm;line-height:1.15;font-weight:${f.bold ? 700 : 400};text-align:${f.align};white-space:nowrap;overflow:hidden;text-overflow:ellipsis`;
    let text = "";
    if (f.id === "name") text = item.name;
    else if (f.id === "variant") text = item.variant;
    else if (f.id === "design") text = item.design;
    else if (f.id === "category") text = item.category;
    else if (f.id === "sku") text = item.sku;
    else if (f.id === "usd") text = `USD ${money2(item.usd)}${per}`;
    else if (f.id === "lkr") {
      const lkr = labelLkr(item.usd, rates);
      text = lkr === null ? "" : `LKR ${money0(lkr)}${per}${showDate && rates.lkrDate ? ` · ${shortDate(rates.lkrDate)}` : ""}`;
    } else if (f.id === "rateDate") {
      if (fields.some((x) => x.id === "lkr")) continue; // shown on the LKR line
      text = rates.lkrDate ? `Rate ${shortDate(rates.lkrDate)}` : "";
    } else if (f.id === "barcode") {
      if (item.barcode) rows.push(`<div style="text-align:${f.align};line-height:0">${barcodeSvg(item.barcode, BARCODE_MM[f.size])}</div>`);
      continue;
    }
    if (text) rows.push(`<div style="${style}">${esc(text)}</div>`);
  }
  return `<div class="lbl" style="box-sizing:border-box;width:${t.width_mm}mm;height:${t.height_mm}mm;overflow:hidden;padding:1mm 1.5mm;padding-left:${1.5 + t.offset_x_mm}mm;padding-top:${1 + t.offset_y_mm}mm;font-family:${FONT_STACK[t.settings.font]};color:#000;background:#fff;display:flex;flex-direction:column;justify-content:center">${rows.join("")}</div>`;
}

export type LabelRow = LabelItem & { shop: number; studio: number; reprint: boolean; printedAt: string | null };
export type LabelSearch = {
  search?: string;
  code?: string;
  categories?: string[];
  minUsd?: number;
  maxUsd?: number;
  location?: "any" | "SHOP" | "STUDIO";
  inStock?: boolean;
  preset?: "none" | "reprint" | "latestImport";
};

