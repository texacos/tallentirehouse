import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  LockKeyhole,
  Search,
  ShoppingBag,
  Pause,
  Trash2,
  Plus,
  Minus,
  RefreshCw,
  Delete,
  Package,
  X,
  ChevronRight,
  AlertTriangle,
  Ticket,
  Undo2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useAuth } from "@/lib/auth";
import { useCategoryTree } from "@/lib/categories";
import { responsiveSources, type ResponsiveSources } from "@/lib/product-images";

/** Till tiles are small: offer only the small derivatives (never the 1200px original). */
function thumbSet(set: string): string {
  return set
    .split(", ")
    .filter((entry) => /\s(160|400)w$/.test(entry))
    .join(", ");
}

function thumbSrc(source: ResponsiveSources, fallback: string): string {
  const small = source ? thumbSet(source.jpeg).split(", ").pop()?.split(" ")[0] : undefined;
  return small || fallback;
}
import {
  tillBootstrap,
  unlockTill,
  lockTill,
  tillCatalog,
  scanTillCode,
  checkTillBasket,
  heldTillBaskets,
  holdTillBasket,
  removeHeldTillBasket,
} from "@/lib/till.functions";
import {
  basketSchema,
  discountSchema,
  TILL_IDLE_MS,
  tillPrice,
  tillAvailable,
  stockedTillItems,
  type BasketLine,
  type TillCurrency,
  type TillItem,
  type PriceRules,
  type TillDiscount,
} from "@/lib/till.types";
import { calculateTillBasket, priceTillLine } from "@/lib/till-discount";
import { TillPayment, TillReceipt } from "./TillPayment";
import { TillRefund } from "./TillRefund";
import { TillVoucher } from "./TillVoucher";
import { TillDayGate } from "./TillDay";
import { cashCurrenciesOf } from "@/lib/till.types";
import type { SaleReceipt } from "@/lib/till-sale";
const money = (n: number | null, currency: TillCurrency) =>
  n === null ? "—" : `${currency} ${n.toLocaleString("en-GB", { maximumFractionDigits: 2 })}`;
const description = (item: TillItem) => [item.size, item.colour].filter(Boolean).join(" · ");

