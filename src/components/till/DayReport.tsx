import { dayCurrencies, type CurrencyAmounts, type DayReport } from "@/lib/till-day";

const fmt = (n: number) => n.toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const dayMoney = (n: number | null | undefined, c: string) => (n === null || n === undefined ? "—" : `${c} ${fmt(n)}`);
const when = (s: string | null) => (s ? new Date(s).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—");
const METHOD: Record<string, string> = { cash: "Cash", card: "Card", bank_transfer: "Bank transfer", voucher: "Voucher", store_credit: "Store credit" };

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "font-semibold" : ""}`}>
      <span>{label}</span>
      <span className="shrink-0">{value}</span>
    </div>
  );
}
const amountRows = (label: string, a: CurrencyAmounts) =>
  dayCurrencies(a).filter((c) => (a[c] ?? 0) !== 0).map((c) => <Row key={label + c} label={`${label} ${c}`} value={dayMoney(a[c] ?? 0, c)} />);

/** End-of-day summary; laid out to print on the 80 mm receipt roll. */
export function DayReportView({ report, id }: { report: DayReport; id?: string }) {
  const s = report.summary;
  const closed = report.status === "closed";
  return (
    <div id={id} className="space-y-3 text-sm">
      <div className="text-center">
        <p className="font-semibold">Tallentire House · Shop, Galle Fort</p>
        <p>{closed ? "End of day (Z) report" : "Day so far"}</p>
        <p>Opened {when(report.openedAt)} by {report.openedBy}</p>
        {closed && <p>Closed {when(report.closedAt)} by {report.closedBy}</p>}
      </div>
      <div className="border-y space-y-1">
        <Row label={`Sales (${s.sales.count})`} value="" strong />
        {amountRows("Total", s.sales.total)}
        {amountRows("Discounts", s.sales.discounts)}
        <Row label={`Vouchers sold (${s.vouchersSold.count})`} value={dayMoney(s.vouchersSold.totalLkr, "LKR")} />
        <Row label={`Refunds (${s.refunds.count})`} value="" />
        {amountRows("Refunded", s.refunds.total)}
      </div>
      <div className="border-y space-y-1">
        <Row label="Taken by payment type" value="" strong />
        {Object.entries(s.takings).flatMap(([m, a]) => amountRows(METHOD[m] ?? m, a))}
        <Row label="Change given" value={dayMoney(s.changeLkr, "LKR")} />
        {Object.entries(s.refundsPaid).flatMap(([m, a]) => amountRows(`Refunded ${METHOD[m] ?? m}`, a))}
      </div>
      <div className="border-y space-y-1">
        <Row label="Cash drawer" value="" strong />
        {amountRows("Opening float", report.openingFloat)}
        {dayCurrencies(report.expectedCash, report.countedCash, report.openingFloat).map((c) => (
          <div key={c}>
            <Row label={`Expected ${c}`} value={dayMoney(report.expectedCash[c] ?? 0, c)} />
            {closed && <Row label={`Counted ${c}`} value={dayMoney(report.countedCash[c] ?? 0, c)} />}
            {closed && <Row label={`Difference ${c}`} value={dayMoney(report.cashDifference[c] ?? 0, c)} strong={(report.cashDifference[c] ?? 0) !== 0} />}
          </div>
        ))}
      </div>
      <div className="border-y space-y-1">
        <Row label="Card payments at till" value={dayMoney(report.expectedCardLkr, "LKR")} />
        {closed && <Row label="Bank terminal report" value={dayMoney(report.cardTerminalTotal, "LKR")} />}
        {closed && <Row label="Card difference" value={dayMoney(report.cardDifference, "LKR")} strong={(report.cardDifference ?? 0) !== 0} />}
      </div>
      {report.bankTransfers.length > 0 && (
        <div className="border-y space-y-1">
          <Row label="Bank transfers to check" value="" strong />
          {report.bankTransfers.map((b, i) => (
            <Row key={i} label={`${b.receiptNo}${b.reference ? ` · ${b.reference}` : ""}`} value={dayMoney(b.amount, b.currency)} />
          ))}
        </div>
      )}
      {closed && (
        <div className="space-y-1">
          {amountRows("Float kept", report.floatKept)}
          {amountRows("Cash to bank/safe", report.cashBanked)}
          {report.note && <p>Note: {report.note}</p>}
          {report.approver && <p>Approved by {report.approver}</p>}
        </div>
      )}
    </div>
  );
}
