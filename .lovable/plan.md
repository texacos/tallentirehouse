# Extra cash currencies at the till (e.g. AUD)

## What you'll be able to do
- In **Admin → Currencies**, a new "Till cash currencies" card. You add a currency (for example AUD or GBP), and it shows up as a cash option at the till.
- For each currency you set:
  - **Exchange rate** against USD. You can refresh it from the European Central Bank's daily rates (the same source as EUR today), or type it in yourself.
  - **Rounding rule**, using the existing rounding table (for example nearest AUD 1, rounded up when collecting).
  - **On/off switch**, so a currency can be hidden from the till without losing its history.
- Each rate shows its date. A currency with no rate can't be selected at the till, so no price is ever made up.

## At the till
- Cash payments, gift vouchers and refunds show every active currency. The till works out how much to collect in that currency using its rate and rounding, the same way as EUR today.
- Card and bank transfer stay LKR only. Change is always given in LKR.
- In the daily closing, staff count the drawer in each active currency, and the Z-report and Admin → Daily closings list every currency held that day.
- The till's price display (LKR/USD/EUR selector) stays as it is. Extra currencies are for collecting cash only.

## Rules
- LKR, USD and EUR stay built in and can't be removed.
- A currency is added by its 3-letter code. Only codes the ECB publishes can be refreshed automatically. Other codes need a manual rate.
- Past sales keep the amounts and currency they were paid in. Later rate changes don't alter them.

## Technical details
- New `till_currencies` table (code, name, is_active, sort_order). LKR, USD and EUR are seeded and locked. Owners/admins write it through server functions, and till users can read it. Rates reuse `currency_rates` (base USD, quote = code), and rounding reuses `currency_rounding`.
- `tillCurrencySchema` becomes a validated 3-letter code checked against the active list on the server. `PriceRules` gains a `rates: Record<code, {rate, date}>` map, and `convertTillMoney`/`currencyRate` read from it (lkr/eur kept as aliases for existing callers).
- ECB refresh is generalised from the EUR helper in `currency.server.ts` to fetch a requested list of codes, explicitly by owner action (no cron).
- The daily-closing amount fields, `DAY_CURRENCIES` and the summary loop become driven by the currencies active on that day. Saved JSON per currency already supports extra keys.
- Tests: conversion and rounding for a new currency, a missing rate staying unavailable, change still in LKR, and closing expected cash for an extra currency.
