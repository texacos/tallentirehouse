import type { CSSProperties, ReactNode } from "react";
import { FONT_STACK, RECEIPT_PX, type ReceiptSettings } from "@/lib/print-templates";
import { receiptShowsVat, type SaleReceipt } from "@/lib/till-sale";

const fmt = (n: number, c: string) =>
  `${c} ${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const METHOD_LABEL: Record<string, string> = {
  cash: "Cash", card: "Card", bank_transfer: "Bank transfer", voucher: "Voucher", store_credit: "Store credit",
};
const row: CSSProperties = { display: "flex", justifyContent: "space-between", gap: 6 };
const rule: CSSProperties = { borderTop: "1px dashed #000", margin: "4px 0" };

export function ReceiptText({ text, style }: { text: string; style?: CSSProperties }) {
  const lines = text.split("\n").filter((l) => l.trim());
  if (!lines.length) return null;
  return <div style={{ textAlign: "center", ...style }}>{lines.map((l, i) => <p key={i} style={{ margin: 0 }}>{l}</p>)}</div>;
}

export function ReceiptLogo({ src, settings }: { src: string; settings: ReceiptSettings }) {
  if (!src) return null;
  return (
    <div style={{ textAlign: settings.logoAlign, marginBottom: 4 }}>
      <img src={src} alt="" style={{ width: `${settings.logoWidthPct}%`, filter: "grayscale(1) contrast(1.4)", display: "inline-block" }} />
    </div>
  );
}

/** Customer sale receipt laid out by the active design from Admin → Printing. */
export function ReceiptView({ id, receipt, settings, logo, widthMm }: {
  id?: string; receipt: SaleReceipt; settings: ReceiptSettings; logo: string; widthMm: number;
}) {
  const c = receipt.currency;
  const showVat = receiptShowsVat((receipt.payments ?? []).map((p) => p.method), receipt.vatApplied);
  const t = (size: keyof typeof RECEIPT_PX, bold: boolean): CSSProperties => ({ fontSize: RECEIPT_PX[size], fontWeight: bold ? 700 : 400 });
  const head = t(settings.headerSize, settings.headerBold);
  const items = t(settings.itemsSize, settings.itemsBold);
  const total = t(settings.totalSize, settings.totalBold);
  const blocks: Record<string, ReactNode> = {
    logo: <ReceiptLogo src={logo} settings={settings} />,
    header: <ReceiptText text={settings.headerText} style={head} />,
    title: <p style={{ margin: 0, textAlign: "center" }}>{showVat ? "TAX INVOICE" : "RECEIPT"} {receipt.receiptNo}</p>,
    date: <p style={{ margin: 0, textAlign: "center" }}>{new Date(receipt.createdAt).toLocaleString("en-GB")}</p>,
    staff: <p style={{ margin: 0, textAlign: "center" }}>Served by {receipt.staffName}</p>,
    customer: receipt.customer ? <p style={{ margin: 0, textAlign: "center" }}>Customer: {receipt.customer}</p> : null,
    items: (
      <div style={{ ...items, borderTop: "1px dashed #000", borderBottom: "1px dashed #000", padding: "4px 0" }}>
        {receipt.lines.map((l, i) => (
          <div key={`${l.sku}-${i}`} style={row}>
            <span style={{ minWidth: 0 }}>
              {l.name}{l.detail && ` (${l.detail})`}<br />
              {l.quantity} {l.unit === "metre" ? "m" : "×"}{settings.showItemSku ? ` · ${l.sku}` : ""}
              {l.discountTotal > 0 && <><br />{l.discount?.type === "percent" ? `Discount ${l.discount.value}%` : "Item discount"} −{fmt(l.discountTotal, c)}</>}
            </span>
            <span style={{ whiteSpace: "nowrap" }}>{fmt(l.lineTotal, c)}</span>
          </div>
        ))}
      </div>
    ),
    discounts: receipt.discountTotal > 0 ? (
      <div>
        <div style={row}><span>Subtotal before discounts</span><span>{fmt(receipt.grossTotal, c)}</span></div>
        {receipt.itemDiscountTotal > 0 && <div style={row}><span>Item discounts</span><span>−{fmt(receipt.itemDiscountTotal, c)}</span></div>}
        {receipt.basketDiscountTotal > 0 && <div style={row}><span>Bill discount{receipt.billDiscount?.type === "percent" ? ` ${receipt.billDiscount.value}%` : ""}</span><span>−{fmt(receipt.basketDiscountTotal, c)}</span></div>}
      </div>
    ) : null,
    total: <div style={{ ...row, ...total }}><span>TOTAL</span><span>{fmt(receipt.total, c)}</span></div>,
    vat: showVat ? <div style={row}><span>incl. VAT 18%</span><span>{fmt(receipt.vatAmount, c)}</span></div> : null,
    payments: (receipt.payments ?? []).length ? (
      <div>{(receipt.payments ?? []).map((p, i) => (
        <div key={i} style={row}>
          <span>Paid by {METHOD_LABEL[p.method] ?? p.method}{p.method === "voucher" && p.code ? ` (${p.code})` : ""}{p.reference ? ` (${p.reference})` : ""}</span>
          <span>{fmt(p.amount, p.currency)}</span>
        </div>
      ))}</div>
    ) : null,
    change: receipt.change !== null ? <div style={{ ...row, fontWeight: 700 }}><span>Change</span><span>{fmt(receipt.change, "LKR")}</span></div> : null,
    footer: <><div style={rule} /><ReceiptText text={settings.footerText} /></>,
  };
  return (
    <div id={id} data-width-mm={widthMm} style={{ fontFamily: FONT_STACK[settings.font], fontSize: 11, lineHeight: 1.35, color: "#000", background: "#fff", width: `${widthMm - 8}mm`, maxWidth: "100%", margin: "0 auto", display: "flex", flexDirection: "column", gap: 6 }}>
      {settings.blocks.filter((b) => b.show).map((b) => blocks[b.id] ? <div key={b.id}>{blocks[b.id]}</div> : null)}
    </div>
  );
}
