import { useState } from "react";
import { cashCurrenciesOf, tillRate } from "@/lib/till.types";
import { useServerFn } from "@tanstack/react-start";
import { CornerDownLeft, Printer, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { completeTillSale, saveTillCustomer, tillCustomers, tillVoucherLookup } from "@/lib/till.functions";
import {
  offersCashVatInvoice,
  outstandingPaymentAmount,
  settlePayments,
  splitVat,
  type PaymentMethod,
  type SaleReceipt,
  type TillPaymentInput,
} from "@/lib/till-sale";
import type { TillCustomer } from "@/lib/till.server";
import type { BasketLine, PriceRules, TillCurrency } from "@/lib/till.types";
import type { calculateTillBasket } from "@/lib/till-discount";
import { customerDetailsSchema, customerDisplayName, emptyCustomerDetails } from "@/lib/till-customer";
import { CustomerDetailsFields } from "./CustomerDetailsFields";
import { ReceiptView } from "./ReceiptView";
import { printSlip } from "./print-slip";
import { useReceiptTemplate } from "@/components/admin/printing/useTemplates";
import { DEFAULT_RECEIPT } from "@/lib/print-templates";
import { formatAmountInput, formatAmountNumber, parseAmountInput, sanitizeAmountInput } from "@/lib/money-input";

type BasketSummary = ReturnType<typeof calculateTillBasket>;

const fmt = (n: number, c: string) =>
  `${c} ${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "cash", label: "Cash" },
  { id: "card", label: "Card" },
  { id: "bank_transfer", label: "Bank transfer" },
  { id: "voucher", label: "Voucher" },
  { id: "store_credit", label: "Store credit" },
];

export function TillPayment(props: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  token: string | null;
  lines: BasketLine[];
  summary: (c: TillCurrency) => BasketSummary;
  billDiscount: import("@/lib/till.types").TillDiscount | null;
  rules: PriceRules | null | undefined;
  onPaid: (r: SaleReceipt) => void;
}) {
  const completeFn = useServerFn(completeTillSale),
    voucherLookupFn = useServerFn(tillVoucherLookup),
    customersFn = useServerFn(tillCustomers),
    saveCustomerFn = useServerFn(saveTillCustomer);
  const [billCurrency, setBillCurrency] = useState<TillCurrency>("LKR");
  const [payments, setPayments] = useState<TillPaymentInput[]>([]);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [currency, setCurrency] = useState<TillCurrency>("LKR");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [cashVatTicked, setCashVat] = useState(false);
  const [customer, setCustomer] = useState("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerTerm, setCustomerTerm] = useState("");
  const [customerList, setCustomerList] = useState<TillCustomer[]>([]);
  const [saveNewCustomer, setSaveNewCustomer] = useState(false);
  const [newCustomer, setNewCustomer] = useState(emptyCustomerDetails);
  const [showCustomerErrors, setShowCustomerErrors] = useState(false);
  const [voucherCode, setVoucherCode] = useState("");
  const [voucherInfo, setVoucherInfo] = useState<{ code: string; balance: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saleId, setSaleId] = useState(() => crypto.randomUUID());
  const summary = props.summary(billCurrency);
  const total = summary?.total ?? null;
  const rules = props.rules;
  const payCur = method === "cash" ? currency : "LKR";
  const customerCredit = customerList.find((c) => c.id === customerId)?.credit ?? 0;

  const cashVatOffered = offersCashVatInvoice([...payments.map((p) => p.method), method]);
  const cashVat = cashVatOffered && cashVatTicked;
  const settledSoFar =
    total !== null && rules ? settlePayments(total, billCurrency, payments, rules, cashVat) : null;
  const remaining = settledSoFar && !("error" in settledSoFar) ? settledSoFar.remaining : total;
  const outstandingAmount = outstandingPaymentAmount(remaining, billCurrency, payCur, rules);
  const amt = parseAmountInput(amount);
  const pending: TillPaymentInput | null =
    amount !== "" && amt > 0
      ? {
          method,
          currency: payCur,
          amount: amt,
          reference,
          code: method === "voucher" ? voucherCode : "",
          confirmed: method === "cash" || confirmed,
        }
      : null;
  const all = pending ? [...payments, pending] : payments;
  const settled = total !== null && rules && all.length ? settlePayments(total, billCurrency, all, rules, cashVat) : null;
  const settleError = settled && "error" in settled ? settled.error : null;
  const result = settled && !("error" in settled) ? settled : null;
  const pendingOk =
    !pending ||
    (method === "cash" ||
      ((method === "card" || method === "bank_transfer") && confirmed) ||
      (method === "voucher" && Boolean(voucherInfo)) ||
      (method === "store_credit" && Boolean(customerId)));
  const ready = !!result && result.remaining === 0 && pendingOk;
  const vat = result ?? (total !== null ? splitVat(total, 0, 0, cashVat) : null);

  const resetEntry = () => {
    setAmount("");
    setReference("");
    setConfirmed(false);
  };
  const addPayment = () => {
    if (!pending || !pendingOk || settleError) return;
    setPayments([...payments, pending]);
    resetEntry();
  };
  const fillRemaining = () => {
    if (outstandingAmount !== null && outstandingAmount > 0) setAmount(formatAmountNumber(outstandingAmount));
  };

  const checkVoucher = async () => {
    if (!props.token || voucherCode.trim().length < 4) return;
    setBusy(true);
    setError("");
    try {
      const r = await voucherLookupFn({ data: { token: props.token, code: voucherCode } });
      if ("error" in r) {
        setVoucherInfo(null);
        setError(r.error);
        return;
      }
      setVoucherInfo({ code: r.voucher.code, balance: r.voucher.balance });
      setAmount(formatAmountNumber(r.voucher.balance));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not check that voucher.");
    } finally {
      setBusy(false);
    }
  };

  const findCustomers = async () => {
    if (!props.token) return;
    setBusy(true);
    setError("");
    try {
      setCustomerList(await customersFn({ data: { token: props.token, search: customerTerm } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load saved customers.");
    } finally {
      setBusy(false);
    }
  };

  const saveCustomerNow = async () => {
    if (!props.token) return;
    const validated = customerDetailsSchema.safeParse(newCustomer);
    if (!validated.success) {
      setShowCustomerErrors(true);
      setError("Check the customer details above.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const saved = await saveCustomerFn({ data: { token: props.token, id: null, ...validated.data, notes: "" } });
      setCustomerId(saved.id);
      setCustomer(saved.name);
      setCustomerList([]);
      setCustomerTerm("");
      setSaveNewCustomer(false);
      setNewCustomer(emptyCustomerDetails);
      setShowCustomerErrors(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the customer.");
    } finally {
      setBusy(false);
    }
  };

  const chooseCustomer = (c: TillCustomer) => {
    setCustomerId(c.id);
    setCustomer(c.name);
    setSaveNewCustomer(false);
  };

  const pay = async () => {
    if (!props.token || !ready) return;
    setBusy(true);
    setError("");
    try {
      let paidCustomerId = customerId;
      let receiptCustomer = customer;
      if (!paidCustomerId && saveNewCustomer) {
        const validated = customerDetailsSchema.safeParse(newCustomer);
        if (!validated.success) {
          setShowCustomerErrors(true);
        setError("Check the customer details above.");
          return;
        }
        const saved = await saveCustomerFn({
          data: {
            token: props.token,
            id: null,
            ...validated.data,
            notes: "",
          },
        });
        paidCustomerId = saved.id;
        receiptCustomer = customerDisplayName(validated.data);
        setCustomerId(saved.id);
        setCustomer(saved.name);
      }
      const r = await completeFn({
        data: {
          token: props.token,
          saleId,
          lines: props.lines,
          currency: billCurrency,
          payments: all,
          billDiscount: props.billDiscount,
          cashVat,
          customer: receiptCustomer,
          customerId: paidCustomerId,
        },
      });
      setSaleId(crypto.randomUUID());
      setPayments([]);
      resetEntry();
      setCustomer("");
      setCashVat(false);
      setCustomerId(null);
      setCustomerList([]);
      setCustomerTerm("");
      setVoucherCode("");
      setVoucherInfo(null);
      setSaveNewCustomer(false);
      setNewCustomer(emptyCustomerDetails);
      setShowCustomerErrors(false);
      props.onPaid(r);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "";
      let nice = msg;
      try { const j = JSON.parse(msg); if (Array.isArray(j) && j[0]?.message) nice = j.map((x: { message?: string }) => x.message).join(" "); } catch { /* plain text */ }
      setError(nice || "Could not complete the sale.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>Take payment</DialogTitle>
        <DialogDescription>{props.lines.length} product lines</DialogDescription>
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Bill in</span>
          <div className="flex gap-1" role="radiogroup" aria-label="Bill currency">
            {(["LKR", "USD", "EUR"] as TillCurrency[]).map((c) => (
              <Button
                key={c}
                size="sm"
                role="radio"
                aria-checked={billCurrency === c}
                variant={billCurrency === c ? "secondary" : "ghost"}
                disabled={payments.length > 0}
                onClick={() => setBillCurrency(c)}
              >
                {c}
              </Button>
            ))}
          </div>
        </div>
        <div className="space-y-1 rounded-md border border-border p-3 text-sm">
          {summary && summary.discountTotal > 0 && (
            <>
              <div className="flex justify-between text-muted-foreground">
                <span>Before discounts</span>
                <span className="tabular-nums">{fmt(summary.grossTotal, billCurrency)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Discounts</span>
                <span className="tabular-nums">−{fmt(summary.discountTotal, billCurrency)}</span>
              </div>
            </>
          )}
          <div className="flex justify-between text-lg font-medium">
            <span>Total to pay</span>
            <span className="tabular-nums">{total === null ? "—" : fmt(total, billCurrency)}</span>
          </div>
          {vat && vat.cardFee > 0 && (
            <div className="flex justify-between text-muted-foreground">
              <span>Bank card fee 3.25%</span>
              <span className="tabular-nums">{fmt(vat.cardFee, billCurrency)}</span>
            </div>
          )}
          {vat?.vatApplied && (
            <div className="flex justify-between text-muted-foreground">
              <span>Incl. VAT 18% on {fmt(vat.vatBase, billCurrency)}</span>
              <span className="tabular-nums">{fmt(vat.vatAmount, billCurrency)}</span>
            </div>
          )}
          {total === null && <p role="alert">No exchange rate saved for {billCurrency}.</p>}
        </div>

        {payments.length > 0 && (
          <ul className="space-y-1 rounded-md border border-border p-2 text-sm" aria-label="Payments taken">
            {payments.map((p, i) => (
              <li key={i} className="flex items-center justify-between gap-2">
                <span>
                  {METHODS.find((m) => m.id === p.method)?.label} · {fmt(p.amount, p.currency)}
                  {p.method === "voucher" && p.code ? ` · ${p.code}` : ""}
                  {p.reference ? ` · ${p.reference}` : ""}
                </span>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label="Remove payment"
                  onClick={() => setPayments(payments.filter((_, j) => j !== i))}
                >
                  <X className="size-4" />
                </Button>
              </li>
            ))}
            <li className="flex justify-between border-t border-border pt-1 font-medium">
              <span>Still to pay</span>
              <span className="tabular-nums">{remaining === null ? "—" : fmt(remaining, billCurrency)}</span>
            </li>
          </ul>
        )}

        {remaining !== 0 && (
          <div className="space-y-3 rounded-md bg-muted/40 p-3">
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Payment method">
              {METHODS.map((m) => (
                <Button
                  key={m.id}
                  role="radio"
                  aria-checked={method === m.id}
                  variant={method === m.id ? "default" : "outline"}
                  onClick={() => {
                    setMethod(m.id);
                    setConfirmed(false);
                    setAmount("");
                  }}
                >
                  {m.label}
                </Button>
              ))}
            </div>
            {method === "cash" && (
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Cash currency">
                {cashCurrenciesOf(rules).map((c) => (
                  <Button
                    key={c}
                    disabled={!rules || tillRate(c, rules) === null}
                    size="sm"
                    role="radio"
                    aria-checked={currency === c}
                    variant={currency === c ? "secondary" : "ghost"}
                    onClick={() => {
                      setCurrency(c);
                      setAmount("");
                    }}
                  >
                    {c}
                  </Button>
                ))}
              </div>
            )}
            {method === "voucher" && (
              <div className="space-y-1">
                <label className="block text-sm">
                  Gift voucher code
                  <div className="flex gap-2">
                    <Input
                      placeholder="GV-XXXX-XXXX-XXXX"
                      maxLength={40}
                      value={voucherCode}
                      onChange={(e) => {
                        setVoucherCode(e.target.value);
                        setVoucherInfo(null);
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy || voucherCode.trim().length < 4}
                      onClick={() => void checkVoucher()}
                    >
                      Check
                    </Button>
                  </div>
                </label>
                {voucherInfo && (
                  <p className="text-sm text-muted-foreground">
                    {voucherInfo.code} · {fmt(voucherInfo.balance, "LKR")} left on it
                  </p>
                )}
              </div>
            )}
            {method === "store_credit" && (
              <p className="text-sm text-muted-foreground">
                {customerId
                  ? `${customer || "Saved customer"} · ${fmt(customerCredit, "LKR")} store credit`
                  : "Choose a saved customer below to pay with their store credit."}
              </p>
            )}
            <div className="space-y-2">
              <label className="block space-y-1 text-sm">
              {method === "cash" ? `Cash received (${payCur})` : `Amount (${payCur})`}
                <Input
                  inputMode="decimal"
                  type="text"
                  value={amount}
                  onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
                  onBlur={() => setAmount(formatAmountInput(amount))}
                />
              </label>
              <Button
                type="button"
                variant="secondary"
                className="h-auto min-h-10 w-full flex-wrap justify-between gap-x-3 gap-y-1 py-2"
                disabled={busy || outstandingAmount === null || outstandingAmount <= 0}
                onClick={fillRemaining}
              >
                <span className="flex items-center gap-2"><CornerDownLeft className="size-4" />Fill outstanding</span>
                <span className="tabular-nums">{outstandingAmount === null ? "—" : fmt(outstandingAmount, payCur)}</span>
              </Button>
            </div>
            {(method === "card" || method === "bank_transfer") && (
              <>
                <label className="block text-sm">
                  {method === "card" ? "Terminal approval code (optional)" : "Transfer reference (optional)"}
                  <Input maxLength={80} value={reference} onChange={(e) => setReference(e.target.value)} />
                </label>
                <label className="flex items-start gap-2 text-sm">
                  <input type="checkbox" className="mt-1" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                  {method === "card"
                    ? "The card terminal shows this payment as approved"
                    : "The bank transfer has been received"}
                </label>
              </>
            )}
            {result && result.remaining > 0 && (
              <Button type="button" variant="secondary" className="w-full" disabled={!pendingOk} onClick={addPayment}>
                Add payment · {fmt(result.remaining, billCurrency)} still to pay
              </Button>
            )}
          </div>
        )}

        <div className="flex items-center justify-between rounded-md border border-border p-3">
          <span className="font-medium">Change (LKR)</span>
          <span className="text-xl font-bold tabular-nums">
            {result?.change == null ? "—" : fmt(result.change, "LKR")}
          </span>
        </div>
        {result?.change != null && result.change > 0 && billCurrency !== "LKR" && (
          <p className="-mt-2 text-xs text-muted-foreground">Change is always given in LKR.</p>
        )}

        {cashVatOffered && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={cashVatTicked} onChange={(e) => setCashVat(e.target.checked)} />
            Customer requests a VAT invoice
          </label>
        )}
        <div className="space-y-2 rounded-md border border-border p-3">
          <p className="text-sm font-medium">Customer (optional)</p>
          {customerId ? (
            <div className="flex items-center justify-between gap-2 text-sm">
              <p className="min-w-0 break-words">For {customer || "Saved customer"}</p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setCustomerId(null);
                  setCustomer("");
                }}
              >
                <X /> Cancel
              </Button>
            </div>
          ) : (
            <>
              <div className="flex gap-2">
                <Input
                  placeholder="Find a saved customer"
                  maxLength={80}
                  value={customerTerm}
                  onChange={(e) => setCustomerTerm(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void findCustomers();
                    }
                  }}
                />
                <Button type="button" variant="outline" disabled={busy} onClick={() => void findCustomers()}>
                  Find
                </Button>
              </div>
              {customerList.map((c) => (
                <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate">
                    {c.name} · {fmt(c.credit, "LKR")} credit
                  </span>
                  <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => chooseCustomer(c)}>
                    Choose
                  </Button>
                </div>
              ))}
              {saveNewCustomer ? (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-sm font-medium">New customer</p>
                  <CustomerDetailsFields value={newCustomer} onChange={setNewCustomer} disabled={busy} showErrors={showCustomerErrors} />
                  <div className="flex gap-2">
                    <Button type="button" variant="outline" disabled={busy} onClick={() => void saveCustomerNow()}>
                      <UserPlus /> Save customer
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => {
                        setSaveNewCustomer(false);
                        setNewCustomer(emptyCustomerDetails);
                        setShowCustomerErrors(false);
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : (
                <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => setSaveNewCustomer(true)}>
                  <UserPlus /> Add new customer
                </Button>
              )}
            </>
          )}
        </div>
        {(settleError || error) && (
          <p role="alert" className="text-sm text-destructive">{settleError || error}</p>
        )}
        <Button className="h-11 w-full" disabled={!ready || busy} onClick={() => void pay()}>
          {busy ? "Completing…" : "Complete sale"}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function TillReceipt({ receipt, onClose }: { receipt: SaleReceipt | null; onClose: () => void }) {
  const tpl = useReceiptTemplate().data ?? { id: "", paper_width_mm: 80, logo_path: "", settings: DEFAULT_RECEIPT };
  if (!receipt) return null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle className="sr-only">Receipt {receipt.receiptNo}</DialogTitle>
        <ReceiptView id="till-receipt" receipt={receipt} settings={tpl.settings} logo={tpl.logo_path} widthMm={tpl.paper_width_mm} />
        <div className="flex gap-2 print:hidden">
          <Button variant="outline" className="flex-1" onClick={() => printSlip("till-receipt")}>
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
