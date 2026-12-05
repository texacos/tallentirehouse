import { useState, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  approveTillDayClose,
  closeTillDay,
  openTillDay,
  tillDayStatus,
} from "@/lib/till.functions";
import {
  dayCurrencies,
  cashDifferences,
  type CurrencyAmounts,
  type DayReport,
} from "@/lib/till-day";
import { formatAmountInput, parseAmountInput, sanitizeAmountInput } from "@/lib/money-input";
import type { TillCurrency } from "@/lib/till.types";
import { DayReportView, dayMoney } from "./DayReport";
import { printSlip } from "./print-slip";

type Texts = Record<string, string>;
const blank: Texts = {};
const toAmounts = (t: Texts): CurrencyAmounts =>
  Object.fromEntries(Object.keys(t).map((c) => [c, parseAmountInput(t[c] ?? "")])) as CurrencyAmounts;
const fromAmounts = (a: CurrencyAmounts): Texts =>
  Object.fromEntries(
    Object.keys(a).map((c) => [c, a[c] ? formatAmountInput(String(a[c])) : ""]),
  ) as Texts;

function AmountFields({
  currencies,
  label,
  value,
  onChange,
}: {
  label: string;
  value: Texts;
  currencies: TillCurrency[];
  onChange: (v: Texts) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-2">
      {currencies.map((c) => (
        <label key={c} className="text-xs text-muted-foreground">
          {label} {c}
          <Input
            aria-label={`${label} ${c}`}
            inputMode="decimal"
            className="mt-1"
            value={value[c] ?? ""}
            placeholder="0.00"
            onChange={(e) => onChange({ ...value, [c]: sanitizeAmountInput(e.target.value) })}
            onBlur={(e) => onChange({ ...value, [c]: formatAmountInput(e.target.value) })}
          />
        </label>
      ))}
    </div>
  );
}

type Staff = { id: string; name: string; hasPin: boolean };

