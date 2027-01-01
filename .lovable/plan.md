# Central Media Library

## Goal
Upload images and videos once and reuse them throughout existing admin screens without duplicate originals. Preserve website URLs, product information, inventory, variant shipping weights, Hero behaviour and Bulk Photos.

The audit changed no application, database or media. Implementation starts only after approval.

## Confirmed audit
- Private product and Hero buckets use public image-serving URLs. Products have 400/700/1200 JPEG/WebP derivatives; Hero retains exact 1920 × 1080 geometry and its dedicated ordering/timing/transition controls.
- Shared `ImageUploader` serves galleries, variants and styles. Bulk Photos has SKU matching, numeric order, ADD/confirmed REPLACE, retries/reports and 100-file batches; duplicate checks are target-scoped.
- Exactly 1200 px bulk JPEGs are preserved; other uploads are re-encoded. CSV uses gallery URLs and variant JSON without central resolution. Basket/till already have basic image fallback.
- Category image storage exists without an editing field. Receipt logos are embedded PNGs. Other media lives in static files/CDN pointers; no dedicated collection, artisan, interior or general editorial admin editors exist.
- Live audit: 77 products, 29 gallery references (24 static/5 managed), 5 explicit variant photos in each representation, 10 active Hero slides, no Bulk Photos history. Buckets contain 56 product objects (~9.1 MB) and 99 Hero objects (~15.1 MB), including derivatives. No central media/folder tables exist.

Image removal and Hero replacement/deletion currently delete files; product deletion checks surviving galleries rather than every usage. Safe detachment must precede shared reuse. Code/schema/policies/storage metadata were inspected; full hashing, URL checks and browser acceptance remain for implementation.

## Proposed architecture

```text
Media Library / existing fields / Hero / Products Bulk Photos
                         |
           Shared selector and upload queue
                         |
       Validate → hash/reuse → store → register
                         |
          Explicit image-only attachment
                         |
       Asset catalogue, versions, usage tracking
                         |
 Existing buckets, static URLs and CDN files stay in place
```

One catalogue does not require one bucket. Existing files keep their locations. New general media uses private Lovable Cloud storage. Every upload entry point shares registration and duplicate checks; compatible existing originals are reused across contexts. Context-specific derivatives belong to the original asset.

### Technical details
Add media-only tables for assets (stable ID, editable metadata, current version/recycle state), immutable versions (locator, verified hash, dimensions/duration, format, uploader), derivatives/posters, filename/path aliases, nested folders/multiple memberships, usages/context alt overrides, batches/item reports and saved administrator preferences.

Keep current URL columns/JSON compatible. Image-only attachment functions synchronise URLs and usage records, including both variant representations; supported direct writes also synchronise, with reconciliation detecting omissions. Do not resave unrelated product fields. Index hashes, aliases, folders, usages and searchable category metadata; use database filtering/counts, cursor pagination and installed virtualisation.

Enforce existing owner/admin authority in handlers, database policies and private storage restrictions. POS-only staff retain product-image access, not library metadata. Verify new uploads before making them publicly deliverable; serving reveals no private metadata. Existing public URLs remain public.

## Implementation phases

### 1. Baseline and safety foundation
Capture assignments, gallery order, Hero settings, product/variant non-image fingerprints and inventory totals. Add catalogue and image-only attachment services behind a rollout flag. Convert product, variant, style and Hero removal to detachment; protect product deletion too. Make deletion versus assignment transaction-safe. Keep existing files throughout rollout.

### 2. Non-destructive migration
Enumerate both buckets, static files, CDN pointers, embedded logos and code-backed page media in bounded batches. Group known originals/derivatives without moving anything. Register gallery order, both variant representations, Hero, category/style/template and static-content usages.

Hash existing bytes; report duplicates without consolidation/deletion. Mark unavailable original filenames; missing originals cannot be reconstructed. Provide dry-run and repeatable registration reports covering files, assets, assignments, duplicates, broken references, unassigned files and errors, with checkpoints and an undo manifest.

### 3. Central interface and shared uploads
Add grid/list views, adjustable thumbnails, multi-select, preview/video controls and metadata/usage panel with editable names/alt/description/tags, download/copy URL and editor links. Implement all requested search/filter/sort options and saved preferences. Add nested virtual folders, multiple membership, drag/drop and bulk organisation; automatic category/section discovery supplements manual folders.

