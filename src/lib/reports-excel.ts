import { paymentLabel, type Report } from "./reports";

/** Builds and downloads an .xlsx with one sheet per report section. Browser only. */
export async function downloadReportExcel(report: Report, from: string, to: string, source: string) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const add = (name: string, rows: Record<string, unknown>[]) =>
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows.length ? rows : [{ Note: "No data" }]), name);
  const s = report.summary, p = report.profitAndLoss;
  add("Summary", [
    { Item: "Period", Value: `${from} to ${to}` }, { Item: "Source", Value: source },
    { Item: "Gross sales (LKR)", Value: s.gross }, { Item: "Discounts (LKR)", Value: s.discounts }, { Item: "Net sales (LKR)", Value: s.net },
    { Item: "Refunds (LKR)", Value: s.refunds }, { Item: "Net after refunds (LKR)", Value: s.netAfterRefunds },
    { Item: "VAT recorded (LKR)", Value: s.vat }, { Item: "VAT on cash (LKR)", Value: report.vat.cash }, { Item: "VAT on card (LKR)", Value: report.vat.card },
    { Item: "VAT on bank transfer (LKR)", Value: report.vat.bank_transfer }, { Item: "Card fees (LKR)", Value: s.cardFees },
    { Item: "Till sales", Value: s.sales }, { Item: "Website orders", Value: s.websiteOrders }, { Item: "Website sales (LKR, UAE company, not in Shop totals)", Value: s.website },
  ]);
  add("Profit and loss", [
    { Item: "Net sales after refunds", LKR: p.netSales }, { Item: "less VAT", LKR: -p.vat }, { Item: "Revenue without VAT", LKR: p.revenueExVat },
    { Item: "less card fees", LKR: -p.cardFees }, { Item: "less cost of goods", LKR: -p.cogs }, { Item: "Gross profit", LKR: p.grossProfit },
    { Item: "Margin %", LKR: p.margin },
    ...p.missingCost.map((n) => ({ Item: `No cost price: ${n}`, LKR: null })),
  ]);
  const w = report.website;
  add("Website (UAE)", [
    { Item: "Paid orders", USD: w.orders }, { Item: "Sales incl. shipping", USD: w.salesUsd }, { Item: "of which shipping", USD: w.shippingUsd },
    { Item: "VAT", USD: 0 }, { Item: "Cost of goods", USD: w.cogsUsd }, { Item: "Gross profit", USD: w.grossProfitUsd }, { Item: "Margin %", USD: w.margin },
    { Item: "Website sales this UAE financial year", USD: w.uaeVat.totalUsd }, { Item: "UAE VAT threshold", USD: w.uaeVat.thresholdUsd },
    { Item: "Threshold passed", USD: w.uaeVat.crossed ? "yes" : "no" },
    ...w.missingCost.map((n) => ({ Item: `No cost price: ${n}`, USD: null })),
  ]);
  add("Payments", report.payments.map((x) => ({ Payment: paymentLabel(x.method), Currency: x.currency, Amount: x.amount, "Value (LKR)": x.lkr })));
  add("Products", report.byProduct.map((x) => ({ Product: x.name, Category: x.category, Quantity: x.qty, Unit: x.unit, "Net sales (LKR)": x.net, "Cost (LKR)": x.missingCost ? null : x.cost, "Profit (LKR)": x.missingCost ? null : x.net - x.cost })));
  add("Categories", report.byCategory.map((x) => ({ Category: x.category, Quantity: x.qty, "Net sales (LKR)": x.net, "Cost (LKR)": x.cost, "Cost incomplete": x.missingCost ? "yes" : "" })));
  add("Staff", report.byStaff.map((x) => ({ Staff: x.name, Sales: x.sales, "Total (LKR)": x.total })));
  add("Days", report.byDay.map((x) => ({ Date: x.date, "Till sales": x.sales, "Total (LKR)": x.total, "Refunds (LKR)": x.refunds, "Card difference (LKR)": x.differences?.card_lkr ?? null, "Cash difference": Object.entries(x.differences?.cash ?? {}).filter(([, v]) => v).map(([c, v]) => `${c} ${v}`).join(", ") })));
  add("Vouchers & credit", [
    { Item: "Vouchers sold (LKR)", LKR: report.vouchers.sold.lkr }, { Item: "VAT on vouchers sold", LKR: report.vouchers.sold.vat },
    { Item: "Vouchers issued (LKR)", LKR: report.vouchers.issuedLkr }, { Item: "Voucher balance outstanding (LKR)", LKR: report.vouchers.outstandingLkr },
    { Item: "Store credit issued (LKR)", LKR: report.credit.issuedLkr }, { Item: "Store credit spent (LKR)", LKR: report.credit.spentLkr },
    { Item: "Store credit outstanding (LKR)", LKR: report.credit.outstandingLkr },
  ]);
  XLSX.writeFile(wb, `tallentire-report-${from}-to-${to}.xlsx`);
}
