# Central Media Library — Phase 5B administrator review

## Working interface

Admin → Media Library now opens directly into photograph browsing. Uploads and Storage & Statistics open separately. The compact toolbar, collapsible category/folder sidebar, grid/list views, thumbnail slider, advanced filters and photograph details retain the existing Tallentire House styling.

The library uses live product categories and ancestors, reliable website usage collections, separate Unassigned and Without Manual Folder collections, and independent nested manual folders. No product categories were created. Folder create/rename/move/delete, media add/move/remove, multiple memberships and bulk selection operate on virtual organisation only. Folder deletion retains photographs and moves child folders up one level; circular relationships are blocked.

Photograph details show meaningful usages and specific editor links before collapsed technical information. Main/gallery links open the actual product on Images; variant links open Variants and identify the relevant variant. Hero/category links target the relevant entry. Returning retains search, folder, selection and scroll. Preferences are stored per administrator.

Shared selectors have Suggested Images, All Media and Upload New tabs, grouped photograph entries, folder navigation, current-assignment detection and gallery multi-selection. Selecting a photograph family already in the gallery is blocked. Variant editors retain explicit photos and offer Use main product image with an inherited preview. Existing CSV resolution semantics and Bulk Photos ADD behaviour remain unchanged.

## Before and after

Counts include the three protected acceptance fixtures retained from the previous phase.

| Measure | Before Phase 5B | After Phase 5B |
| --- | ---: | ---: |
| Registered assets | 128 | 128 |
| Registered versions | 128 | 128 |
| Derivative records | 225 | 225 |
| Distinct registered physical file URLs | 353 | 353 |
| Visual browsing entries | 128 | 64 |
| Source-verified responsive families | 0 grouped across assets | 10 |
| Exact-original duplicate groups | 0 visually grouped | 3 |
| Unverified single CDN entries | 81 | 11 |
| Automatically generated distinct display names | 0 | 63 |
| Visual entries automatically organised by product category | no navigation | 30 |
| Needs Review entries | no dedicated collection | 21 |

The earlier migration inventory counted 336 pre-existing physical files. The present registered metadata includes the three previously retained acceptance fixtures and their representations. Phase 5B created no physical media files and retained all existing URLs.

“Unverified single CDN entries” is not an asserted count of visually similar families: uncertain images remain individually visible. Needs Review also includes neutral-name images without reliable descriptions.

## Verified grouping and naming

- The three square Feather Cushion – Fuchsia Red originals have the same SHA-256: `8a8cad9e3181a4b5d47906fe8584b5be33e6b9e0904dcfea018a17535586c3cb`. The rectangular original has a different hash. Searching CC-F-FR-15 now displays Square and Rectangle only.
- Square combines the main gallery assignment and the explicit 50×50 / 60×60 variant assignments as three logical usages, not five duplicated JSON/normalised references. Rectangle retains its explicit 60×40 usage. Shape labels use actual variant measurements, never image-canvas shape.
- Kutch Early Visit, Checking Bedspread Design and Indigo Dyeing are grouped from actual responsive-picture definitions in the existing Our Story page, not filename similarity. Ten source-proven editorial families were grouped. Individual records, resolutions, formats, URLs and hashes remain accessible.
- Lecce Cotton Canvas – Sugar Coral – 01 replaces the visual `0.jpg` name while preserving `/products/lecce-cotton-canvas-sugar-coral/0.jpg`.
- Automatic names are computed reversibly; manual names remain manual. Undo restores the stored legacy name without changing physical filenames or aliases.
- All 125 pre-existing original/legacy-master downloads were inspected and matched their recorded hashes; dimensions/formats were recovered from those exact files. Unknown original filenames remain unknown.

## Acceptance checks performed

- Actual signed-in browser: immediate photograph browsing, live Home → Fabric by the Metre → Cotton Canvas hierarchy, meaningful Lecce name, editorial family grouping, square/rectangular cushion entries and distinct usage labels.
- Actual signed-in browser: specific product Images/Variants links, correct product editor, selector tabs and already-assigned detection, original download, search return and separately verified scroll return.
- Actual signed-in browser: create two uniquely scoped virtual test folders, add grouped square photo, move membership, remove membership, delete test folders; no test folders remain.
- Desktop and 390×844 phone screenshots reviewed; photograph loading was explicitly checked before final image screenshots. Upload panel, mobile navigation drawer, statistics, Bulk Photos ADD/pause controls and shared Hero entry were exercised.
- Full automated suite: 43 files, 276 tests passed. Four existing migration audit tests passed.
- Independent review found one high-severity metadata issue. Fixed: details save only changed fields; hidden group-member tags are retained; explicit rename and protect actions remain group-wide. Focused tests cover changed-fields-only behaviour.

## Preservation reconciliation

All media IDs, versions, derivatives and technical usage counts remain unchanged. No product/variant/gallery/Hero assignments were changed by organisation or grouping. No inventory, price, weight, category, publication or CSV semantics were changed by this phase.

The original 303-row baseline differs in four rows. Feather Cushion and its three variants already had updated timestamps at 07:12 UTC, before this request. During verification, Feather Cushion’s website visibility was observed as false rather than the original baseline’s true. The available evidence does not establish who changed it; this phase’s media actions do not write website visibility, and it was not reset. No original media assignments, weights or stock differences were found.

Consolidation, permanent deletion and automatic purge remain false. Recycling remains blocked. Protected/unassigned files stay retained; no new retention execution was enabled.

## Remaining scope and verification limits

This is an administrator-review delivery, not final Phase 6 acceptance.

- Needs Review provides comparison plus manual confirm/reject/reverse controls. It does not yet compute visual-similarity suggestions or automatically propose uncertain families; no visually distinct unknown photo is hidden.
- Suggested Images currently uses reliable SKU/name/alias search; full ranked cross-product recommendation and optional cushion-size matching remain limited. Inherited usage is clearly labelled, but every requested selector badge is not yet distinct (for example Used by another variant versus Main product image).
- Folder breadcrumbs are a readable path rather than clickable ancestor segments. Folder drag/drop is implemented but not exercised in the browser; add/move/remove controls were exercised.
- Large logical operations process sequential batches of 100 with overall progress and failed-batch retry. A 250-item batch test passed; thousands-of-assets live load testing was not performed. Compare/group confirmation is deliberately bounded to visible selections.
- Unknown upload dates are not invented. Registered dates are shown separately; available representation links open files, while original/best-available download was actually tested.
- Unrelated existing Clothing header hydration mismatch and an external browser resource 404 were observed and left unchanged. They did not prevent the verified media flows. No new same-origin resource failures occurred.
- Fresh Bulk Photos live attachments, full CSV round-trip through the browser, checkout and POS selling flows were not repeated in this phase; existing automated preservation/import tests passed.
- Video expansion, global replacement, physical consolidation, recycling/deletion/purge and Phase 6 remain on hold.

## Screenshots

Companion screenshots show the loaded main library, real category browsing, the two Feather Cushion compositions, the information panel, the specific product editor, statistics and the phone navigation/library.
