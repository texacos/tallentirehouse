# Product Variant Editor Redesign and Variant Templates

Nothing in the app or its data has been changed. This plan follows an audit of the current editor, saving rules, stock, codes, spreadsheets, till, labels and the Media Library.

## What the audit found

- **Two variant records exist.** The editor edits a list saved on the product; a database rule mirrors it into the per-variant stock records used by the till, labels and stock by location. The two are matched **by SKU**, and the list order becomes the variant order. A variant removed from the list is switched off, never deleted, so its history stays.
- **Live data is small:** 113 variant records, of which 7 are real variants across 3 products; the rest are the single default record of simple products.
- **SKUs are rebuilt on every save** from the initials of the size label. This is the cause of `CC-F-FR-15-50X520X20`: the label `50 x 50cm / 20" x 20"` is read as 50, X, 5 (first character of "50cm"), 20, X, 20. Clashes are currently resolved by silently adding a number.
- **Consequence:** simply correcting the generator would rename existing SKUs and barcodes the next time a product is saved. The saving rule must change first so stored SKUs are kept.
- **Barcodes** always equal the SKU (database rule); old codes stay scannable as aliases and flag a label reprint. No change needed.
- **Weight fallback, image inheritance, Media Library selector, Suggested Images, duplicate prevention and deep links** (`edit`, `tab`, `variant`) already exist and will be reused as they are.
- **Duplicate (Clone)** currently copies the stock figure. This will be corrected to zero.
- **Till** lists variants by SKU, not by the editor's order.
- **Label printing** has no way to open with variants pre-selected.
- **Stock typed in the Variants tab** is saved as a total and the difference is posted to the product's default receiving location (existing behaviour, known limitation for stock split across Shop and Studio).

## Proposed desktop layout

```text
[+ Add Variant] [Generate] [Apply Template] [Save as Template] [Bulk Edit] [Print Labels] [Columns]
3 variants · 3 in stock                                            ● Unsaved changes
┌──┬──┬──┬──────┬─────────────────────────┬──────────────────┬───────┬───────┬──────────┬───┐
│☐ │⋮⋮│ ›│ Photo│ Size / Label            │ SKU              │ Price │ Stock │ Weight   │ ⋯ │
├──┼──┼──┼──────┼─────────────────────────┼──────────────────┼───────┼───────┼──────────┼───┤
│☐ │⋮⋮│ ›│ [🔗] │ 50 x 50 cm / 20" x 20"  │ CC-F-FR-15-50X50 │ 39.00 │   1   │ 0.17     │ ⋯ │
│☐ │⋮⋮│ ›│ [🔗] │ 60 x 60 cm / 24" x 24"  │ CC-F-FR-15-60X60 │ 45.00 │   1   │ 0.25     │ ⋯ │
│☐ │⋮⋮│ ›│ [  ] │ 60 x 40 cm / 24" x 16"  │ CC-F-FR-15-60X40 │ 38.00 │   1   │ 0.21 ↩   │ ⋯ │
└──┴──┴──┴──────┴─────────────────────────┴──────────────────┴───────┴───────┴──────────┴───┘
[+ Add another variant]
```

- Rows about 68 px with a 60 px uncropped thumbnail; sticky heading; active row highlighted; changed rows marked.
- Colour and Material columns appear automatically when any variant has a value; the Columns button shows or hides optional columns and is remembered per administrator. A hidden column with an error is shown again.
- 🔗 marks a photo inherited from the main product image; ↩ marks a weight taken from the product ("Using product weight"), shown lighter and never written into the variant. A warning appears when both weights are missing. "Set product weight to heaviest variant" shows the proposed figure before applying.
- Thumbnail menu: Choose from Media Library, Upload New Image, Use Main Product Image, View Full Size, Remove Custom Image. Dropping a file on the thumbnail uploads through the existing shared upload path. Removing only detaches.
- Row menu (⋯): Edit Full Details, Duplicate Variant, View Barcode, Print Barcode Label, Copy SKU, Remove Variant (with confirmation).
- Tab / Shift+Tab move between fields, Enter confirms without saving the product, Escape restores the field.
- Drag handle plus "Move up / Move down" in the row menu for ordering.

## Expanded row

One row open at a time, collapsed by default, opened automatically from a Media Library usage link. Shows a larger photo, full label, colour, material, SKU with its suffix, barcode preview, weight source and stock by location (read-only). Collapsing never discards typed values.

On narrow screens each variant becomes a compact card (photo, name, price, stock, menu) that expands to all fields.

## Generate Variants

A dialog with value lists for Size, Colour and Material (typed or pasted, comma separated), optional short code per value for the SKU, default price and weight, and image inheritance. It previews every combination (5 sizes × 3 colours = 15), marks those that already exist as "Already exists — skipped", lets combinations be unticked, shows each proposed SKU and any clash, and states "12 new variants will be added" before confirming. Results are unsaved draft rows with zero stock.

## Templates

