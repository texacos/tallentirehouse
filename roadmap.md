# Roadmap — POS
- [x] Add a clear outstanding-amount button for initial and partial till payments; format payment entry with comma separators (15 tests passed; live payment-screen check requires till PIN)
- [x] Structured personal/company customer details with shared phone/email validation and saved fields
- [x] Move refund limit directly beneath refund amount and verify customer entry
- [x] Add and verify new customer entry when choosing refund store credit
- [x] Split inventory display and quantity transfers on product Inventory page
- [x] Restrict Shop till stock and basket validation to Shop inventory only
- [x] Product storage dropdown with Studio fabric-category defaults and Shop defaults for other products
- [x] Phase 2 data: categories, variants, locations/register, stock per location, staff roles
- [x] Webshop/admin read categories and stock from database
- [x] Staff management screen; category editor in admin
- [x] Till prices from USD with editable rounding and EUR exchange rate
- [x] Till screen: secure PIN unlock, product/variant selection, metre quantities, basket and held baskets
- [x] Verify till pricing and PIN flows
- [x] Studio fabric catalogue available at till; physical transfers required before sale
- [x] Till payments (cash, card, bank transfer), VAT rules, receipts, Shop stock deduction
- [x] Online orders deduct Shop first, then Studio
- [x] 15-minute website checkout stock hold
- [x] Till refunds and returns (14-day window, restock to Shop, original method or store credit, manager PIN for no-receipt), gift vouchers and store credit (never expire), saved customers
- [x] Daily opening/closing: float, cash count per currency, card terminal check, manager PIN over LKR 1,000, Z-report, Admin → Daily closings
- [x] Reports dashboard, Excel export, profit and loss, VAT by payment type, monthly owner email
- [ ] Zoho Books export (waits until Zoho Books is set up)
- [ ] Period closing (later)
- [x] VAT treatment approved by accountant
- [x] Rounding: LKR 50, EUR 1, editable in Currencies
- [x] Make variant stock editable directly in the product Inventory tab and verify saving
- [x] Filter the till catalogue by available Shop stock before pagination and counting
- [x] Allow checkout for scheduled products whose go-live time has passed
- [x] Till item and whole-bill quick/custom discounts, with receipt and VAT integration
- [ ] Year-end stock count and accounting export (later stage), including damaged stock: list of damaged items (product, qty, location, date, reason) in the export, and actions to repair-and-return to sellable stock, write off, or sell as second, each recorded in stock history

- [x] Admin → Printing: receipt designer, label designer, label printing (done 6 Dec 2026)
- [x] Remove the browser's “Slip” title and size till print pages to receipt content; verified signed-in print button and single-page PDF length (physical Epson cut still needs a sample print)
- [ ] Later: direct Zebra printing, larger shelf/bolt labels, email receipts (after the system is running)

# Roadmap — Clothing (Taylored Living)
- [x] Clothing categories, garment styles (Admin → Garment styles), main category picker, textile technique, CSV columns
- [x] Clothing landing, category and style pages; Clothing menu
- [ ] Add campaign and garment photos and real style texts (waits on owner)
- [ ] Our Clothing Story pages: About Taylored Living, A Family Thread (after clothing section is running)
- [ ] Interior Design page and top-menu link (after clothing section is running)

# Roadmap — Bulk Photos
- [x] Add image-only atomic attachment, persistent duplicate/resume records, and admin-only access
- [x] Add folder/files/drop validation, thumbnails/exclusions, ADD/confirmed REPLACE, progress/retry/CSV
- [x] Verify controlled batch ordering, repeat/variant/unmatched behavior and unrelated-data integrity; 232 tests passed, preview uploads/CSV/phone layout and lost-response replacement recovery checked; temporary test products/files removed

# Roadmap — Central Media Library current gate
- [x] Phase 1: private foundation, assignment/settings snapshots, recoverable detachment and physical deletion protection
- [x] Phase 2: repeatable read-only migration dry-run; 336 files hashed, current references checked, no registration
- [x] Verify safety: 242 tests, browser detachment/Hero/Bulk Photos entry checks, live snapshot triggers and unchanged baselines; report saved
- [x] Approved registration: repeatable catalogue registration, reconcile against baseline before dependent work
- [x] Review workspace: Media Library, protection/aliases/folders/storage/video, shared selectors and upload integrations
- [ ] Additional video metadata/automatic posters and large-video range delivery (outside currently verified 8 MB/manual-poster interface)
- [ ] End-to-end isolated product attachment/CSV/checkout/POS acceptance (requires scoped fixture setup and till access; not claimed complete)
- [x] Original-byte preservation across product, variant, Bulk Photos and Hero uploads
- [x] CSV media matching and isolated automated Feather Cushion inheritance acceptance
- [x] Consolidated verification report and administrator testing access; Phase 6 remains gated

