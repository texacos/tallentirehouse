# Reports dashboard and Excel exports

Period closing is left for later.

## Monthly email
On the 1st of each month, the owner gets an email with last month's summary and profit and loss, with the Excel file attached.

## Reports (Admin → Reports)
Choose a date range (today, this week, this month, last month, this year, or your own dates) and a source (Shop till, website, or both).

- Sales summary: gross sales, discounts, refunds, net sales, VAT recorded, card fees and number of sales. All amounts are in LKR with comma separators, plus USD where useful.
- Profit and loss: net sales minus the cost of goods sold (each product's cost price times the quantity sold), minus VAT and card fees, giving the gross profit and margin, also per product and category. Products without a cost price are listed separately, so you can see where the profit figure is incomplete.
- By payment type: cash (split into LKR, USD, EUR and other currencies), card, bank transfer, voucher and store credit.
- By product and category: best sellers by amount and quantity, with metres shown for fabrics.
- By staff member: sales count and totals.
- By day: a chart and table of daily totals, linked to each day's closing report, with cash and card differences.
- Vouchers and store credit: amounts issued and redeemed, and the balance still outstanding.

## Exports
- Excel (.xlsx) download of any report, with one sheet per section, for a chosen date range:
  - Sales: one line per day and payment type, with net amount, VAT at 18% and card fee, following the agreed VAT rules.
  - Refunds.
  - Vouchers sold: shown as money owed to customers, not as sales.
  - Profit and loss.
- Zoho Books is not set up yet, so the Zoho Books export is left out for now.

## Rules
- Only owners and admins can see reports and exports.
- Figures are worked out on the server from the saved sales, refunds and day records. Nothing is typed in.
- Recorded VAT is shown even when the receipt did not show it.
- VAT is shown separately for each payment type: cash (only when a VAT invoice was requested), card (after the 3.25% fee) and bank transfer, so you can see how much VAT each one raised.

## Technical details
- Server functions in `src/lib/reports.functions.ts` and `reports.server.ts`, with an owner/admin check. They aggregate over `till_sales`, refunds, voucher sales, `till_days` and paid `orders` with SQL views or RPCs, filtered by date and source.
- Pure aggregation in `src/lib/reports.ts`, with unit tests (VAT per tender, card fee, voucher liability, cost of goods and margin from the product cost price).
- Excel built with SheetJS in the browser from the returned data.
- Monthly email: a scheduled server route on the 1st of each month sends the previous month's summary and the Excel file to the owner through the existing managed email setup.
- Route `src/routes/admin.reports.tsx`, with the date range and source kept in the URL. Added to the Admin menu.

## Optional ideas
- Direct sending to Zoho Books through its connection.
