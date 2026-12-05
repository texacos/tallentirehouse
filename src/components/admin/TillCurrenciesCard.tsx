import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  addTillCurrency, listTillCurrencies, refreshTillCurrencyRates, saveTillCurrencyRate, setTillCurrencyActive,
} from "@/lib/till-currency.functions";

const KEY = ["till-currencies"];

/** Cash currencies the Shop till accepts, with their USD rate. Rounding lives in the card below. */
export function TillCurrenciesCard() {
  const list = useServerFn(listTillCurrencies), add = useServerFn(addTillCurrency), toggle = useServerFn(setTillCurrencyActive);
  const saveRate = useServerFn(saveTillCurrencyRate), refresh = useServerFn(refreshTillCurrencyRates);
  const qc = useQueryClient();
  const q = useQuery({ queryKey: KEY, queryFn: () => list() });
  const [code, setCode] = useState(""), [name, setName] = useState("");
  const [rates, setRates] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const done = async () => {
    await qc.invalidateQueries({ queryKey: KEY });
    void qc.invalidateQueries({ queryKey: ["currency-rounding"] });
    void qc.invalidateQueries({ queryKey: ["till-catalog"] });
  };
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try { await fn(); toast.success(ok); await done(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not save"); }
    finally { setBusy(false); }
  };
  const rows = q.data ?? [];

  return (
    <section className="mt-10 rounded-md border border-border">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 border-b border-border p-4">
        <div className="min-w-0">
          <h2 className="font-display text-xl">Till cash currencies</h2>
          <p className="mt-1 text-sm text-muted-foreground">Currencies the Shop till accepts as cash. Change is always given in LKR. A currency without a rate can't be chosen at the till.</p>
        </div>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => run(async () => {
          const r = await refresh();
          if (!r.ok) throw new Error(r.error);
          if (r.missing.length) toast.message(`No ECB rate for ${r.missing.join(", ")}. Enter it manually.`);
        }, "Rates refreshed from the ECB")}>
          <RefreshCw /> Refresh ECB rates
        </Button>
      </div>
      {q.isLoading ? <p className="p-4 text-sm">Loading…</p> : q.isError ? <p className="p-4 text-sm text-destructive">Could not load currencies.</p> : (
        <div className="divide-y divide-border">
          {rows.map((c) => (
            <div key={c.code} className="grid grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[4rem_minmax(0,1fr)_minmax(0,14rem)_auto]">
              <span className="font-medium">{c.code}</span>
              <div className="min-w-0">
                <p className="truncate text-sm">{c.name || c.code}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {c.rate === null ? "No rate saved" : `1 USD = ${c.rate.toLocaleString("en-GB", { maximumFractionDigits: 4 })} ${c.code}`}
                  {c.rateDate ? ` · ${c.rateDate}` : ""}{c.source ? ` · ${c.source}` : ""}
                </p>
              </div>
              {c.builtin ? (
                <p className="col-span-2 text-xs text-muted-foreground sm:col-span-2">Built in{c.code === "EUR" || c.code === "LKR" ? " · rate set above" : ""}</p>
              ) : (
                <>
                  <form className="col-span-3 flex gap-2 sm:col-span-1" onSubmit={(e) => {
                    e.preventDefault();
                    const v = Number((rates[c.code] ?? "").replace(/,/g, ""));
                    if (!(v > 0)) return toast.error("Enter a rate above 0.");
                    void run(() => saveRate({ data: { code: c.code, rate: v } }), `${c.code} rate saved`);
                  }}>
                    <Input aria-label={`Rate ${c.code} per USD`} inputMode="decimal" placeholder={`${c.code} per 1 USD`} value={rates[c.code] ?? ""}
                      onChange={(e) => setRates((r) => ({ ...r, [c.code]: e.target.value.replace(/[^0-9.,]/g, "") }))} />
                    <Button size="sm" variant="outline" disabled={busy}>Save</Button>
                  </form>
                  <label className="flex items-center gap-2 text-xs">
                    <Switch aria-label={`Accept ${c.code} at the till`} checked={c.active} disabled={busy}
                      onCheckedChange={(v) => void run(() => toggle({ data: { code: c.code, active: v } }), v ? `${c.code} switched on` : `${c.code} switched off`)} />
                    {c.active ? "On" : "Off"}
                  </label>
                </>
              )}
            </div>
          ))}
        </div>
      )}
      <form className="flex flex-wrap gap-2 border-t border-border p-4" onSubmit={(e) => {
        e.preventDefault();
        void run(() => add({ data: { code, name } }), `${code.toUpperCase()} added`).then(() => { setCode(""); setName(""); });
      }}>
        <Input aria-label="Till currency code" className="w-24" maxLength={3} placeholder="AUD" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ""))} />
        <Input aria-label="Till currency name" className="w-56" maxLength={60} placeholder="Australian dollar" value={name} onChange={(e) => setName(e.target.value)} />
        <Button disabled={busy || code.length !== 3 || rows.some((r) => r.code === code)}>Add cash currency</Button>
      </form>
    </section>
  );
}