# Roadmap — Phase 5B Media organisation
- [x] Reversible verified visual grouping, meaningful naming and distinct human-readable usage
- [x] Automatic category/website organisation, manual folder operations and administrator preferences
- [x] Compact photo-first library, sidebar, toolbar, detail panel and improved selector
- [x] Specific editor deep links and retained browsing context
- [x] Safe sequential large selections, progress and retry
- [x] Automated/browser acceptance, baseline reconciliation, screenshots and consolidated report (administrator-review delivery; documented limits remain)
- [ ] Phase 6 / destructive cleanup (held for administrator review)
- [ ] Later refinement: ranked suggestions/uncertain-family proposals, full selector badges and clickable folder breadcrumbs (requires administrator review of Phase 5B)

# Roadmap — Image storage audit and final refinements
- [x] Audit Feather square families and website-wide image generation/delivery
- [x] Verify isolated shared-image reuse and report compatibility limits
- [x] Refine size options, fixture visibility, two-line names, category breadcrumbs and recent uploads
- [x] Verify interface/tests, reconcile preserved data, and present safe optimisation/consolidation proposal

# Roadmap — Pre-migration upload reliability (approved Step 1 only)
- [x] Fresh baseline and historical consistency checks
- [x] Shared authenticated preflight, complete manifests and safe concurrent/interrupted recovery
- [x] Durable folder/Bulk Photos resume, predictable sequential performance and transfer metrics
- [x] Responsive main basket and trusted absolute URL sources
- [x] Isolated automated/browser acceptance, storage/transfer measurements and reconciliation report
- [ ] Step 2A colour/privacy and Step 2B shared archival storage (separate approvals required)

- [ ] Full several-thousand-photo upload timing and peak memory (requires the actual migration collection; small representative checks and 2,000-file selection verified)

# Roadmap — Product Variant Editor Redesign (approved with amendments, 2 Jan 2027)
- [x] Phase 1: baseline + permanent SKU identity, stock-overwrite protection, guarded deactivation
- [x] Product SKU frozen after first save; "Regenerate SKU" with preview and confirmation (editor, bulk edits, CSV)
- [x] Seven-variant SKU audit report (no corrections)
- [x] Phase 2: compact variant table (columns, inline edit, image menu, weights, stock panel, ordering, inactive variants, narrow screens, deep link)
- [x] Phase 3: new SKU generator + clash display
- [x] Phase 4: Generate Variants + bulk editing
- [x] Phase 5: templates, abbreviations, category suggestions
- [x] Phase 6: till order, label pre-selection, CSV identity rules
- [x] Phase 7: acceptance tests, browser checks, reconciliation, report
- [ ] Owner review of the seven-variant SKU audit (no corrections made)
- [x] CSV round trip, saved main-image inheritance and real variant dragging checked on isolated fixtures
- [ ] Till display order verification waits on authorised staff PIN access; no financial test sale allowed

# Roadmap — Variant final refinements and inventory safeguards
- [x] Compact inherited-weight display, touch explanation, USD heading and larger shared photo preview
- [x] Intelligent transfer source, reserved/damaged/held availability and simple-product location-specific safeguards
- [x] Template inherited/missing/zero distinction and publication confirmation (including combined SKU rename)
- [x] Draft-only zero-stock product duplication, optional shared photographs, cancellation, address collision guard, all entry points
- [x] Isolated CSV round trip with split stock, image inheritance, actual row dragging, storefront preview order, file-drop handler and stale saves
- [x] Full test suite (337 passed), build OK, fixture cleanup and all accepted baseline fingerprints reconciled
- [x] Completion report and exported example CSV
- [ ] Actual unlocked till order display waits on authorised staff PIN access; no real financial transaction created
- [ ] Physical desktop file dragging waits on administrator desktop testing (browser File/DataTransfer drop handler and duplicate reuse passed)

# Final CSV migration compatibility
- [x] Trace and fix stale photo/alt pairing without changing live products
- [x] Isolated standard Media Library upload + filename-only browser CSV import/export
- [x] Verify resolver edge cases, blank/update inheritance and inventory safety
- [x] Fresh interface screenshots, concise report, cleanup and preservation reconciliation

# Automatic variant pricing and weight — approved 2 January 2027
- [x] Shared calculations, missing/confirmed-zero safeguards and compatible manual modes
- [x] Stable variant identity through selection, basket/restoration and validated checkout
- [x] Editor, templates/generator, copies and CSV modes
- [x] Honest available starting prices, selected photos/prices and till/label safeguards
- [x] Isolated administrator/storefront tests, example CSVs, screenshots and baseline reconciliation
- [ ] Authorised POS session verification (manual; no staff PIN requests or changes)