Extend the existing queue for images/videos, file/folder selection and nested paths, destination choice, progress, retries and reports. Bulk Photos remains its SKU-attachment mode with numeric order, ADD default, confirmed REPLACE and exclusions. General uploads need no SKU and never silently attach to products.

Server-verified hashes and database claims prevent duplicate races. Reuse exact bulk duplicates, retain aliases, and offer keep-both/reuse/intentional replacement for filename conflicts. Never merge visually similar textiles. Add original downloads and bounded streamed ZIP exports.

### 4. Selector and Hero integration
Selector opens without navigation or lost edits: Upload New / Select from Media Library, compatible types, search/folders/recent uploads, selected-item indication, preview and multiple selection/reordering where supported.

Integrate products, galleries, variants, styles, categories and receipt logos. Add scoped assignments for existing static page/branding media, not full new editorial systems.

Keep Hero controls, assignments and 1920 × 1080 compatibility. Register Hero uploads and reuse compatible library assets without copying originals. Preserve timing, transitions and responsive renditions. Library videos do not silently become supported Hero/product-photo content.

### 5. Inheritance and CSV
Empty variant image means dynamic “Use main product image”; offer inherited preview, select/upload and remove-custom/revert. Never copy the main URL to inheriting variants. Share image resolution across editor, shop/detail, basket, checkout and both till paths; preserve explicit photos and shipping weight fallback.

Resolve CSV in order: stable ID, existing URL, exact relative path, unique filename/alias. Preview matches and report missing/ambiguous references before import. Preserve gallery order, variant JSON, external URLs, SKU/blank-cell/inventory/publication rules. Never re-download known media. Export stable references and inherited versus explicit assignments.

Optional cushion matching requires reliable product/category identity: 50x50 square may serve 60x60; 60x40 needs its own rectangular photo. Explicit assignments win; unrelated products are excluded.

### 6. Originals, replacement and recovery
Store original bytes/profiles unchanged. Generate separate non-upscaled, aspect-preserving JPEG/WebP thumbnails and context renditions. No crop, colour enhancement, distortion or background removal; verify textile/profile fixtures before trusting browser-generated derivatives.

Support browser-compatible MP4/WebM playback/posters; report unsupported codecs. No transcoding/adaptive streaming service is included.

Replace here changes one assignment. Replace everywhere previews all usage, creates a recoverable immutable version and updates supported references atomically. Code-backed slots must be writable or block global replacement. Versioned URLs and query invalidation prevent stale display.

Recycle unused assets for 30 days with restoration. An event-triggered delayed workflow rechecks state/deadline/usage before expiry—no polling. Retain referenced versions and document version retention before cleanup. Permanent deletion requires a final locked usage check and audit entry. Folder removal changes membership only; legacy static/CDN files remain physically protected.

### 7. Testing and controlled rollout
Test every acceptance criterion: shared reuse, inheritance/overrides, gallery order, Hero/Bulk Photos continuity, nested folders, duplicate races, conflicts, retry, CSV round-trip/reports, external URLs, replacement/cache refresh, recycle/restore and concurrent delete/assign.

Compare inventory/non-image fingerprints; exercise website, preview, till, variant weights, receipt/label output and direct role restrictions. Test tens-of-thousands pagination/search with synthetic metadata and desktop/narrow layouts. Roll out pilot → registration → selectors → replacement/deletion, with reports at each gate.

## Limits, costs, dependencies and rollback
Keep Bulk Photos at 100 files, 8 MB per photo, 30 gallery images and one custom variant image. Proposed general safeguards: resumable 100-file chunks, 100 MB per video, 250 MB active chunk; queue larger selections. Verify storage limits and workflow allowances first: these are proposed limits, not current settings.

Originals, derivatives, retained versions, queries, video delivery/downloads and recovery runs increase Lovable Cloud costs. Initial duplicates remain, so immediate savings are not promised. No new external processing service is required; later transcoding needs separate permission/cost review. Folder-drag/codec support varies: provide picker fallback and per-file errors. Large ZIP downloads require streaming and browser tests.

Rollback disables new entry points/selectors, restores assignment/settings snapshots and leaves legacy URLs/files untouched. Registration undo removes only new metadata. Code rollback does not reverse database changes; reverse additive changes explicitly after checking dependencies. Destructive cleanup remains disabled until final acceptance. Full new editorial/collection/artisan/interior editors and physical legacy consolidation are excluded.
