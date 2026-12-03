import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { completeTillSale } from "@/lib/till.functions";
import { saleVat, type PaymentMethod, type SaleReceipt } from "@/lib/till-sale";
import type { BasketLine, TillCurrency } from "@/lib/till.types";
import type { calculateTillBasket } from "@/lib/till-discount";

type BasketSummary = ReturnType<typeof calculateTillBasket>;

const fmt = (n: number, c: string) =>
  `${c} ${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "cash", label: "Cash" },
  { id: "card", label: "Card" },
  { id: "bank_transfer", label: "Bank transfer" },
];

export function TillPayment(props: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  token: string | null;
  lines: BasketLine[];
  summary: (c: TillCurrency) => BasketSummary;
  billDiscount: import("@/lib/till.types").TillDiscount | null;
  onPaid: (r: SaleReceipt) => void;
}) {
  const completeFn = useServerFn(completeTillSale);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [currency, setCurrency] = useState<TillCurrency>("LKR");
  const [cashVat, setCashVat] = useState(false);
  const [tendered, setTendered] = useState("");
  const [reference, setReference] = useState("");
  const [customer, setCustomer] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saleId, setSaleId] = useState(() => crypto.randomUUID());
  const cur = method === "cash" ? currency : "LKR";
  const summary = props.summary(cur);
  const total = summary?.total ?? null;
  const vat = total === null ? null : saleVat(total, method, cashVat);
  const cash = Number(tendered);
  const change = total !== null && tendered !== "" && cash >= total ? cash - total : null;
  const ready =
    total !== null && (method === "cash" ? tendered !== "" && cash >= total : confirmed);

  const pay = async () => {
    if (!props.token || !ready) return;
    setBusy(true);
    setError("");
    try {
      const r = await completeFn({
        data: {
          token: props.token,
          saleId,
          lines: props.lines,
          currency: cur,
          method,
          billDiscount: props.billDiscount,
          cashVat,
          tendered: method === "cash" ? cash : null,
          reference,
          customer,
          confirmed,
        },
      });
      setSaleId(crypto.randomUUID());
      setTendered("");
      setReference("");
      setCustomer("");
      setConfirmed(false);
      setCashVat(false);
      props.onPaid(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not complete the sale.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>Take payment</DialogTitle>
        <DialogDescription>{props.lines.length} product lines</DialogDescription>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
          {METHODS.map((m) => (
            <Button
              key={m.id}
              role="radio"
              aria-checked={method === m.id}
              variant={method === m.id ? "default" : "outline"}
              onClick={() => {
                setMethod(m.id);
                setConfirmed(false);
              }}
            >
              {m.label}
            </Button>
          ))}
        </div>
        {method === "cash" && (
          <div className="flex gap-2" role="radiogroup" aria-label="Cash currency">
            {(["LKR", "USD", "EUR"] as TillCurrency[]).map((c) => (
              <Button
                key={c}
                size="sm"
                role="radio"
                aria-checked={currency === c}
                variant={currency === c ? "secondary" : "ghost"}
                onClick={() => setCurrency(c)}
              >
                {c}
              </Button>
            ))}
          </div>
        )}
        <div className="space-y-1 rounded-md border border-border p-3 text-sm">
          {summary && summary.discountTotal > 0 && (
            <>
              <div className="flex justify-between text-muted-foreground">
                <span>Before discounts</span>
                <span className="tabular-nums">{fmt(summary.grossTotal, cur)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Discounts</span>
                <span className="tabular-nums">−{fmt(summary.discountTotal, cur)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between text-lg font-medium">
            <span>Total to pay</span>
            <span className="tabular-nums">{total === null ? "—" : fmt(total, cur)}</span>
          </div>
          {vat && vat.cardFee > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>Bank card fee 3.25%</span>
              <span className="tabular-nums">{fmt(vat.cardFee, cur)}</span>
            </div>
          )}
          {vat?.vatApplied && (
            <div className="flex justify-between text-muted-foreground">
              <span>Incl. VAT 18% on {fmt(vat.vatBase, cur)}</span>
              <span className="tabular-nums">{fmt(vat.vatAmount, cur)}</span>
            </div>
          )}
          {total === null && <p role="alert">No exchange rate saved for {cur}.</p>}
        </div>
        {method === "cash" ? (
          <>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={cashVat} onChange={(e) => setCashVat(e.target.checked)} />
              Customer requests a VAT invoice
            </label>
            <label className="text-sm">
              Cash received ({cur})
              <Input
                inputMode="decimal"
                type="number"
                min={0}
                step="0.01"
                value={tendered}
                onChange={(e) => setTendered(e.target.value)}
              />
            </label>
            <div className="flex justify-between text-sm">
              <span>Change</span>
              <span className="font-medium tabular-nums">{change === null ? "—" : fmt(change, cur)}</span>
            </div>
          </>
        ) : (
          <>
            <label className="text-sm">
              {method === "card" ? "Terminal approval code (optional)" : "Transfer reference (optional)"}
              <Input maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />
            </label>
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
              />
              {method === "card"
                ? "The card terminal shows this payment as approved"
                : "The bank transfer has been received"}
            </label>
          </>
        )}
        {(method !== "cash" || cashVat) && (
          <label className="text-sm">
            Customer name (optional)
            <Input maxLength={80} value={customer} onChange={(e) => setCustomer(e.target.value)} />
          </label>
        )}
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button className="h-11 w-full" disabled={!ready || busy} onClick={() => void pay()}>
          {busy ? "Completing…" : "Complete sale"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function printReceipt() {
  const el = document.getElementById("till-receipt");
  if (!el) return;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  document.body.appendChild(frame);
  const doc = frame.contentDocument!;
  doc.open();
  doc.write(`<!doctype html><html><head><title>Receipt</title><style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font: 11px/1.35 ui-monospace, Menlo, monospace; margin: 0; width: 72mm; color: #000; }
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

