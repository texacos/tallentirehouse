# Product Variant Editor — Implementation Report (2 January 2027)

## What is ready for review

Open any product in **Admin → Products → Variants**.

- **Compact table**: one row per variant (about 75 px), sticky headings, inline editing of label, colour, material, price and weight, Enter to confirm, Escape to restore, changed/new rows marked, "Unsaved changes" indicator.
- **Columns**: Colour and Material appear when used; optional columns can be shown or hidden per administrator and reset to automatic.
- **Photographs**: 60 px thumbnail with menu — Choose from Media Library (with Suggested Images), Upload new image (the existing shared upload path, also by dropping a file on the thumbnail), Use main product image, View full size, Remove custom image. Inherited images carry a link mark and are never copied into the variant.
- **Expanded row**: larger photo, hidden-column fields, barcode preview, weight source and availability; one row open at a time; opened automatically from a Media Library link.
- **Stock**: read-only total for saved variants. Clicking it shows each location (on hand, reserved, damaged), total, availability and checkout holds, with the existing Studio ↔ Shop transfer and a new recorded **count correction at one location** (stock ledger + audit log). New variants start at zero.
- **Row menu**: Edit full details, Duplicate variant (no stock, SKU or barcode copied), View barcode, Print barcode label, Copy SKU, Change SKU…, Move up/down, Remove variant. Drag handle for ordering.
- **Generate Variants**, **Bulk Edit** (price, ± %, weight, colour, material, shared photograph, revert to main image — never stock), **Apply Template**, **Save as Template**, **Print Labels** (opens label printing with the saved variants listed; unsaved changes must be saved first).
- **Admin → Variant templates**: create, edit, duplicate, rename, archive templates; optional starting points (Cotton Cushions, Clothing, Travel Purses, One Size); reusable size/colour/material abbreviations that can be edited or disabled. No template, abbreviation, price or weight has been created in live data.
- **New products**: when the chosen category has templates, they are offered ("Apply … template? / No Thanks") and previewed; never applied automatically.
- **Narrow screens**: compact rows (photo, name, price, stock, actions) that expand to all fields.

## SKU rules now in force

- A saved product or variant SKU never changes when names, categories, design, colour, labels, photos, prices or weights change — in the editor, bulk edits, undo/restore and CSV updates.
- New products: the suggested SKU follows category, design and colour until you type your own or save.
- **Regenerate SKU** (Inventory tab) shows existing SKU, proposed SKU, each variant's SKU/barcode before and after, lets you choose whether variant prefixes follow, and needs confirmation.
- **Change SKU…** on a variant unlocks its SKU; saving shows old and new and needs confirmation.
- Renames are in place: same variant, stock and history; the old barcode keeps scanning and the item is flagged for a new label.
- New variants: explicit/template suffix first; recognised metric sizes (`50 x 50 cm / 20" x 20"` → `50X50`); clothing sizes (`S/M` → `SM`, `L/XL` → `LXL`, `One Size` → `OS`); abbreviations. No silent numbering or truncation; clashes with products, active or inactive variants, old barcodes and unsaved rows are shown on the row and block saving.

## Safety

- Saving a product can no longer overwrite variant stock changed meanwhile by a sale, transfer or count.
- A variant with stock, reserved or damaged units at any location, a checkout hold, an open order or a parked till basket cannot be deactivated; the reason and location are shown. Enforced again at the moment of saving.
- Inactive variants are listed under "Show inactive variants" and reactivated with their original SKU, stock record and history; generator and templates offer reactivation instead of a duplicate.
- Bulk stock edits on products with variants are refused (use the per-location panel).
- CSV: variant SKUs and order in the file are kept; a blank SKU is matched only by an unambiguous label; a file that leaves out a saved variant, or cannot be matched reliably, is rejected with the reason; row position is never identity.
- Till: variants are listed in the editor's order.

## Existing seven-variant SKU audit (nothing changed)