/** Sales need an open till day. Shows the opening form until one is open. */
export function TillDayGate({
  token,
  staff,
  currencies,
  children,
}: {
  token: string;
  staff: Staff[];
  currencies: TillCurrency[];
  children: (openDayPanel: () => void) => ReactNode;
}) {
  const statusFn = useServerFn(tillDayStatus),
    openFn = useServerFn(openTillDay);
  const qc = useQueryClient();
  const status = useQuery({
    queryKey: ["till-day", token],
    queryFn: () => statusFn({ data: { token } }),
  });
  const [float, setFloat] = useState<Texts | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [panel, setPanel] = useState(false);
  const [zReport, setZReport] = useState<DayReport | null>(null);

  if (status.isPending)
    return (
      <div className="grid min-h-screen place-items-center text-sm">Checking the till day…</div>
    );
  if (status.isError)
    return (
      <div role="alert" className="grid min-h-screen place-items-center text-sm text-destructive">
        {status.error.message}
      </div>
    );

  if (!status.data.day) {
    const value = float ?? fromAmounts(status.data.suggestedFloat);
    return (
      <div className="grid min-h-screen place-items-center p-6">
        <form
          className="w-full max-w-md space-y-5"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await openFn({ data: { token, float: toAmounts(value) } });
              await qc.invalidateQueries({ queryKey: ["till-day", token] });
            } catch (err) {
              setError(err instanceof Error ? err.message : "Could not open the till day.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <div>
            <p className="text-sm text-muted-foreground">Shop till · Galle Fort</p>
            <h1 className="text-4xl">Open the day</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Count the cash in the drawer before the first sale. Yesterday's kept float is filled
              in. Change it if the count is different.
            </p>
          </div>
          <AmountFields label="Float" currencies={dayCurrencies(Object.fromEntries(currencies.map((c) => [c, 0])), status.data.suggestedFloat)} value={value} onChange={setFloat} />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button className="h-12 w-full" disabled={busy}>
            {busy ? "Opening…" : "Open the day"}
          </Button>
        </form>
        <ZReportDialog report={zReport} onClose={() => setZReport(null)} />
      </div>
    );
  }
  return (
    <>
      {children(() => setPanel(true))}
      <CloseDayDialog
        open={panel}
        onOpenChange={setPanel}
        token={token}
        day={status.data.day}
        staff={staff}
        currencies={dayCurrencies(Object.fromEntries(currencies.map((c) => [c, 0])), status.data.day.expectedCash)}
        onRefresh={() => void qc.invalidateQueries({ queryKey: ["till-day", token] })}
        onClosed={(r) => {
          setPanel(false);
          setFloat(null);
          setZReport(r);
          void qc.invalidateQueries({ queryKey: ["till-day", token] });
        }}
      />
    </>
  );
}

function ZReportDialog({ report, onClose }: { report: DayReport | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(report)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogTitle>Day closed</DialogTitle>
        {report && <DayReportView report={report} id="till-z-report" />}
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={() => printSlip("till-z-report")}>
            Print Z-report
          </Button>
          <Button className="flex-1" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CloseDayDialog({
  open,
  onOpenChange,
  token,
  day,
  staff,
  currencies,
  onRefresh,
  onClosed,
}: {
  currencies: TillCurrency[];
  open: boolean;
  onOpenChange: (o: boolean) => void;
  token: string;
  day: DayReport;
  staff: Staff[];
  onRefresh: () => void;
  onClosed: (r: DayReport) => void;
}) {
  const closeFn = useServerFn(closeTillDay),
    approveFn = useServerFn(approveTillDayClose);
  const [step, setStep] = useState<"summary" | "count">("summary");
  const [counted, setCounted] = useState<Texts>(blank);
  const [card, setCard] = useState("");
  const [kept, setKept] = useState<Texts>(blank);
  const [note, setNote] = useState("");
  const [needsApproval, setNeedsApproval] = useState(false);
  const [approverId, setApproverId] = useState("");
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const diff = cashDifferences(day.expectedCash, toAmounts(counted));
  const cardDiff = card.trim()
    ? Math.round((parseAmountInput(card) - day.expectedCardLkr) * 100) / 100
    : null;

  async function submit() {
    setBusy(true);
    setError("");
    try {
      let approvalToken: string | null = null;
      if (needsApproval) {
        const a = await approveFn({ data: { token, staffId: approverId, pin } });
        setPin("");
        if ("error" in a) {
          setError(a.error);
          return;
        }
        approvalToken = a.token;
      }
      const r = await closeFn({
        data: {
          token,
          dayId: day.id,
          counted: toAmounts(counted),
          cardTerminalTotal: card.trim() ? parseAmountInput(card) : null,
          floatKept: toAmounts(kept),
          note,
          approvalToken,
        },
      });
      if (!r.ok) {
        setError(r.error);
        if (r.needsApproval) setNeedsApproval(true);
        return;
      }
      setStep("summary");
      setCounted(blank);
      setCard("");
      setKept(blank);
      setNote("");
      setNeedsApproval(false);
      onClosed(r.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not close the day.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (o) onRefresh();
        else setStep("summary");
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogTitle>{step === "summary" ? "Day so far" : "Close the day"}</DialogTitle>
        <DialogDescription>
          Totals are worked out from the sales, refunds and vouchers posted today.
        </DialogDescription>
        {step === "summary" ? (
          <>
            <DayReportView report={day} id="till-day-so-far" />
            <div className="flex gap-2">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() => printSlip("till-day-so-far")}
              >
                Print
              </Button>
              <Button className="flex-1" onClick={() => setStep("count")}>
                Close the day…
              </Button>
            </div>
          </>
        ) : (
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <section className="space-y-2">
              <h3 className="font-semibold">1. Count the drawer</h3>
              <AmountFields label="Counted" currencies={currencies} value={counted} onChange={setCounted} />
              <div className="grid grid-cols-3 gap-2 text-xs">
                {currencies.map((c) => (
                  <div key={c}>
                    <p className="text-muted-foreground">
                      Expected {dayMoney(day.expectedCash[c] ?? 0, c)}
                    </p>
                    {counted[c] && (
                      <p className={(diff[c] ?? 0) === 0 ? "" : "text-destructive"}>
                        Difference {dayMoney(diff[c] ?? 0, c)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
            <section className="space-y-2">
              <h3 className="font-semibold">2. Card terminal</h3>
              <label className="block text-xs text-muted-foreground">
                Card total from the bank terminal's end-of-day report (LKR)
                <Input
                  aria-label="Card terminal total"
                  inputMode="decimal"
                  className="mt-1"
                  value={card}
                  placeholder="0.00"
                  onChange={(e) => setCard(sanitizeAmountInput(e.target.value))}
                  onBlur={(e) => setCard(formatAmountInput(e.target.value))}
                />
              </label>
              <p className="text-xs text-muted-foreground">
                Card payments confirmed at the till: {dayMoney(day.expectedCardLkr, "LKR")}
                {cardDiff !== null && (
                  <span className={cardDiff === 0 ? "" : " text-destructive"}>
                    {" "}
                    · Difference {dayMoney(cardDiff, "LKR")}
                  </span>
                )}
              </p>
            </section>
            <section className="space-y-2">
              <h3 className="font-semibold">3. Float for tomorrow</h3>
              <AmountFields label="Keep" currencies={currencies} value={kept} onChange={setKept} />
              <p className="text-xs text-muted-foreground">
                The rest of the counted cash is recorded as taken to the bank or safe.
              </p>
            </section>
            <label className="block text-sm">
              Note{" "}
              {Object.values(diff).some((d) => d !== 0) || (cardDiff ?? 0) !== 0
                ? "(needed: explain the difference)"
                : "(optional)"}
              <Input
                aria-label="Closing note"
                className="mt-1"
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {needsApproval && (
              <section className="space-y-2 rounded-md border border-border p-3">
                <h3 className="font-semibold">Manager approval</h3>
                <p className="text-xs text-muted-foreground">
                  The difference is over LKR 1,000. A manager or owner checks the figures above and
                  enters their PIN.
                </p>
                <select
                  aria-label="Approving manager"
                  className="h-10 w-full rounded-md border border-input bg-background px-3"
                  value={approverId}
                  onChange={(e) => setApproverId(e.target.value)}
                >
                  <option value="">Select manager</option>
                  {staff
                    .filter((s) => s.hasPin)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
                <Input
                  aria-label="Manager PIN"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))}
                />
              </section>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setStep("summary")}>
                Back
              </Button>
              <Button
                className="flex-1"
                disabled={busy || (needsApproval && (!approverId || pin.length < 4))}
              >
                {busy ? "Closing…" : "Close the day"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