export function TillScreen() {
  const { user, loading, signIn, isAdmin } = useAuth();
  const bootstrapFn = useServerFn(tillBootstrap),
    unlockFn = useServerFn(unlockTill),
    lockFn = useServerFn(lockTill),
    catalogFn = useServerFn(tillCatalog),
    scanFn = useServerFn(scanTillCode),
    checkFn = useServerFn(checkTillBasket),
    heldFn = useServerFn(heldTillBaskets),
    holdFn = useServerFn(holdTillBasket),
    removeFn = useServerFn(removeHeldTillBasket);
  const qc = useQueryClient(),
    tree = useCategoryTree();
  const [token, setToken] = useState<string | null>(null),
    [staffId, setStaffId] = useState(""),
    [pin, setPin] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(""),
    [password, setPassword] = useState("");
  const [search, setSearch] = useState(""),
    [debounced, setDebounced] = useState(""),
    [category, setCategory] = useState(""),
    [page, setPage] = useState(0),
    [currency, setCurrency] = useState<TillCurrency>("LKR");
  const [lines, setLines] = useState<BasketLine[]>([]),
    [basketItems, setBasketItems] = useState<TillItem[]>([]),
    [basketRules, setBasketRules] = useState<PriceRules | null>(null),
    [billDiscount, setBillDiscount] = useState<TillDiscount | null>(null);
  const [holdOpen, setHoldOpen] = useState(false),
    [heldOpen, setHeldOpen] = useState(false),
    [clearOpen, setClearOpen] = useState(false),
    [holdName, setHoldName] = useState("");
  const [payOpen, setPayOpen] = useState(false),
    [refundOpen, setRefundOpen] = useState(false),
    [voucherOpen, setVoucherOpen] = useState(false),
    [receipt, setReceipt] = useState<SaleReceipt | null>(null);
  const activity = useRef(Date.now()),
    lastTouch = useRef(Date.now()),
    restored = useRef<string | null>(null),
    actionBusy = useRef(false);
  const boot = useQuery({
    queryKey: ["till-bootstrap", user?.id],
    queryFn: () => bootstrapFn(),
    enabled: Boolean(user),
    retry: false,
  });
  const catalog = useQuery({
    queryKey: ["till-catalog", user?.id, token, debounced, category, page],
    queryFn: () =>
      token
        ? catalogFn({
            data: { token, search: debounced, categories: tree.resolve(category) ?? [], page },
          })
        : Promise.reject(new Error("Till locked")),
    enabled: Boolean(token),
    retry: false,
    // Keep showing the last results while the next category/search loads, and reuse
    // recent results so going back to a category is instant.
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  });
  const held = useQuery({
    queryKey: ["till-held", user?.id, token],
    queryFn: () => (token ? heldFn({ data: { token } }) : Promise.reject(new Error("Till locked"))),
    enabled: Boolean(token && heldOpen),
    retry: false,
  });
  const searchRef = useRef<HTMLInputElement>(null);
  const rules = basketRules ?? catalog.data?.rules ?? boot.data?.rules;
  const lock = useCallback(() => {
    if (token) void lockFn({ data: { token } }).catch(() => {});
    setToken(null);
    setPin("");
    setError("");
    setHeldOpen(false);
    setHoldOpen(false);
    setClearOpen(false);
    qc.removeQueries({ queryKey: ["till-catalog"] });
    qc.removeQueries({ queryKey: ["till-held"] });
  }, [token, lockFn, qc]);
  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(0);
    }, 200);
    return () => clearTimeout(t);
  }, [search]);
  useEffect(() => {
    if (!user) {
      setToken(null);
      setLines([]);
      setBasketItems([]);
      setBillDiscount(null);
      restored.current = null;
      return;
    }
    if (restored.current !== user.id) {
      try {
        const stored = localStorage.getItem(`till-basket:${user.id}`);
        if (stored) {
          const raw: unknown = JSON.parse(stored);
          const legacy = basketSchema.safeParse(raw);
          if (legacy.success) {
            setLines(legacy.data);
          } else if (raw && typeof raw === "object") {
            const state = raw as { lines?: unknown; billDiscount?: unknown };
            const parsed = basketSchema.safeParse(state.lines);
            const discount = discountSchema.nullable().safeParse(state.billDiscount ?? null);
            if (parsed.success) setLines(parsed.data);
            if (discount.success) setBillDiscount(discount.data);
          }
        }
      } catch {}
      restored.current = user.id;
    }
  }, [user]);
  useEffect(() => {
    if (user && restored.current === user.id) {
      try {
        if (lines.length) {
          localStorage.setItem(`till-basket:${user.id}`, JSON.stringify({ lines, billDiscount }));
        } else {
          localStorage.removeItem(`till-basket:${user.id}`);
        }
      } catch {}
    }
  }, [lines, billDiscount, user]);
  useEffect(() => {
    if (!token) return;
    activity.current = Date.now();
    lastTouch.current = Date.now();
    const touch = () => {
      const now = Date.now();
      if (now - activity.current >= TILL_IDLE_MS) {
        lock();
        return;
      }
      activity.current = now;
      if (now - lastTouch.current > 30000) {
        lastTouch.current = now;
        void catalogFn({ data: { token, search: "", categories: [], page: 0 } }).catch(() =>
          lock(),
        );
      }
    };
    const interval = setInterval(() => {
      if (Date.now() - activity.current >= TILL_IDLE_MS) lock();
    }, 1000);
    window.addEventListener("pointerdown", touch);
    window.addEventListener("keydown", touch);
    return () => {
      clearInterval(interval);
      window.removeEventListener("pointerdown", touch);
      window.removeEventListener("keydown", touch);
    };
  }, [token, lock, catalogFn]);
  useEffect(() => {
    if (catalog.isError) {
      setError(catalog.error.message);
      if (/locked|access/i.test(catalog.error.message)) lock();
    }
  }, [catalog.isError, catalog.error, lock]);
  const report = (e: unknown) => {
    const message = e instanceof Error ? e.message : "Please try again.";
    toast.error(message);
    if (/locked|access/i.test(message)) lock();
  };
  async function unlock() {
    if (!boot.data || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await unlockFn({ data: { staffId, pin, registerId: boot.data.register.id } });
      setPin("");
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setToken(result.token);
      activity.current = Date.now();
      if (lines.length) {
        try {
          const res = await checkFn({ data: { token: result.token, lines } });
          setBasketItems(res.items);
          setBasketRules(res.rules);
        } catch (e) {
          setLines([]);
          setBasketItems([]);
          setBillDiscount(null);
          report(e);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not unlock the till.");
    } finally {
      setBusy(false);
    }
  }
  async function changeQuantity(item: TillItem, quantity: number) {
    if (!token || actionBusy.current) return;
    if (quantity <= 0) {
      const next = lines.filter((l) => l.variantId !== item.id);
      setLines(next);
      if (!next.length) setBillDiscount(null);
      return;
    }
    const next = lines.some((l) => l.variantId === item.id)
      ? lines.map((l) => (l.variantId === item.id ? { ...l, quantity } : l))
      : [...lines, { variantId: item.id, quantity }];
    actionBusy.current = true;
    setBusy(true);
    try {
      const result = await checkFn({ data: { token, lines: next } });
      setLines(next);
      setBasketItems(result.items);
      setBasketRules(result.rules);
      activity.current = Date.now();
    } catch (e) {
      report(e);
    } finally {
      actionBusy.current = false;
      setBusy(false);
    }
  }
  const [scanError, setScanError] = useState<string | null>(null);
  async function scan(code: string) {
    if (!token || actionBusy.current || !code.trim()) return;
    try {
      const result = await scanFn({ data: { token, code } });
      if ("error" in result) {
        setScanError(result.error);
        searchRef.current?.select();
        return;
      }
      const item = result.item;
      const inBasket = lines.find((l) => l.variantId === item.id)?.quantity ?? 0;
      if (inBasket + 1 > tillAvailable(item)) {
        setScanError(
          inBasket > 0
            ? `${item.name}: no more stock at the Shop. All ${tillAvailable(item)} are already in the basket.`
            : `${item.name} is out of stock at the Shop.`,
        );
        searchRef.current?.select();
        return;
      }
      setScanError(null);
      setSearch("");
      setDebounced("");
      await changeQuantity(item, inBasket + 1);
      searchRef.current?.focus();
    } catch (e) {
      report(e);
    }
  }
  function changeLineDiscount(variantId: string, discount: TillDiscount | null) {
    setLines((prev) =>
      prev.map((line) => (line.variantId === variantId ? { ...line, discount } : line)),
    );
    activity.current = Date.now();
  }
  const clear = () => {
    setLines([]);
    setBasketItems([]);
    setBillDiscount(null);
    setClearOpen(false);
  };
  async function hold() {
    if (!token) return;
    setBusy(true);
    try {
      await holdFn({ data: { token, lines, name: holdName, billDiscount } });
      clear();
      setHoldOpen(false);
      setHoldName("");
      toast.success("Basket held");
      void qc.invalidateQueries({ queryKey: ["till-held"] });
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  async function resume(id: string, raw: unknown, rawBillDiscount: unknown) {
    if (!token) return;
    if (lines.length) {
      toast.error("Hold or clear the current basket first.");
      return;
    }
    setBusy(true);
    try {
      const saved = basketSchema.parse(raw);
      const result = await checkFn({ data: { token, lines: saved } });
      await removeFn({ data: { token, id } });
      const discount = discountSchema.nullable().safeParse(rawBillDiscount ?? null);
      setLines(saved);
      setBasketItems(result.items);
      setBasketRules(result.rules);
      setBillDiscount(discount.success ? discount.data : null);
      setHeldOpen(false);
      void qc.invalidateQueries({ queryKey: ["till-held"] });
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <div className="grid min-h-screen place-items-center">Loading till…</div>;
  if (!user)
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <form
          className="w-full max-w-sm space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await signIn(email, password);
            } catch {
              setError("Could not sign in. Check your email and password.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <p className="text-sm text-muted-foreground">Tallentire House · Galle Fort</p>
          <h1 className="text-4xl">Shop till</h1>
          <label className="block text-sm">
            Email
            <Input
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            Password
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && (
            <p role="alert" className="text-destructive">
              {error}
            </p>
          )}
          <Button className="w-full" disabled={busy}>
            Sign in
          </Button>
          <Button asChild variant="link">
            <Link to="/login">Forgot password / account sign-in</Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/">Back to the website</Link>
          </Button>
        </form>
      </div>
    );
  if (!token)
    return (
      <div className="flex min-h-screen flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-border p-5">
          <Button asChild variant="ghost">
            <Link to="/">
              <ArrowLeft />
              Website
            </Link>
          </Button>
          <span className="text-sm text-muted-foreground">SHOP · Galle Fort</span>
        </header>
        <div className="grid flex-1 place-items-center p-6">
          <div className="w-full max-w-sm space-y-5">
            <div className="flex items-center gap-3">
              <LockKeyhole className="size-7 text-accent" />
              <div>
                <p className="text-sm text-muted-foreground">Tallentire House</p>
                <h1 className="text-4xl">Shop till</h1>
              </div>
            </div>
            {boot.isPending ? (
              <p>Loading staff…</p>
            ) : boot.isError ? (
              <p role="alert" className="text-destructive">
                {boot.error.message}
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void unlock();
                }}
                className="space-y-4"
              >
                <label className="block text-sm">
                  Staff member
                  <select
                    aria-label="Staff member"
                    className="mt-2 h-11 w-full rounded-md border border-input bg-background px-3"
                    value={staffId}
                    onChange={(e) => {
                      setStaffId(e.target.value);
                      setPin("");
                      setError("");
                    }}
                  >
                    <option value="">Select staff member</option>
                    {boot.data?.staff.map((s) => (
                      <option key={s.id} value={s.id} disabled={!s.hasPin}>
                        {s.name}
                        {s.hasPin ? "" : " — PIN not set"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  Till PIN
                  <Input
                    aria-label="Till PIN"
                    className="mt-2 h-12 text-center text-2xl"
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={6}
                    value={pin}
                    onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                  />
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => (
                    <Button
                      key={n}
                      type="button"
                      variant="outline"
                      className="h-12 text-lg"
                      disabled={busy}
                      onClick={() => setPin((p) => (p + n).slice(0, 6))}
                    >
                      {n}
                    </Button>
                  ))}
                  <Button type="button" variant="ghost" onClick={() => setPin("")}>
                    Clear
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="h-12 text-lg"
                    onClick={() => setPin((p) => (p + "0").slice(0, 6))}
                  >
                    0
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-12"
                    aria-label="Delete last PIN digit"
                    onClick={() => setPin((p) => p.slice(0, -1))}
                  >
                    <Delete />
                  </Button>
                </div>
                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}
                <Button className="h-12 w-full" disabled={busy || !staffId || pin.length < 4}>
                  <LockKeyhole />
                  {busy ? "Unlocking…" : "Unlock till"}
                </Button>
              </form>
            )}
            {isAdmin && (
              <Button asChild variant="link" className="px-0">
                <Link to="/admin/staff">Manage staff & till PINs</Link>
              </Button>
            )}
            {lines.length > 0 && (
              <p className="text-sm text-muted-foreground">
                Current basket saved · {lines.length} lines
              </p>
            )}
          </div>
        </div>
      </div>
    );
  const summary = (c: TillCurrency) =>
    rules ? calculateTillBasket(lines, basketItems, c, rules, billDiscount) : null;
  const total = (c: TillCurrency) => summary(c)?.total ?? null;
  const billAmountCurrency = billDiscount?.type === "amount" ? billDiscount.currency : currency;
  const billAmountMax = summary(billAmountCurrency)?.subtotal ?? null;
  const visibleSummary = summary(currency);
  const lkrSummary = summary("LKR");
  const visibleItems = stockedTillItems(catalog.data?.items ?? []);
  // Category path from top group down to the selected category.
  const trail: string[] = [];
  for (let s = category; s; s = tree.getCategory(s)?.parent ?? "") trail.unshift(s);
  const topGroup = trail[0] ?? "";
  const childrenOf = (slug: string) => tree.categories.filter((c) => c.parent === slug);
  // Show the next level down; at a leaf, keep its siblings so staff can switch.
  const own = category ? childrenOf(category) : [];
  const children = own.length > 0 || trail.length < 2 ? own : childrenOf(trail[trail.length - 2]!);
  return (
    <TillDayGate
      currencies={cashCurrenciesOf(rules)}
      token={token}
      staff={(boot.data?.staff ?? []).map((s) => ({ id: s.id, name: s.name, hasPin: s.hasPin }))}
    >
      {(openDayPanel) => (
        <div className="flex min-h-screen flex-col bg-background [letter-spacing:0] md:h-screen md:overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-5 py-4">
            <div className="flex items-center gap-4">
              <Button asChild variant="ghost" size="icon" title="Return to website">
                <Link to="/">
                  <ArrowLeft />
                </Link>
              </Button>
              <div>
                <h1 className="text-2xl">Tallentire House</h1>
                <p className="text-xs text-muted-foreground">Shop till · Galle Fort</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm">
                {catalog.data?.staffName ?? boot.data?.staff.find((s) => s.id === staffId)?.name}
              </span>
              <Button variant="outline" onClick={openDayPanel}>
                Day
              </Button>
              <Button variant="outline" onClick={() => setVoucherOpen(true)}>
                <Ticket />
                Voucher
              </Button>
              <Button variant="outline" onClick={() => setRefundOpen(true)}>
                <Undo2 />
                Refund
              </Button>
              <Button variant="outline" onClick={() => setHeldOpen(true)}>
                <Pause />
                Held baskets
              </Button>
              <Button variant="outline" onClick={lock}>
                <LockKeyhole />
                Lock
              </Button>
            </div>
          </header>
          <div className="grid flex-1 md:min-h-0 md:grid-cols-[minmax(0,1fr)_330px] xl:grid-cols-[minmax(0,1fr)_390px]">
            <section className="min-w-0 p-5 md:overflow-y-auto md:p-6">
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative min-w-48 flex-1">
                  <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
                  <Input
                    ref={searchRef}
                    aria-label="Find a product"
                    placeholder="Product name, SKU or barcode"
                    className="h-11 pl-10 pr-10"
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setScanError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void scan(search);
                      }
                    }}
                  />
                  {search && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Clear search"
                      title="Clear search"
                      className="absolute right-1.5 top-1.5 size-8 text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setSearch("");
                        setScanError(null);
                        searchRef.current?.focus();
                      }}
                    >
                      <X className="size-4" />
                    </Button>
                  )}
                </div>
                <div
                  className="flex rounded-md border border-border p-1"
                  role="group"
                  aria-label="Display currency"
                >
                  {(["LKR", "USD", "EUR"] as const).map((c) => (
                    <Button
                      key={c}
                      size="sm"
                      variant={currency === c ? "secondary" : "ghost"}
                      aria-pressed={currency === c}
                      disabled={c === "EUR" && !rules?.eur}
                      onClick={() => setCurrency(c)}
                    >
                      {c}
                    </Button>
                  ))}
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  title="Refresh products and rates"
                  onClick={() => {
                    setBasketRules(null);
                    void catalog.refetch();
                  }}
                >
                  <RefreshCw className={catalog.isFetching ? "animate-spin" : ""} />
                </Button>
              </div>
              {scanError && (
                <p
                  role="alert"
                  className="mt-3 flex items-center gap-3 rounded-md border-2 border-destructive bg-destructive px-4 py-3 text-base font-semibold text-destructive-foreground shadow-md"
                >
                  <AlertTriangle className="size-5 shrink-0" />
                  <span className="min-w-0 flex-1">{scanError}</span>
                  <button
                    type="button"
                    aria-label="Dismiss"
                    className="shrink-0 rounded p-1 hover:bg-black/10"
                    onClick={() => setScanError(null)}
                  >
                    <X className="size-4" />
                  </button>
                </p>
              )}
              {rules && !rules.lkr && (
                <p role="alert" className="mt-4 text-destructive">
                  No USD/LKR rate saved. Refresh it in Currencies.
                </p>
              )}
              {rules && !rules.eur && (
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  EUR rate not set.
                  {isAdmin && (
                    <Button asChild variant="link" size="sm">
                      <Link to="/admin/currencies">Currencies</Link>
                    </Button>
                  )}
                </div>
              )}
              <nav className="mt-5 flex flex-wrap gap-2" aria-label="Till categories">
                <Button
                  variant={!category ? "default" : "outline"}
                  onClick={() => {
                    setCategory("");
                    setPage(0);
                  }}
                >
                  All products
                </Button>
                {tree.groups.map((g) => (
                  <Button
                    key={g.slug}
                    variant={topGroup === g.slug ? "secondary" : "outline"}
                    onClick={() => {
                      setCategory(g.slug);
                      setPage(0);
                    }}
                  >
                    {g.label}
                  </Button>
                ))}
              </nav>
              {trail.length > 0 && (
                <nav
                  aria-label="Category breadcrumb"
                  className="mt-3 flex flex-wrap items-center gap-1 text-sm"
                >
                  <button
                    type="button"
                    className="rounded px-1.5 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                    onClick={() => {
                      setCategory("");
                      setPage(0);
                    }}
                  >
                    All products
                  </button>
                  {trail.map((slug, i) => (
                    <span key={slug} className="flex items-center gap-1">
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
                      {i === trail.length - 1 ? (
                        <span aria-current="page" className="px-1.5 py-0.5 font-medium">
                          {tree.label(slug)}
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="rounded px-1.5 py-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                          onClick={() => {
                            setCategory(slug);
                            setPage(0);
                          }}
                        >
                          {tree.label(slug)}
                        </button>
                      )}
                    </span>
                  ))}
                </nav>
              )}
              {children.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {children.map((c) => (
                    <Button
                      key={c.slug}
                      size="sm"
                      variant={category === c.slug ? "secondary" : "ghost"}
                      onClick={() => {
                        setCategory(c.slug);
                        setPage(0);
                      }}
                    >
                      {c.label}
                    </Button>
                  ))}
                </div>
              )}
              <div className="my-5 flex items-center justify-between text-sm">
                <span>
                  {category ? tree.label(category) : "All products"}{" "}
                  <span className="text-muted-foreground">
                    ·{" "}
                    {catalog.isPending || catalog.isPlaceholderData
                      ? "…"
                      : `${visibleItems.length} product${visibleItems.length === 1 ? "" : "s"} found`}
                    {(catalog.data?.total ?? 0) > 60 ? " on this page" : ""}
                  </span>
                </span>
                <span className="text-muted-foreground">Shop stock</span>
              </div>
              {catalog.isError ? (
                <p role="alert" className="text-destructive">
                  {catalog.error.message}
                </p>
              ) : catalog.isPending ? (
                <p>Loading products…</p>
              ) : !visibleItems.length ? (
                <div className="py-20 text-center text-muted-foreground">
                  <Package className="mx-auto mb-3 size-8" />
                  No products found
                </div>
              ) : (
                <div
                  className={`grid grid-cols-2 gap-3 transition-opacity sm:grid-cols-3 xl:grid-cols-4 xl:gap-4 ${catalog.isPlaceholderData ? "opacity-50" : ""}`}
                >
                  {visibleItems.map((item) => {
                    const source = item.image ? responsiveSources(item.image) : null;
                    const price = rules ? tillPrice(item.usd, currency, rules) : null;
                    return (
                      <Button
                        key={item.id}
                        variant="outline"
                        aria-label={`Add ${item.name} ${description(item)}`.trim()}
                        disabled={busy || tillAvailable(item) <= 0 || price === null}
                        onClick={() =>
                          void changeQuantity(
                            item,
                            (lines.find((l) => l.variantId === item.id)?.quantity ?? 0) + 1,
                          )
                        }
                        className="h-auto min-w-0 flex-col items-stretch justify-start overflow-hidden whitespace-normal p-0 text-left shadow-none disabled:opacity-70"
                      >
                        <div className="aspect-square w-full overflow-hidden bg-muted">
                          {item.image ? (
                            <picture className="block h-full w-full">
                              {source?.webp ? (
                                <source
                                  type="image/webp"
                                  srcSet={thumbSet(source.webp)}
                                  sizes="210px"
                                />
                              ) : null}
                              <img
                                src={thumbSrc(source, item.image)}
                                srcSet={source ? thumbSet(source.jpeg) : undefined}
                                sizes="210px"
                                className="h-full w-full object-cover"
                                alt={item.name}
                                loading="lazy"
                                decoding="async"
                              />
                            </picture>
                          ) : (
                            <Package className="m-auto h-full w-10 text-muted-foreground" />
                          )}
                        </div>
                        <div className="flex w-full flex-1 flex-col gap-1 p-3">
                          <span className="min-h-10 line-clamp-2 text-sm font-medium break-words">
                            {item.name}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {description(item) || "Standard"} · {item.sku}
                          </span>
                          <span className="mt-2 text-base font-medium tabular-nums">
                            {money(price, currency)}
                            {item.unit === "metre" ? "/m" : ""}
                          </span>
                          <span
                            className={
                              tillAvailable(item) > 0
                                ? "text-xs text-muted-foreground"
                                : "text-xs text-destructive"
                            }
                          >
                            {item.shop > 0
                              ? `${item.shop}${item.unit === "metre" ? " m" : ""} at Shop`
                              : "Out of stock at Shop"}
                          </span>
                        </div>
                      </Button>
                    );
                  })}
                </div>
              )}
              {(catalog.data?.total ?? 0) > 60 && (
                <div className="mt-6 flex items-center justify-between">
                  <Button
                    variant="outline"
                    disabled={page === 0}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Previous
                  </Button>
                  <span className="text-sm">
                    Page {page + 1} of {Math.ceil((catalog.data?.total ?? 0) / 60)}
                  </span>
                  <Button
                    variant="outline"
                    disabled={(page + 1) * 60 >= (catalog.data?.total ?? 0)}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </Button>
                </div>
              )}
            </section>
            <aside className="flex min-w-0 flex-col border-t border-border bg-card md:min-h-0 md:border-l md:border-t-0">
              <div className="flex items-center justify-between border-b border-border p-5">
                <h2 className="text-2xl">
                  Current basket{" "}
                  <span className="font-sans text-sm text-muted-foreground">({lines.length})</span>
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  title="Clear basket"
                  disabled={!lines.length || busy}
                  onClick={() => setClearOpen(true)}
                >
                  <Trash2 />
                </Button>
              </div>
              <div className="flex-1 space-y-3 p-5 md:min-h-0 md:overflow-y-auto">
                {!lines.length ? (
                  <div className="py-20 text-center text-muted-foreground">
                    <ShoppingBag className="mx-auto mb-3 size-8" />
                    <p>Basket empty</p>
                  </div>
                ) : (
                  lines.map((line) => {
                    const item = basketItems.find((i) => i.id === line.variantId);
                    if (!item) return null;
                    const linePrice = rules ? priceTillLine(item, line, currency, rules) : null;
                    const amountCurrency =
                      line.discount?.type === "amount" ? line.discount.currency : currency;
                    const amountMax = rules
                      ? tillPrice(item.usd * line.quantity, amountCurrency, rules)
                      : null;
                    return (
                      <div key={line.variantId} className="border-b border-border pb-2.5">
                        <div className="flex justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-medium break-words">{item.name}</p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {description(item)} · {item.sku}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove ${item.name}`}
                            disabled={busy}
                            onClick={() => void changeQuantity(item, 0)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <Button
                              variant="outline"
                              size="icon"
                              aria-label={`Decrease ${item.name}`}
                              disabled={busy}
                              onClick={() =>
                                void changeQuantity(
                                  item,
                                  Math.max(
                                    0,
                                    Math.round(
                                      (line.quantity - (item.unit === "metre" ? 0.1 : 1)) * 100,
                                    ) / 100,
                                  ),
                                )
                              }
                            >
                              <Minus />
                            </Button>
                            <Input
                              key={`${line.variantId}:${line.quantity}`}
                              aria-label={`Quantity ${item.name}`}
                              type="number"
                              min={item.unit === "metre" ? "0.1" : "1"}
                              step={item.unit === "metre" ? "0.1" : "1"}
                              defaultValue={line.quantity}
                              className="w-16 text-center"
                              disabled={busy}
                              onBlur={(e) => {
                                const quantity = Number(e.target.value);
                                e.target.value = String(line.quantity);
                                if (quantity !== line.quantity) void changeQuantity(item, quantity);
                              }}
                            />
                            {item.unit === "metre" && <span className="text-xs">m</span>}
                            <Button
                              variant="outline"
                              size="icon"
                              aria-label={`Increase ${item.name}`}
                              disabled={busy}
                              onClick={() =>
                                void changeQuantity(
                                  item,
                                  Math.round(
                                    (line.quantity + (item.unit === "metre" ? 0.1 : 1)) * 100,
                                  ) / 100,
                                )
                              }
                            >
                              <Plus />
                            </Button>
                          </div>
                          <div className="text-right">
                            {linePrice && linePrice.discountTotal > 0 && (
                              <p className="text-xs text-muted-foreground line-through tabular-nums">
                                {money(linePrice.grossTotal, currency)}
                              </p>
                            )}
                            <span className="text-sm font-medium tabular-nums">
                              {money(linePrice?.lineTotal ?? null, currency)}
                            </span>
                            {linePrice && linePrice.discountTotal > 0 && (
                              <p className="text-[11px] font-medium text-accent tabular-nums">
                                −{money(linePrice.discountTotal, currency)}
                              </p>
                            )}
                          </div>
                        </div>
                        <div className="mt-1.5 flex items-center gap-1 rounded-md bg-muted/50 px-1.5 py-1">
                          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                            Disc
                          </span>
                          {[5, 10, 20].map((percent) => (
                            <Button
                              key={percent}
                              type="button"
                              size="sm"
                              variant={
                                line.discount?.type === "percent" && line.discount.value === percent
                                  ? "secondary"
                                  : "outline"
                              }
                              className="h-6 min-w-9 px-1 text-[11px]"
                              aria-label={`${percent}% discount ${item.name}`}
                              aria-pressed={
                                line.discount?.type === "percent" && line.discount.value === percent
                              }
                              onClick={() =>
                                changeLineDiscount(line.variantId, {
                                  type: "percent",
                                  value: percent,
                                })
                              }
                            >
                              {percent}%
                            </Button>
                          ))}
                          <Input
                            aria-label={`Discount amount ${item.name}`}
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max={amountMax ?? undefined}
                            step="0.01"
                            placeholder="Amt"
                            className="h-6 w-16 px-1.5 text-[11px]"
                            value={line.discount?.type === "amount" ? line.discount.value : ""}
                            onChange={(e) => {
                              if (e.target.value === "") {
                                changeLineDiscount(line.variantId, null);
                                return;
                              }
                              const value = Number(e.target.value);
                              if (!Number.isFinite(value) || value < 0) return;
                              changeLineDiscount(
                                line.variantId,
                                value === 0
                                  ? null
                                  : {
                                      type: "amount",
                                      value: Math.min(value, amountMax ?? value),
                                      currency: amountCurrency,
                                    },
                              );
                            }}
                          />
                          <span className="text-[10px] text-muted-foreground">
                            {amountCurrency}
                          </span>
                          {line.discount && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="ml-auto size-6"
                              aria-label={`Clear discount ${item.name}`}
                              onClick={() => changeLineDiscount(line.variantId, null)}
                            >
                              <X className="size-3" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
              <div className="space-y-4 border-t border-border p-5">
                {lines.length > 0 && (
                  <div className="flex items-center gap-1 rounded-md bg-muted/50 px-1.5 py-1">
                    <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                      Bill
                    </span>
                    {[5, 10, 20].map((percent) => (
                      <Button
                        key={percent}
                        type="button"
                        size="sm"
                        variant={
                          billDiscount?.type === "percent" && billDiscount.value === percent
                            ? "secondary"
                            : "outline"
                        }
                        className="h-6 min-w-9 px-1 text-[11px]"
                        aria-label={`${percent}% discount on bill`}
                        aria-pressed={
                          billDiscount?.type === "percent" && billDiscount.value === percent
                        }
                        onClick={() => setBillDiscount({ type: "percent", value: percent })}
                      >
                        {percent}%
                      </Button>
                    ))}
                    <Input
                      aria-label="Discount amount on bill"
                      type="number"
                      inputMode="decimal"
                      min="0"
                      max={billAmountMax ?? undefined}
                      step="0.01"
                      placeholder="Amt"
                      className="h-6 w-16 px-1.5 text-[11px]"
                      value={billDiscount?.type === "amount" ? billDiscount.value : ""}
                      onChange={(e) => {
                        if (e.target.value === "") {
                          setBillDiscount(null);
                          return;
                        }
                        const value = Number(e.target.value);
                        if (!Number.isFinite(value) || value < 0) return;
                        setBillDiscount(
                          value === 0
                            ? null
                            : {
                                type: "amount",
                                value: Math.min(value, billAmountMax ?? value),
                                currency: billAmountCurrency,
                              },
                        );
                      }}
                    />
                    <span className="text-[10px] text-muted-foreground">{billAmountCurrency}</span>
                    {visibleSummary && visibleSummary.basketDiscountTotal > 0 && (
                      <span className="ml-auto text-[11px] font-medium text-accent tabular-nums">
                        −{money(visibleSummary.basketDiscountTotal, currency)}
                      </span>
                    )}
                    {billDiscount && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-6"
                        aria-label="Clear bill discount"
                        onClick={() => setBillDiscount(null)}
                      >
                        <X className="size-3" />
                      </Button>
                    )}
                  </div>
                )}
                {lkrSummary && lkrSummary.discountTotal > 0 && (
                  <div className="space-y-1 text-xs text-muted-foreground">
                    <div className="flex justify-between gap-2">
                      <span>Before discounts</span>
                      <span className="tabular-nums">{money(lkrSummary.grossTotal, "LKR")}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Total discounts</span>
                      <span className="tabular-nums">
                        −{money(lkrSummary.discountTotal, "LKR")}
                      </span>
                    </div>
                  </div>
                )}
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-bold">Basket total</span>
                  <span className="text-2xl font-bold tabular-nums">
                    {money(total("LKR"), "LKR")}
                  </span>
                </div>
                <div className="flex flex-wrap justify-end gap-3 text-xs text-muted-foreground">
                  <span>{money(total("USD"), "USD")}</span>
                  <span>{money(total("EUR"), "EUR")}</span>
                </div>
                <Button
                  className="h-12 w-full"
                  disabled={!lines.length || busy || total("LKR") === null}
                  onClick={() => setPayOpen(true)}
                >
                  Take payment
                </Button>
                <Button
                  variant="outline"
                  className="h-11 w-full"
                  disabled={!lines.length || busy}
                  onClick={() => setHoldOpen(true)}
                >
                  <Pause />
                  Hold basket
                </Button>
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Unpaid · stock not reserved</span>
                  <span>Shop stock deducted on payment</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  USD/LKR · {rules?.lkr?.toFixed(4) ?? "—"} · {rules?.lkrDate ?? "No rate"}
                  {rules?.eur ? ` · USD/EUR ${rules.eur.toFixed(4)} · ${rules.eurDate}` : ""}
                </p>
              </div>
            </aside>
          </div>
          <TillPayment
            open={payOpen}
            onOpenChange={setPayOpen}
            token={token}
            lines={lines}
            summary={summary}
            billDiscount={billDiscount}
            rules={rules}
            onPaid={(r) => {
              setPayOpen(false);
              setReceipt(r);
              setLines([]);
              setBasketItems([]);
              setBillDiscount(null);
              void qc.invalidateQueries({ queryKey: ["till-catalog"] });
            }}
          />
          <TillReceipt receipt={receipt} onClose={() => setReceipt(null)} />
          <TillRefund
            open={refundOpen}
            onOpenChange={setRefundOpen}
            token={token}
            staff={(boot.data?.staff ?? []).map((s) => ({
              id: s.id,
              name: s.name,
              hasPin: s.hasPin,
            }))}
            rules={rules ?? null}
          />
          <TillVoucher
            open={voucherOpen}
            onOpenChange={setVoucherOpen}
            token={token}
            rules={rules ?? null}
          />
          <Dialog open={holdOpen} onOpenChange={setHoldOpen}>
            <DialogContent>
              <DialogTitle>Hold basket</DialogTitle>
              <DialogDescription>
                {lines.length} product lines · {money(total("LKR"), "LKR")}
              </DialogDescription>
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void hold();
                }}
              >
                <label className="text-sm">
                  Basket name
                  <Input
                    autoFocus
                    required
                    maxLength={80}
                    placeholder="Customer or reference"
                    value={holdName}
                    onChange={(e) => setHoldName(e.target.value)}
                  />
                </label>
                <Button className="w-full" disabled={busy || !holdName.trim()}>
                  Hold basket
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={heldOpen} onOpenChange={setHeldOpen}>
            <DialogContent className="max-h-[80vh] overflow-y-auto">
              <DialogTitle>Held baskets</DialogTitle>
              <DialogDescription>Shop till</DialogDescription>
              {held.isPending ? (
                <p>Loading…</p>
              ) : held.isError ? (
                <p role="alert">{held.error.message}</p>
              ) : !held.data?.length ? (
                <p className="text-muted-foreground">No held baskets</p>
              ) : (
                held.data.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-3 border-b border-border py-3"
                  >
                    <div className="min-w-0">
                      <p className="break-words text-sm font-medium">{b.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(b.created_at).toLocaleString("en-GB")}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        variant="outline"
                        disabled={busy}
                        onClick={() => void resume(b.id, b.lines, b.bill_discount)}
                      >
                        Resume
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete held basket ${b.name}`}
                        disabled={busy}
                        onClick={async () => {
                          if (!token) return;
                          try {
                            await removeFn({ data: { token, id: b.id } });
                            void held.refetch();
                          } catch (e) {
                            report(e);
                          }
                        }}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </DialogContent>
          </Dialog>
          <Dialog open={clearOpen} onOpenChange={setClearOpen}>
            <DialogContent>
              <DialogTitle>Clear the current basket?</DialogTitle>
              <DialogDescription>{lines.length} product lines will be removed.</DialogDescription>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setClearOpen(false)}>
                  Cancel
                </Button>
                <Button variant="destructive" onClick={clear}>
                  Clear basket
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </TillDayGate>
  );
}
