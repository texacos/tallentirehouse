# Automatic product pricing and shipping weight for variants

## Scope and approval

Add independent Automatic/Manual price and weight modes for genuine variants, reusing the existing editor, CSV, inventory and Media Library. No app or database changes have been made.

Simple products and historical transactions stay unchanged. Existing variant products require reviewed mode transitions. Media Steps 2A/2B, Phase 6, consolidation and automatic deletion stay on hold; uploads stay sequential.

## Confirmed audit

- Prices, costs and weights are independent; no mode columns exist. Default inventory records of simple products are not genuine variants.
- Website prices use variant regular prices; cards always show “From” and the detail heading keeps the minimum after selection. Public data omits sale/backorder/tracking fields.
- Basket/checkout match by size, so same-size colours can be confused. Checkout substitutes parent price for an absent variant price.
- Till/labels use genuine variant regular prices; parent sale prices apply only to simple variants. No variant-sale field exists; till discounts are separate.
- Weight inheritance exists; template/generator parent-price defaults risk circular pricing.
- Sync substitutes parent price/weight for absent variant values. Administrators can directly update products; sync/direct writes need safeguards.

## Existing-product comparison — 2 January 2027

Seven genuine variants are active, with no missing prices. Zero weights inherit.

| Product / parent SKU | Parent USD | Variant USD range | Parent kg | Max explicit kg | Missing price / weight | Recommendation |
| --- | ---: | ---: | ---: | ---: | --- | --- |
| Esme Dress, Fine Check - Charcoal / WD-FC-C-1 | 120.00 | 115.00–115.00 | 0.50 | None | 0 / 2 | USD115.00; retain 0.50kg and warn |
| Feather Cushion - Fuchsia Red / CC-F-FR-15 | 0.00 | 38.00–45.00 | 0.25 | 0.25 | 0 / 0 | USD38.00 / 0.25kg |
| Small Stem Travel Purse – Vetiver / TP-SS-V-1 | 21.50 | 21.50–28.00 | 0.11 | 0.11 | 0 / 0 | USD21.50 / 0.11kg |

- Esme is visible and already charges USD115.00 per variant. Remove “From”; preview parent-margin effects. Cost remains USD23.00.
- Feather stays hidden. Live weights: 0.17/0.25/0.17kg; fixture third weight: 0.19kg.
- Purse stays hidden: Small unavailable, Large three at USD28.00. If enabled, show USD28.00 without “From”; stored minimum USD21.50. Cost USD7.17 unchanged.
- No parent sale prices; migration requires approval.

## 1. Shared calculation rules

One shared contract provides editor/server values, ranges, sources and warnings.

**Regular price:** minimum valid active genuine-variant regular price, independent of stock/promotions. Missing/null/blank is excluded and flagged, never filled from the parent or converted to free. Zero is eligible only after explicit confirmation, persisted per variant and invalidated when pricing state changes. Existing positive prices remain explicit.

With no valid price, show “No valid variant price”. Allow unfinished non-selling drafts; block publication/sale. Missing active prices trigger the established review and are rejected again in basket/checkout/till, never replaced by the parent minimum.

**Weight:** maximum finite positive explicit active variant weight. Inherited weights never participate or get stored into variant fields. Zero/missing dynamically inherits effective parent weight. With no explicit sources, retain a valid prior fallback, identify it as retained, warn and allow Manual mode. Never reset a valid weight to zero or represent an unverified new-product default as a calculated source. Warn if no valid source/fallback exists.

Preserve existing precision, conversion and rounding.

## 2. Editor, modes and reviewed migration

- Pricing: Automatic — Lowest variant price / Manual — Set product price. Automatic is read-only with range, source, indicator and explanation. Manual preserves chosen parent values through variant edits, warns about range differences and never changes selected-variant charges.
- Shipping: Automatic — Heaviest variant weight / Manual — Set product weight. Show source, inherited count and retained/missing-source warnings; reuse existing inheritance explanations.
- Recalculate immediately for add/edit/remove/deactivate/reactivate, generation, templates, bulk variant edits and duplication.
- Independent modes: Manual retains current value; Automatic recalculates. Neither edits variant fields.
- Existing-mode transitions require confirmed before/after previews of sources, missing values, inheritance and margins; no silent autosave.

## 3. Templates, generator and copies