export function TillReceipt({ receipt, onClose }: { receipt: SaleReceipt | null; onClose: () => void }) {
  if (!receipt) return null;
  const c = receipt.currency;
  const label = METHODS.find((m) => m.id === receipt.method)?.label;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle className="sr-only">Receipt {receipt.receiptNo}</DialogTitle>
        <div id="till-receipt" className="space-y-3 font-mono text-xs">
          <div className="text-center">
            <p className="text-sm font-semibold">Tallentire House</p>
            <p>Shop, Galle Fort</p>
            <p>{receipt.vatApplied ? "TAX INVOICE" : "RECEIPT"} {receipt.receiptNo}</p>
            <p>{new Date(receipt.createdAt).toLocaleString("en-GB")}</p>
            <p>Served by {receipt.staffName}</p>
            {receipt.customer && <p>Customer: {receipt.customer}</p>}
          </div>
          <div className="border-y border-dashed border-border py-2">
            {receipt.lines.map((l) => (
              <div key={l.sku} className="flex justify-between gap-2">
                <span className="min-w-0">
                  {l.name}
                  {l.detail && ` (${l.detail})`}
                  <br />
                  {l.quantity} {l.unit === "metre" ? "m" : "×"} · {l.sku}
                  {l.discountTotal > 0 && (
                    <>
                      <br />
                      {l.discount?.type === "percent"
                        ? `Discount ${l.discount.value}%`
                        : "Item discount"}{" "}
                      −{fmt(l.discountTotal, c)}
                    </>
                  )}
                </span>
                <span className="shrink-0">{fmt(l.lineTotal, c)}</span>
              </div>
            ))}
          </div>
          {receipt.discountTotal > 0 && (
            <>
              <div className="flex justify-between">
                <span>Subtotal before discounts</span>
                <span>{fmt(receipt.grossTotal, c)}</span>
              </div>
              {receipt.itemDiscountTotal > 0 && (
                <div className="flex justify-between">
                  <span>Item discounts</span>
                  <span>−{fmt(receipt.itemDiscountTotal, c)}</span>
                </div>
              )}
              {receipt.basketDiscountTotal > 0 && (
                <div className="flex justify-between">
                  <span>
                    Bill discount
                    {receipt.billDiscount?.type === "percent"
                      ? ` ${receipt.billDiscount.value}%`
                      : ""}
                  </span>
                  <span>−{fmt(receipt.basketDiscountTotal, c)}</span>
                </div>
              )}
            </>
          )}
          <div className="flex justify-between text-sm font-semibold">
            <span>TOTAL</span>
            <span>{fmt(receipt.total, c)}</span>
          </div>
          {receipt.vatApplied && (
            <div className="flex justify-between">
              <span>incl. VAT 18%</span>
              <span>{fmt(receipt.vatAmount, c)}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Paid by {label}</span>
            <span>{fmt(receipt.tendered ?? receipt.total, c)}</span>
          </div>
          {receipt.change !== null && (
            <div className="flex justify-between">
              <span>Change</span>
              <span>{fmt(receipt.change, c)}</span>
            </div>
          )}
          {receipt.reference && <p>Ref: {receipt.reference}</p>}
          <p className="text-center">Thank you</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <Button variant="outline" className="flex-1" onClick={printReceipt}>
            <Printer />
            Print receipt
          </Button>
          <Button className="flex-1" onClick={onClose}>
            New sale
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