A "Variant templates" screen under Admin → Products: list with name, categories, number of variants and status; Create, Edit, Duplicate, Rename, Archive. Each template holds ordered rows (label, size, optional imperial measurement, colour, material, SKU suffix, default price, default weight) and an image-inheritance preference. "Save as Template" from a product lets the administrator tick which attributes to include and never stores IDs, stock, full SKUs, barcodes or photos.

Applying a template previews additions and conflicts and adds missing variants only. When a category with templates is chosen on a **new** product, a prompt offers them; nothing is applied automatically, and changing the category of an existing product never touches its variants. Templates are copied at the time of use, so later template edits do not affect products.

No templates or demonstration variants will be created in live data; the examples in the brief (Cotton Cushions, Clothing, Travel Purses, One Size) are offered as ready-to-save starting points inside the "Create Template" form only.

## SKU rules

- **Saving keeps every stored SKU exactly.** Only blank (new) variants receive a generated SKU.
- When the product SKU itself changes (for example after a category change), each variant keeps its own suffix and only the front part follows, through the existing in-place rename that preserves IDs, stock and old barcodes as aliases.
- New generator: an explicit suffix wins; dimensions such as `50 x 50 cm / 20" x 20"` give `50X50` (anything after "/" or in brackets is ignored); otherwise initials as today; colour and material codes come from the administrator's short codes.
- A manually typed SKU is kept on later edits.
- Clashes with other products, variants or unsaved rows are shown on the row and block saving. No silent numbering, no truncation.
- Existing SKUs, including Feather's three, stay as they are unless you ask for a specific change.

## Bulk editing

Selecting rows shows a bar with the count and: set price, raise or lower price by a percentage, set weight, colour, material, assign one Media Library photo, revert to main image, print labels, remove. Each action previews before/after for the selected rows and changes the draft only. No bulk stock changes. Prices stay in USD with existing rounding applied where it applies today.

## Database changes (small, additive)

1. New `variant_templates` table (name, category list, rows, options, archived flag) restricted to owner/admin.
2. One new field on the administrator preferences for remembered variant columns.
3. Till catalogue lists variants in the editor's order instead of by SKU (display order only).

No change to products, variants, stock, ledger, barcodes or media tables, and no data rewrite.

## Reused as is

Media Library selector and Suggested Images, shared upload with duplicate check, image inheritance and weight fallback helpers, barcode preview, label search and print designs, in-place SKU rename, product save and validation, CSV import/export, deep links.

## Spreadsheets, till and labels

- CSV keeps the same columns. Variant order and SKUs in the file are now kept as written (today they are regenerated); a blank SKU is generated; an unknown clash rejects the row with a reason.
- Till lookup, scanning and stock rules are untouched.
- "Print Labels" opens the existing label printing with the chosen variants pre-selected.

## Phases

1. **Safety base:** record a baseline of all products, variants, stock and media usages; change saving to keep stored SKUs; tests proving an unchanged save alters nothing.
2. **Compact table:** table, columns, inline editing, keyboard, expanded row, image menu, weight indicators, row menu, Duplicate fix, ordering, narrow-screen cards, deep link.
3. **New SKU generator and clash display** for new variants.
4. **Generator and bulk editing.**
5. **Templates and category suggestions.**
6. **Till order, label pre-selection, CSV round trip.**
7. **Acceptance:** all 18 tests from the brief on isolated fixture products, desktop and narrow screen, automated tests, then reconciliation against the baseline and removal of fixtures.

Each phase is separately committed and can be reverted; the three database additions are reversible without touching existing rows.

## Limitations and decisions for you

1. **Stock in the table.** I propose keeping it editable per row exactly as today, with no bulk stock action. The existing limitation remains: a changed figure is posted to the product's default location. Making each change an explicit adjustment at a chosen location is a larger, separate piece of work.
2. **Removing a variant with stock or sales.** I propose a stronger confirmation naming the stock on hand; the variant is switched off, not erased, as today.
3. **Feather Cushion SKUs.** Left unchanged by default. They can be corrected to `-50X50`, `-60X60`, `-60X40` on request; old labels would keep scanning.
4. **Colour and size short codes** live in the generator and templates, not in a separate global list, unless you prefer one.
5. **Till order** needs one small database change; it can be skipped if SKU order at the till is acceptable.
6. Media Library Phase 5B and Step 1 uploads are reused unchanged; Steps 2A/2B, Phase 6, consolidation and automatic deletion stay on hold.

## Approved amendments (2 Jan 2027)

Approved with amendments, which override the text above where they differ: saved SKUs are permanent (variant prefixes follow a parent change only after a preview and confirmation); the seven existing variants are reported, not corrected; variant stock is read-only with a per-location panel; deactivation is blocked by stock or open dependencies and inactive variants can be reactivated; dimensional and clothing suffix rules are exact rather than generic; reusable abbreviations are administrator-managed; CSV never uses row position as identity. Full rules are recorded in project memory.
