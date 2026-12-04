# Move exchange rates to the bottom of the basket

## What changes
- The exchange rate line (USD/LKR rate and date, plus USD/EUR when set) is removed from under the product list in the till.
- It appears instead at the very bottom of the basket column, directly under "Unpaid · stock not reserved / Shop stock deducted on payment", in the same small grey text.
- Because the basket's bottom area stays fixed on screen, the rates are always visible in the same place, however many products are listed.
- The rate values, dates and the warnings shown when a rate is missing do not change.

## Technical details
- In `src/components/till/TillScreen.tsx`, move the `<p>` that renders `rules.lkr` / `rules.eur` from the end of the products `<section>` into the fixed basket footer, after the "Unpaid" row, with `mt-1` spacing. Display and presentation only; no logic change.
