import { useEffect, useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Printer, Search, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  approveTillRefund,
  completeTillRefund,
  scanTillCode,
  saveTillCustomer,
  tillCatalog,
  tillCustomers,
  tillRefundLookup,
  tillRefundSaleSearch,
} from "@/lib/till.functions";
import {
  REFUND_WINDOW_DAYS,
  refundQuote,
  type RefundDestination,
  type RestockChoice,
  type SaleForRefund,
} from "@/lib/till-refund";
import { printSlip } from "./print-slip";
import { ReceiptLogo, ReceiptText } from "./ReceiptView";
import { useReceiptTemplate } from "@/components/admin/printing/useTemplates";
import { DEFAULT_RECEIPT } from "@/lib/print-templates";
import {
  formatAmountInput,
  formatAmountNumber,
  parseAmountInput,
  sanitizeAmountInput,
} from "@/lib/money-input";
import type { RefundReceipt, RefundSaleMatch, TillCustomer } from "@/lib/till.server";
import { tillPrice, type PriceRules, type TillItem } from "@/lib/till.types";
import { customerDetailsSchema, emptyCustomerDetails } from "@/lib/till-customer";
import { CustomerDetailsFields } from "./CustomerDetailsFields";

const fmt = (n: number, c: string) =>
  `${c} ${n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

type Mode = "receipt" | "none";

export function TillRefund(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string | null;
  staff: { id: string; name: string; hasPin: boolean }[];
  rules?: PriceRules | null;
}) {
  const tpl = useReceiptTemplate().data ?? { id: "", paper_width_mm: 80, logo_path: "", settings: DEFAULT_RECEIPT };
  const lookupFn = useServerFn(tillRefundLookup),
    refundFn = useServerFn(completeTillRefund),
    approveFn = useServerFn(approveTillRefund),
    customersFn = useServerFn(tillCustomers),
    saveCustomerFn = useServerFn(saveTillCustomer),
    catalogFn = useServerFn(tillCatalog),
    scanFn = useServerFn(scanTillCode);

  const [mode, setMode] = useState<Mode>("receipt");
  const [receiptNo, setReceiptNo] = useState("");
  const searchSalesFn = useServerFn(tillRefundSaleSearch);
  const [helpOpen, setHelpOpen] = useState(false);
  const [helpQuery, setHelpQuery] = useState("");
  const [helpDay, setHelpDay] = useState("");
  const [matches, setMatches] = useState<RefundSaleMatch[] | null>(null);
  const [sale, setSale] = useState<SaleForRefund | null>(null);
  const [already, setAlready] = useState<Record<string, number>>({});
  const [alreadyTotal, setAlreadyTotal] = useState(0);
  const [requests, setRequests] = useState<Record<string, number>>({});
  const [items, setItems] = useState<{ item: TillItem; quantity: number }[]>([]);
  const [search, setSearch] = useState("");
  const [found, setFound] = useState<TillItem[]>([]);
  const [amount, setAmount] = useState("");
  const [destination, setDestination] = useState<RefundDestination>("original");
  const [restock, setRestock] = useState<RestockChoice>("sellable");
  const [note, setNote] = useState("");
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerTerm, setCustomerTerm] = useState("");
  const [customerList, setCustomerList] = useState<TillCustomer[]>([]);
  const [newCustomer, setNewCustomer] = useState(emptyCustomerDetails);
  const [showCustomerErrors, setShowCustomerErrors] = useState(false);
  const [approverId, setApproverId] = useState("");
  const [pin, setPin] = useState("");
  const [reviewing, setReviewing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<RefundReceipt | null>(null);

  const tillValue = useMemo(() => {
    if (!props.rules || items.length === 0) return null;
    let sum = 0;
    for (const e of items) {
      // Same per-line rule as the server's ceiling.
      const p = tillPrice(e.item.usd * e.quantity, "LKR", props.rules);
      if (p === null) return null;
      sum += p;
    }
    return Math.round(sum * 100) / 100;
  }, [items, props.rules]);
  useEffect(() => {
    setAmount(tillValue === null ? "" : formatAmountNumber(tillValue));
  }, [tillValue]);

  const quote = useMemo(() => {
    if (mode !== "receipt" || !sale) return null;
    const list = Object.entries(requests)
      .filter(([, q]) => q > 0)
      .map(([variantId, quantity]) => ({ variantId, quantity }));
    return list.length ? refundQuote(sale, list, already, alreadyTotal) : null;
  }, [mode, sale, requests, already, alreadyTotal]);

  const reset = () => {
    setMode("receipt");
    setReceiptNo("");
    setSale(null);
    setAlready({});
    setAlreadyTotal(0);
    setRequests({});
    setItems([]);
    setSearch("");
    setFound([]);
    setAmount("");
    setDestination("original");
    setRestock("sellable");
    setNote("");
    setCustomerId(null);
    setCustomerName("");
    setCustomerTerm("");
    setCustomerList([]);
    setNewCustomer(emptyCustomerDetails);
      setShowCustomerErrors(false);
    setApproverId("");
    setPin("");
    setReviewing(false);
    setError("");
    setResult(null);
  };

  const close = () => {
    reset();
    props.onOpenChange(false);
  };

  const searchSales = async () => {
    if (!props.token) return;
    setBusy(true);
    setError("");
    try {
      setMatches(await searchSalesFn({ data: { token: props.token, query: helpQuery, day: helpDay } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not search the sales.");
    } finally {
      setBusy(false);
    }
  };

  const findSale = async (no?: string) => {
    if (typeof no === "string") setReceiptNo(no);
    const wanted = typeof no === "string" ? no : receiptNo;
    if (!props.token || !wanted.trim()) return;
    setBusy(true);
    setError("");
    setSale(null);
    try {
      const r = await lookupFn({ data: { token: props.token, receiptNo: wanted } });
      if ("error" in r) {
        setError(r.error);
        return;
      }
      setSale(r.sale);
      setAlready(r.already);
      setAlreadyTotal(r.alreadyTotal);
      setRequests({});
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not look up that receipt.");
    } finally {
      setBusy(false);
    }
  };

  const searchProducts = async () => {
    if (!props.token) return;
    setBusy(true);
    setError("");
    try {
      const term = search.trim();
      if (!term) return;
      if (!/\s/.test(term)) {
        const scanned = await scanFn({ data: { token: props.token, code: term, forReturn: true } });
        if ("item" in scanned) {
          const item = scanned.item;
          setItems((prev) => (prev.some((e) => e.item.id === item.id) ? prev : [...prev, { item, quantity: 1 }]));
          setFound([]);
          setSearch("");
          return;
        }
      }
      const r = await catalogFn({
        data: { token: props.token, search: term, categories: [], page: 0, includeUnstocked: true },
      });
      setFound(r.items.slice(0, 12));
      if (r.items.length === 0) setError(`No product found for "${term}".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not search products.");
    } finally {
      setBusy(false);
    }
  };

  const searchCustomer = async () => {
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

  const saveNewCustomer = async () => {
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
      const saved = await saveCustomerFn({
        data: {
          token: props.token,
          id: null,
          ...validated.data,
          notes: "",
        },
      });
      setCustomerId(saved.id);
      setCustomerName(saved.name);
      setCustomerList([]);
      setCustomerTerm("");
      setNewCustomer(emptyCustomerDetails);
      setShowCustomerErrors(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the customer.");
    } finally {
      setBusy(false);
    }
  };

  const approve = async () => {
    if (!props.token || !approverId || pin.length < 4) return;
    setBusy(true);
    setError("");
    try {
      const r = await approveFn({ data: { token: props.token, staffId: approverId, pin } });
      if ("error" in r) {
        setError(r.error);
        return;
      }
      setPin("");
      await submit(r.token);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not record the approval.");
    } finally {
      setBusy(false);
    }
  };

  const submit = async (approvalToken: string | null = null) => {
    if (!props.token) return;
    setBusy(true);
    setError("");
    try {
      const r = await refundFn({
        data: {
          token: props.token,
          refundId: crypto.randomUUID(),
          receiptNo: mode === "receipt" ? receiptNo : "",
          requests:
            mode === "receipt"
              ? Object.entries(requests)
                  .filter(([, q]) => q > 0)
                  .map(([variantId, quantity]) => ({ variantId, quantity }))
              : items.map((entry) => ({ variantId: entry.item.id, quantity: entry.quantity })),
          goodwillAmount: mode === "none" ? parseAmountInput(amount) : null,
          destination,
          restock,
          customerId,
          note,
          approvalToken: mode === "none" ? approvalToken : null,
        },
      });
      if ("error" in r) {
        setError(r.error);
        return;
      }
      setResult(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not post the refund.");
    } finally {
      setBusy(false);
    }
  };

  const amountValue = parseAmountInput(amount);
  const amountError =
    mode !== "none" || items.length === 0
      ? ""
      : tillValue === null
        ? "No LKR exchange rate saved for one of these products."
        : !(amountValue > 0)
          ? "Enter the amount to refund."
          : amountValue > tillValue + 0.01
            ? `The refund cannot be more than ${fmt(tillValue, "LKR")}, what these items cost at the till today.`
            : "";

  const ready =
    !busy &&
    (mode === "receipt"
      ? Boolean(
          sale &&
            quote &&
            !("error" in quote) &&
            sale.lines.every(
              (l) => (requests[l.variantId] ?? 0) <= l.quantity - (already[l.variantId] ?? 0) + 1e-9,
            ),
        )
      : Boolean(
          items.length &&
            parseAmountInput(amount) > 0 &&
            !amountError &&
            (destination === "original" || customerId),
        )) &&
    (destination === "original" || Boolean(customerId));

  return (
    <Dialog
      open={props.open}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>Refund and return</DialogTitle>
        <DialogDescription>
          Returns are accepted for {REFUND_WINDOW_DAYS} days from the sale.
        </DialogDescription>

        {result ? (
          <div className="space-y-4">
            <div id="till-refund-slip" data-width-mm={tpl.paper_width_mm} className="space-y-3 font-mono text-xs">
              <div className="text-center">
                <ReceiptLogo src={tpl.logo_path} settings={tpl.settings} />
                <ReceiptText text={tpl.settings.headerText} style={{ fontWeight: tpl.settings.headerBold ? 700 : 400 }} />
                <p>REFUND {result.refundNo}</p>
                <p>{new Date(result.createdAt).toLocaleString("en-GB")}</p>
                <p>Served by {result.staffName}</p>
                {result.receiptNo && <p>Against receipt {result.receiptNo}</p>}
                {result.approverName && <p>Approved by {result.approverName}</p>}
                {result.customerName && <p>Customer: {result.customerName}</p>}
              </div>
              <div className="border-y border-dashed border-border py-2">
                {result.lines.map((line) => (
                  <div key={`${line.sku}-${line.quantity}`} className="flex justify-between gap-2">
                    <span className="min-w-0">
                      {line.name}
                      {line.detail && ` (${line.detail})`}
                      <br />
                      {line.quantity} {line.unit === "metre" ? "m" : "×"} · {line.sku}
                    </span>
                    <span className="shrink-0">{fmt(line.refund, result.currency)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between font-semibold">
                <span>Refunded</span>
                <span>{fmt(result.total, result.currency)}</span>
              </div>
              <div className="flex justify-between">
                <span>
                  {result.destination === "store_credit" ? "Added as store credit" : "Paid back by"}{" "}
                  {result.method.replace("_", " ")}
                </span>
                <span>
                  {result.destination === "store_credit"
                    ? fmt(result.credit, "LKR")
                    : fmt(result.total, result.currency)}
                </span>
              </div>
              <p>
                Stock returned:{" "}
                {result.restock === "sellable"
                  ? "back on the shelf"
                  : result.restock === "damaged"
                    ? "set aside as damaged"
                    : "not put back"}
              </p>
              {result.note && <p>Note: {result.note}</p>}
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => printSlip("till-refund-slip")}
              >
                <Printer />
                Print refund slip
              </Button>
              <Button className="flex-1" onClick={reset}>
                Another refund
              </Button>
              <Button variant="ghost" onClick={close}>
                Done
              </Button>
            </div>
          </div>
        ) : reviewing ? (
          <div className="space-y-4">
            <p className="text-sm font-medium">Manager approval required — no receipt</p>
            <div className="divide-y divide-border">
              {items.map(({ item, quantity }) => (
                <div key={item.id} className="flex justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="break-words">{item.name}{item.size ? ` · ${item.size}` : ""}</p>
                    <p className="text-xs text-muted-foreground">{item.sku}</p>
                  </div>
                  <span className="shrink-0">{quantity}{item.unit === "metre" ? " m" : " ×"}</span>
                </div>
              ))}
            </div>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between gap-3 font-semibold"><dt>Amount to refund</dt><dd className="tabular-nums">{fmt(parseAmountInput(amount), "LKR")}</dd></div>
              <div className="flex justify-between gap-3"><dt>Refund destination</dt><dd>{destination === "store_credit" ? "Store credit" : "Back the way they paid"}</dd></div>
              {customerName && <div className="flex justify-between gap-3"><dt>Customer</dt><dd className="break-words">{customerName}</dd></div>}
              <div className="flex justify-between gap-3"><dt>Returned items</dt><dd>{restock === "sellable" ? "Back on the shelf" : restock === "damaged" ? "Set aside as damaged" : "Not put back"}</dd></div>
              {note && <div><dt className="text-muted-foreground">Note</dt><dd className="break-words">{note}</dd></div>}
            </dl>
            <label className="block text-sm">
              Approving manager
              <select aria-label="Approving manager" className="mt-1 h-10 w-full rounded-md border border-input bg-background px-2 text-sm" value={approverId} disabled={busy} onChange={(e) => setApproverId(e.target.value)}>
                <option value="">Select manager</option>
                {props.staff.filter((s) => s.hasPin).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </label>
            <label className="block text-sm">
              Manager PIN
              <Input aria-label="Manager PIN" type="password" inputMode="numeric" maxLength={6} value={pin} disabled={busy} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} onKeyDown={(e) => { if (e.key === "Enter" && !busy && approverId && pin.length >= 4) { e.preventDefault(); void approve(); } }} />
            </label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex gap-2">
              <Button variant="outline" disabled={busy} onClick={() => { setReviewing(false); setPin(""); setError(""); }}>Back to details</Button>
              <Button className="flex-1" disabled={busy || !approverId || pin.length < 4} onClick={() => void approve()}>{busy ? "Processing…" : "Approve and post refund"}</Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex gap-2" role="radiogroup" aria-label="Refund type">
              <Button
                size="sm"
                role="radio"
                aria-checked={mode === "receipt"}
                variant={mode === "receipt" ? "default" : "outline"}
                onClick={() => {
                  setMode("receipt");
                  setError("");
                }}
              >
                With a receipt
              </Button>
              <Button
                size="sm"
                role="radio"
                aria-checked={mode === "none"}
                variant={mode === "none" ? "default" : "outline"}
                onClick={() => {
                  setMode("none");
                  setError("");
                }}
              >
                No receipt
              </Button>
            </div>

            {mode === "receipt" ? (
              <div className="space-y-3">
                <label className="block text-sm">
                  Receipt number
                  <div className="flex gap-2">
                    <Input
                      autoFocus
                      placeholder="S-001001"
                      maxLength={20}
                      value={receiptNo}
                      onChange={(e) => setReceiptNo(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void findSale();
                        }
                      }}
                    />
                    <Button variant="outline" disabled={busy || !receiptNo.trim()} onClick={() => void findSale()}>
                      Find
                    </Button>
                  </div>
                </label>

                {!sale && (
                  <div className="space-y-2">
                    <button
                      type="button"
                      className="text-sm underline underline-offset-2 text-muted-foreground hover:text-foreground"
                      onClick={() => setHelpOpen((o) => !o)}
                    >
                      {helpOpen ? "Hide receipt search" : "Can't read the receipt number? Search for the sale"}
                    </button>
                    {helpOpen && (
                      <div className="space-y-2 rounded-md border border-border p-3">
                        <p className="text-xs text-muted-foreground">
                          Type anything readable: part of the number (e.g. 104), the customer, a product, a SKU or the total. Sales from the last 14 days.
                        </p>
                        <div className="flex gap-2">
                          <Input
                            placeholder="e.g. 104 vetiver purse"
                            value={helpQuery}
                            onChange={(e) => setHelpQuery(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void searchSales();
                              }
                            }}
                          />
                          <Input
                            type="date"
                            aria-label="Sale date"
                            className="w-40"
                            value={helpDay}
                            onChange={(e) => setHelpDay(e.target.value)}
                          />
                          <Button variant="outline" disabled={busy} onClick={() => void searchSales()}>
                            <Search className="h-4 w-4" /> Search
                          </Button>
                        </div>
                        {matches && matches.length === 0 && (
                          <p className="text-sm text-muted-foreground">No matching sales in the last 14 days.</p>
                        )}
                        {matches && matches.length > 0 && (
                          <ul className="max-h-64 divide-y divide-border overflow-y-auto text-sm">
                            {matches.map((m) => (
                              <li key={m.receiptNo}>
                                <button
                                  type="button"
                                  className="w-full px-1 py-2 text-left hover:bg-muted"
                                  onClick={() => {
                                    setHelpOpen(false);
                                    setMatches(null);
                                    void findSale(m.receiptNo);
                                  }}
                                >
                                  <span className="flex justify-between gap-2 font-medium">
                                    <span>{m.receiptNo}</span>
                                    <span className="tabular-nums">
                                      {m.currency} {m.total.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                  </span>
                                  <span className="block text-xs text-muted-foreground">
                                    {new Date(m.createdAt).toLocaleString("en-GB")}
                                    {m.customerName ? ` · ${m.customerName}` : ""} · {m.staffName}
                                  </span>
                                  <span className="block truncate text-xs text-muted-foreground">{m.items}</span>
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {sale && (
                  <div className="space-y-2 rounded-md border border-border p-3 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">{sale.receiptNo}</span>
                      <span>{new Date(sale.createdAt).toLocaleString("en-GB")}</span>
                    </div>
                    <div className="flex justify-between font-medium">
                      <span>Sale total</span>
                      <span className="tabular-nums">{fmt(sale.total, sale.currency)}</span>
                    </div>
                    {sale.lines.map((line) => {
                      const left = line.quantity - (already[line.variantId] ?? 0);
                      return (
                        <div key={line.variantId} className="flex items-center justify-between gap-2 border-t border-border pt-2">
                          <div className="min-w-0">
                            <p className="truncate">{line.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {line.detail ? `${line.detail} · ` : ""}
                              {line.sku} · {left}
                              {line.unit === "metre" ? " m" : ""} left to return
                            </p>
                            {(requests[line.variantId] ?? 0) > left + 1e-9 && (
                              <p role="alert" className="text-xs text-destructive">
                                Only {left}{line.unit === "metre" ? " m" : ""} can be returned — the customer bought {line.quantity}{line.unit === "metre" ? " m" : ""}
                                {(already[line.variantId] ?? 0) > 0 ? ` and ${already[line.variantId]} already came back` : ""}.
                              </p>
                            )}
                          </div>
                          <Input
                            aria-label={`Quantity to return of ${line.name}`}
                            type="number"
                            min={0}
                            max={left}
                            step={line.unit === "metre" ? "0.1" : "1"}
                            defaultValue={0}
                            className="w-20 text-center"
                            disabled={busy || left <= 0}
                            aria-invalid={(requests[line.variantId] ?? 0) > left + 1e-9}
                            onChange={(e) => {
                              const quantity = Math.max(0, Number(e.target.value) || 0);
                              setRequests((prev) => ({ ...prev, [line.variantId]: quantity }));
                            }}
                          />
                        </div>
                      );
                    })}
                    {quote && "error" in quote && !sale.lines.some((l) => (requests[l.variantId] ?? 0) > l.quantity - (already[l.variantId] ?? 0) + 1e-9) && (
                      <p role="alert" className="border-t border-border pt-2 text-xs text-destructive">{quote.error}</p>
                    )}
                    {quote && !("error" in quote) && (
                      <div className="flex justify-between border-t border-border pt-2 font-medium">
                        <span>To refund</span>
                        <span className="tabular-nums">{fmt(quote.total, sale.currency)}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-md border border-border p-3 space-y-2">
                  <p className="text-sm font-medium">Items being returned</p>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Search a product"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void searchProducts();
                        }
                      }}
                    />
                    <Button variant="outline" disabled={busy} onClick={() => void searchProducts()}>
                      <Search />
                      Search
                    </Button>
                  </div>
                  {found.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">
                        {item.name}
                        {item.size ? ` · ${item.size}` : ""} · {item.sku}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setItems((prev) =>
                            prev.some((e) => e.item.id === item.id)
                              ? prev
                              : [...prev, { item, quantity: item.unit === "metre" ? 1 : 1 }],
                          );
                          setFound([]);
                        }}
                      >
                        Add
                      </Button>
                    </div>
                  ))}
                  {items.map((entry) => (
                    <div key={entry.item.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">{entry.item.name}</span>
                      <div className="flex items-center gap-1">
                        <Input
                          aria-label={`Quantity of ${entry.item.name}`}
                          type="number"
                          min={entry.item.unit === "metre" ? 0.1 : 1}
                          step={entry.item.unit === "metre" ? "0.1" : "1"}
                          defaultValue={entry.quantity}
                          className="w-16 text-center"
                          onBlur={(e) => {
                            const quantity = Math.max(0.01, Number(e.target.value));
                            setItems((prev) =>
                              prev.map((en) => (en.item.id === entry.item.id ? { ...en, quantity } : en)),
                            );
                          }}
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          aria-label={`Remove ${entry.item.name}`}
                          onClick={() => setItems((prev) => prev.filter((en) => en.item.id !== entry.item.id))}
                        >
                          <X className="size-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                <label className="block text-sm">
                  Amount to refund (LKR)
                  <Input
                    inputMode="decimal"
                    value={amount}
                    aria-invalid={Boolean(amountError)}
                    onChange={(e) => setAmount(sanitizeAmountInput(e.target.value))}
                    onBlur={() => setAmount((prev) => formatAmountInput(prev))}
                  />
                </label>
                {amountError ? (
                  <p role="alert" className="text-xs text-destructive">{amountError}</p>
                ) : items.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    The refund cannot be more than what these items cost at the till today
                    {tillValue !== null ? ` (${fmt(tillValue, "LKR")})` : ""}.
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2 rounded-md border border-border p-3">
              <p className="text-sm font-medium">Where the money goes</p>
              <div className="flex gap-2" role="radiogroup" aria-label="Refund destination">
                <Button
                  size="sm"
                  role="radio"
                  aria-checked={destination === "original"}
                  variant={destination === "original" ? "default" : "outline"}
                  onClick={() => setDestination("original")}
                >
                  Back the way they paid
                </Button>
                <Button
                  size="sm"
                  role="radio"
                  aria-checked={destination === "store_credit"}
                  variant={destination === "store_credit" ? "default" : "outline"}
                  onClick={() => setDestination("store_credit")}
                >
                  Store credit
                </Button>
              </div>
              {destination === "store_credit" && (
                <div className="space-y-2">
                  {customerId ? (
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <p className="min-w-0 break-words">For {customerName}</p>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => { setCustomerId(null); setCustomerName(""); }}>
                        Change customer
                      </Button>
                    </div>
                  ) : (
                    <>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Find a saved customer"
                      value={customerTerm}
                      onChange={(e) => setCustomerTerm(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void searchCustomer();
                        }
                      }}
                    />
                    <Button variant="outline" disabled={busy} onClick={() => void searchCustomer()}>
                      Find
                    </Button>
                  </div>
                  {customerList.map((c) => (
                    <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate">
                        {c.name} · credit {fmt(c.credit, "LKR")}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => {
                          setCustomerId(c.id);
                          setCustomerName(c.name);
                        }}
                      >
                        Choose
                      </Button>
                    </div>
                  ))}
                  <div className="space-y-2 border-t border-border pt-3">
                    <p className="text-sm font-medium">New customer</p>
                    <CustomerDetailsFields value={newCustomer} onChange={setNewCustomer} disabled={busy} showErrors={showCustomerErrors} />
                    <Button variant="outline" disabled={busy} onClick={() => void saveNewCustomer()}>
                      <UserPlus /> Save customer
                    </Button>
                  </div>
                    </>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-2 rounded-md border border-border p-3">
              <p className="text-sm font-medium">What happens to the items</p>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Restock choice">
                {(
                  [
                    ["sellable", "Back on the shelf"],
                    ["damaged", "Set aside as damaged"],
                    ["none", "Not put back"],
                  ] as [RestockChoice, string][]
                ).map(([value, label]) => (
                  <Button
                    key={value}
                    size="sm"
                    role="radio"
                    aria-checked={restock === value}
                    variant={restock === value ? "default" : "outline"}
                    onClick={() => setRestock(value)}
                  >
                    {label}
                  </Button>
                ))}
              </div>
            </div>

            <label className="block text-sm">
              Note (optional)
              <Input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
            </label>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button className="h-11 w-full" disabled={!ready} onClick={() => { if (mode === "none") { setError(""); setReviewing(true); } else { void submit(); } }}>
              {busy ? "Posting…" : "Post refund"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