- Automatic mode leaves unspecified prices missing. Offer explicit Apply common price or individual completion; never copy the calculated minimum automatically.
- Manual/legacy template use of parent price becomes an explicit reviewed choice.
- Explicit template values calculate parent values; remove competing heaviest-weight instructions.
- New variant products default automatic. Copies retain source modes, recalculate automatic values, stay hidden/unsaved with zero stock, new identities and optional shared photos.

## 4. Storefront and selected-variant safety

Share price/availability summaries across listings, search, related items, cards, details and previews.

- Different currently purchasable selling prices: “From $38.00”. Identical prices or one purchasable price: ordinary price.
- Exclude inactive, missing-price and unavailable variants; respect publication, locations, holds, stock tracking and backorders. Never advertise backorders checkout cannot actually accept.
- None purchasable: retain valid price information and out-of-stock status, never artificial zero.
- Before selection show starting price; afterward show selected price. Remove implicit first selection. Never advertise manual parent price instead of variant price.
- Load availability flags; preserve Shop-only till eligibility.

**Required identity correction:** carry saved variant identity through selection/basket/checkout, not size alone. Resolve old size-only baskets only when unambiguous, otherwise require re-selection. Preserve historical orders and aliases; no historical order migration.

## 5. Discounts, margins, till and shipping

**Preserve current promotion scope:** variants keep regular prices plus existing line/bill discounts. Parent sale prices do not discount all variants; add no variant-sale feature. Explain this in the editor. Website/till simple-product sale-price differences stay unchanged; new promotion policies need separate approval.

- Exclude promotions from stored minimum; crossed-out comparisons must use the same variant.
- Leave costs/sale prices untouched; keep current margin maths labelled parent-level rather than per-variant profitability.
- Check till catalogue, barcode lookup, basket validation, posting, no-receipt refund price lookups and labels: missing-price variants must not use parent fallback. Preserve confirmed zero prices, historical receipt/refund snapshots, VAT, discounts, conversion, payment/rounding logic.
- Shipping: selected explicit weight first, parent fallback second; rates/messages unchanged.

## 6. CSV compatibility

Add optional price_mode and weight_mode columns, accepting exactly automatic or manual.

- New variant products default automatic; blank parent values derive from valid sources. No weight source means a warning.
- Existing omitted/blank modes preserve current modes; simple products retain existing rules.
- Export values/modes. Automatic re-import recomputes merged variants, ignores stale parent values and previews discrepancies.
- Manual imports use supplied values; omitted values preserve existing ones. Invalid modes are row-level errors.
- Export missing/confirmed-zero states. Omitted variant prices preserve saved values; explicit null means unfinished.
- Preserve filename-only matching, originals/aliases, [inherit], blank-image preservation, alt text, order, permanent SKUs/barcodes, no stock import and new-product hidden defaults.

## Technical changes

- Add only price_mode and weight_mode product columns, constrained to automatic/manual. Existing rows receive manual metadata without numerical changes; creation paths explicitly select automatic for new genuine variants. No new pricing tables or sale fields.
- Reuse attributes for missing/explicit prices and zero confirmation. Any non-null numeric placeholder stays marked missing, never sellable.
- Shared TypeScript calculations cover all editor/server/import/copy paths; a database guard covers direct writes, with parity tests. Respect stock-sync bypasses and legacy values.
- Sync preserves missing prices and unset weight. No breaking columns, stock changes, widened grants, schedules or media migrations.
- Update all mappings/previews. Automatic parent-price edits require variant editing or Manual mode.

## Implementation and acceptance order

1. Shared min/max, missing/zero, inactive, fallback and manual-mode tests.
2. Compatible columns/write enforcement and sync tests without stock/identity changes.
3. Editor, templates/generator, copies and reviewed existing-product transitions.
4. CSV modes, stale-value warnings and filename-only round trips.
5. Storefront summaries, selected-identity compatibility and till/label rejection checks.
6. Isolated cushion: USD39/45/38 and 0.17/0.25/0.19kg → USD38/0.25kg; USD38→42 → USD39; 0.25→0.28 → 0.28kg. Exercise all 14 requested acceptance cases plus same-size colours, zero confirmation and no-source cases.
7. Actual administrator browser tests, storefront previews, automated tests/build checks and security review. Till verification needs an authorised staff PIN. No real financial transactions. Reconcile products, variants, inventory, media and completed records; remove fixtures and deliver evidence plus refreshed migration comparison.

Approval permits implementation, not automatic migration of existing products.
