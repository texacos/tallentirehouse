# Reports dashboard and Zoho Books / Excel exports

Period closing is left for later.

## Reports (Admin → Reports)
Choose a date range (today, this week, this month, last month, this year, or your own dates) and a source (Shop till, website, or both).

- Sales summary: gross sales, discounts, refunds, net sales, VAT recorded, card fees and number of sales. All amounts are in LKR with comma separators, plus USD where useful.
- By payment type: cash (split into LKR, USD, EUR and other currencies), card, bank transfer, voucher and store credit.
- By product and category: best sellers by amount and quantity, with metres shown for fabrics.
- By staff member: sales count and totals.
- By day: a chart and table of daily totals, linked to each day's closing report, with cash and card differences.
- Vouchers and store credit: amounts issued and redeemed, and the balance still outstanding.

## Exports
- Excel (.xlsx) download of any report, with one sheet per section.
- Zoho Books import files (CSV) for a chosen date range:
  - Sales: one line per day and payment type, with net amount, VAT at 18% and card fee, following the agreed VAT rules.
  - Refunds: as credit notes.
  - Vouchers sold: recorded as a liability, not as sales.
- The accountant imports these files into Zoho Books by hand. A direct connection to Zoho Books can come later.

## Rules
- Only owners and admins can see reports and exports.
- Figures are worked out on the server from the saved sales, refunds and day records. Nothing is typed in.
- Recorded VAT is shown even when the receipt did not show it.

## Technical details
- Server functions in `src/lib/reports.functions.ts` and `reports.server.ts`, with an owner/admin check. They aggregate over `till_sales`, refunds, voucher sales, `till_days` and paid `orders` with SQL views or RPCs, filtered by date and source.
- Pure aggregation and Zoho mapping in `src/lib/reports.ts`, with unit tests (VAT per tender, card fee, voucher liability).
- Excel built with SheetJS in the browser from the returned data. Zoho CSV columns follow Zoho's invoice and credit note import templates.
- Route `src/routes/admin.reports.tsx`, with the date range and source kept in the URL. Added to the Admin menu.

## Open questions
- Which accounts or item names the accountant uses in Zoho Books, so the export matches them.

## Optional ideas
- Direct sending to Zoho Books through its connection.
- Monthly report emailed to the owner.