| Product | Parent SKU | Variant label | Existing SKU = barcode | Proposed corrected SKU | Shop | Studio | Historic transactions | Reprint if corrected |
|---|---|---|---|---|---|---|---|---|
| Esme Dress, Fine Check - Charcoal | WD-FC-C-1 | S/M | WD-FC-C-1-SM | none needed | 1 | 0 | opening stock only | — |
| Esme Dress, Fine Check - Charcoal | WD-FC-C-1 | M/L | WD-FC-C-1-ML | none needed | 2 | 0 | opening stock only | — |
| Feather Cushion - Fuchsia Red | CC-F-FR-15 | 50 x 50cm / 20" x 20" | CC-F-FR-15-50X520X20 | CC-F-FR-15-50X50 | 1 | 0 | stock entry only, no sales | yes |
| Feather Cushion - Fuchsia Red | CC-F-FR-15 | 60 x 60cm / 24" x 24" | CC-F-FR-15-60X624X24 | CC-F-FR-15-60X60 | 1 | 0 | stock entry only, no sales | yes |
| Feather Cushion - Fuchsia Red | CC-F-FR-15 | 60 x 40cm / 24" x 16" | CC-F-FR-15-60X424X16 | CC-F-FR-15-60X40 | 1 | 0 | stock entry only, no sales | yes |
| Small Stem Travel Purse – Vetiver | TP-SS-V-1 | Small (18x11x2cm) | TP-SS-V-1-S | none needed | 0 | 0 | yes: 2 till sales, 8 ledger entries | — |
| Small Stem Travel Purse – Vetiver | TP-SS-V-1 | Large (21x15x2cm) | TP-SS-V-1-L | none needed | 3 | 0 | yes: 3 till sales, 6 ledger entries | — |

No label has been recorded as printed for any of the seven. No website order lines reference them. A correction of the three Feather SKUs would keep each variant, its stock and history, keep the old code scanning, and flag a new label. Feather Cushion remains hidden from the website.

## Evidence

**Running app, isolated test product (created and removed for the test):** template created from a starting point with a category; suggestion offered on a new product and applied after preview (three ordered drafts, SKUs `-50X50`, `-60X60`, `-60X40`, zero stock); three rows of 74–75 px visible together; inline price and label edits with Enter/Escape; label change left the SKU unchanged; count at The Shop recorded and shown; deactivation of the stocked variant blocked naming "3 in stock at The Shop"; duplicate added below with zero stock and a clash shown until relabelled; zero-stock variant deactivated, listed inactive and reactivated as the same record; generator previewed 15 combinations and skipped an existing one; bulk weight changed only the two selected rows; thumbnail opened the shared Media Library; confirmed SKU change kept the same variant, created the old-barcode alias and flagged a reprint; reorder saved; optional column shown and reset; one expanded row at a time with barcode; label printing opened with the variant listed; direct link expanded the linked variant; design change left the product SKU unchanged; Regenerate SKU previewed and applied with variant prefixes, stock intact; narrow screen (390 px) without sideways scrolling.

**Database, same test product:** an out-of-date stock figure saved over a variant was ignored (stock stayed 3, no ledger entry); removing a stocked variant was refused.

**Automated:** 325 tests pass (29 new for SKU rules, identity on save, CSV matching, generator, bulk edits, weights, columns, templates). Independent code review: no critical or high findings.

**Reconciliation:** products, product SKUs, variants, variant identities/barcodes/order, stock levels, ledger, barcode aliases, media usages and assets, Hero slides, till sales, orders and categories are byte-for-byte identical to the baseline taken before the work. Media rollout flags unchanged (reuse on; consolidation, deletion, purge off).

## Not exercised in the running app

- CSV export and re-import of a variant product (rules covered by automated tests only).
- The till screen showing the new order (the catalogue change is applied; a live till session was not opened).
- Changing a main photograph with inherited variants, and a variant with its own photograph (inheritance logic is unchanged and stores no copy; not re-run in the browser this time).
- Drag-and-drop ordering and dropping a file on a thumbnail (menu ordering and the shared upload path were used instead).
- A real concurrent till sale (simulated at database level as above).

## Notes

- Stock typed for **simple** products (no variants) in the Inventory tab still behaves as before.
- Product duplication still copies stock figures as before; only variant duplication was changed.
- Media Library Phase 5B and Step 1 uploads are reused unchanged; Steps 2A/2B, Phase 6, consolidation and automatic deletion remain on hold.

## Final refinements, 2 January 2027
337 tests passed. Actual browser CSV round trip (including split inventory), inherited-image change/reopen, native row dragging, storefront preview ordering, simple/variable duplication/cancellation/address collision, combined SKU/free-price confirmation, per-location counts/transfers, stale editor saves, reserved/damaged rejection and shared previews checked. File/DataTransfer thumbnail drop and repeated reuse passed; native OS file dragging, unlocked till order and a real financial concurrent sale remain unverified. Four fixtures and two CSV batches removed. All accepted baseline fingerprints reconciled exactly. Final report and real example CSV delivered in Files. Media holds unchanged.
