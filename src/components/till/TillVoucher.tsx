import { useState } from "react";
import { cashCurrenciesOf, tillRate } from "@/lib/till.types";
import { useServerFn } from "@tanstack/react-start";
import { Printer, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { issueTillVoucher } from "@/lib/till.functions";
import { settlePayments, type PaymentMethod } from "@/lib/till-sale";
import type { PriceRules, TillCurrency } from "@/lib/till.types";
import { convertTillMoney } from "@/lib/till-discount";
import { roundToIncrement } from "@/lib/rounding";
import { printSlip } from "./print-slip";
import { ReceiptLogo, ReceiptText } from "./ReceiptView";
import { useReceiptTemplate } from "@/components/admin/printing/useTemplates";
import { DEFAULT_RECEIPT } from "@/lib/print-templates";
import { formatAmountInput, formatAmountNumber, parseAmountInput, sanitizeAmountInput } from "@/lib/money-input";

const fmt = (n: number, c: string) =>
  `${c} ${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "cash", label: "Cash" },
  { id: "card", label: "Card" },
  { id: "bank_transfer", label: "Bank transfer" },
];

/** Sells a gift voucher: takes the money, then shows the code to print on a slip. */
export function TillVoucher(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string | null;
  rules: PriceRules | null | undefined;
}) {
  const tpl = useReceiptTemplate().data ?? { id: "", paper_width_mm: 80, logo_path: "", settings: DEFAULT_RECEIPT };
  const issueFn = useServerFn(issueTillVoucher);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [currency, setCurrency] = useState<TillCurrency>("LKR");
  const [received, setReceived] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{
    receiptNo: string;
    code: string;
    amount: number;
    change: number | null;
  } | null>(null);

  const target = parseAmountInput(amount);
  const tender = parseAmountInput(received);
  const payCur = method === "cash" ? currency : "LKR";
  // Amount to collect in the paying currency, rounded up to the cent so it fully covers the voucher.
  const dueRaw = props.rules && target > 0 ? convertTillMoney(target, "LKR", payCur, props.rules) : null;
  // Use the Currencies rounding increment, always rounding up so the voucher value is fully covered.
  const dueInc = props.rules?.rounding.find((r) => r.currency === payCur)?.increment ?? 0.01;
  const due = dueRaw === null ? null : roundToIncrement(dueRaw, dueInc > 0 ? dueInc : 0.01, "up");
  const settled =
    props.rules && target > 0 && tender > 0
      ? settlePayments(
          target,
          "LKR",
          [{ method, currency: payCur, amount: tender, reference, code: "", confirmed: method === "cash" || confirmed }],
          props.rules,
        )
      : null;
  const settleError = settled && "error" in settled ? settled.error : null;
  const ok = settled && !("error" in settled) && settled.remaining === 0;

  const reset = () => {
    setAmount("");
    setReceived("");
    setReference("");
    setConfirmed(false);
    setNote("");
    setError("");
    setResult(null);
  };

  const issue = async () => {
    if (!props.token || !ok) return;
    setBusy(true);
    setError("");
    try {
      const r = await issueFn({
        data: {
          token: props.token,
          amountLkr: target,
          note,
          customerId: null,
          payments: [
            {
              method,
              currency: payCur,
              amount: tender,
              reference,
              code: "",
              confirmed: method === "cash" || confirmed,
            },
          ],
        },
      });
      setResult({ receiptNo: r.receiptNo, code: r.code, amount: r.amount, change: r.change });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not create the gift voucher.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={props.open}
      onOpenChange={(o) => {
        if (!o) {
          reset();
          props.onOpenChange(false);
        }
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>Gift voucher</DialogTitle>
        <DialogDescription>
          Vouchers are kept in LKR and never expire.
        </DialogDescription>

        {result ? (
          <div className="space-y-4">
            <div id="till-voucher-slip" data-width-mm={tpl.paper_width_mm} className="space-y-3 font-mono text-xs">
              <div className="text-center">
                <ReceiptLogo src={tpl.logo_path} settings={tpl.settings} />
                <ReceiptText text={tpl.settings.headerText} style={{ fontWeight: tpl.settings.headerBold ? 700 : 400 }} />
                <p>GIFT VOUCHER</p>
                <p>{new Date().toLocaleString("en-GB")}</p>
              </div>
              <div className="border-y border-dashed border-border py-2 text-center">
                <p className="text-sm font-semibold">{fmt(result.amount, "LKR")}</p>
                <p className="mt-1">{result.code}</p>
              </div>
              <p>Receipt {result.receiptNo}</p>
              <p>Valid at the Shop, Galle Fort · no expiry date</p>
              {note && <p>Note: {note}</p>}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => printSlip("till-voucher-slip")}>
                <Printer />
                Print voucher
              </Button>
              <Button className="flex-1" onClick={reset}>
                Another voucher
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  reset();
                  props.onOpenChange(false);
                }}
              >
                Done
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block text-sm">
              Voucher value (LKR)
              <Input
                autoFocus
                inputMode="decimal"
                type="text"
                value={amount}
                onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
                onBlur={() => setAmount(formatAmountInput(amount))}
              />
            </label>

            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
              {METHODS.map((m) => (
                <Button
                  key={m.id}
                  size="sm"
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
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cash currency">
                {cashCurrenciesOf(props.rules).map((c) => (
                  <Button
                    key={c}
                    disabled={!props.rules || tillRate(c, props.rules) === null}
                    size="sm"
                    role="radio"
                    aria-checked={currency === c}
                    variant={currency === c ? "secondary" : "ghost"}
                    onClick={() => { setCurrency(c); setReceived(""); }}
                  >
                    {c}
                  </Button>
                ))}
              </div>
            )}

            {target > 0 && payCur !== "LKR" && (
              <div className="rounded-md border border-border bg-muted/50 px-3 py-2 text-sm" data-testid="voucher-due">
                {due === null ? (
                  <span className="text-destructive">No exchange rate saved for {payCur}.</span>
                ) : (
                  <>
                    Collect <span className="font-semibold">{fmt(due, payCur)}</span>
                    <span className="text-muted-foreground"> for {fmt(target, "LKR")}</span>
                  </>
                )}
              </div>
            )}

            <label className="block text-sm">
              {method === "cash" ? `Cash received (${payCur})` : `Amount (${payCur})`}
              <div className="flex gap-2">
                <Input
                  inputMode="decimal"
                  type="text"
                  value={received}
                  onChange={(e) => setReceived(sanitizeAmountInput(e.target.value))}
                  onBlur={() => setReceived(formatAmountInput(received))}
                />
                <Button
                  type="button"
                  variant="outline"
                  disabled={due === null || due <= 0}
                  onClick={() => due !== null && setReceived(formatAmountNumber(due))}
                >
                  Exact
                </Button>
              </div>
            </label>

            {method !== "cash" && (
              <>
                <label className="block text-sm">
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

            <label className="block text-sm">
              Note (optional)
              <Input maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>

            {settled && !("error" in settled) && settled.change != null && settled.change > 0 && (
              <p className="text-sm text-muted-foreground">
                Change {fmt(settled.change, "LKR")}
              </p>
            )}
            {(settleError || error) && (
              <p role="alert" className="text-sm text-destructive">
                {settleError || error}
              </p>
            )}
            <Button className="h-11 w-full" disabled={!ok || busy} onClick={() => void issue()}>
              {busy ? "Creating…" : "Create voucher"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
