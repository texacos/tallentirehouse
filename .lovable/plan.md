# Central Media Library

## Goal
Upload images and videos once and reuse them throughout existing admin screens without duplicate originals. Preserve website URLs, product information, inventory, variant shipping weights, Hero behaviour and Bulk Photos.

The audit changed no application, database or media. Implementation starts only after approval.

## Confirmed audit
- Products use the private `product-images` bucket, public serving URLs and 400/700/1200 JPEG/WebP renditions. `ImageUploader` serves product galleries, variants and Garment styles.
- Hero has a separate private bucket and dedicated screen: exact 1920 × 1080 images, activation, ordering, timing and transitions. Preserve these.
- Bulk Photos already supports exact SKU filenames, numeric order, ADD/confirmed REPLACE, validation, retries and reports in 100-file batches. Duplicate detection is per product/variant, not global.
- Bulk preserves exactly 1200 px JPEGs; larger files and regular uploads are re-encoded. CSV uses pipe-separated galleries and JSON variants, without a central resolver.
- Website basket and till already fall back to the product image; detail gallery includes explicit variant photos. Category image fields exist but are not editable in the current category screen. Receipt logos are embedded resized PNGs.
- Other media includes static product files and CDN pointers for About photos and signature logos. There are no dedicated collection, artisan, interior-design or general editorial admin editors. Do not create full new editors as part of media integration.
- Live audit: 77 products, 29 gallery references (24 static/5 managed), 5 explicit variant photos in each representation, 10 active Hero slides and no Bulk Photos history. Storage has 56 product objects (~9.1 MB) and 99 Hero objects (~15.1 MB), including derivatives. These are not unique photographs. No central media/folder tables were found.

Critical conflict: image removal immediately deletes files without complete usage checking; Hero replacement/deletion deletes files too. Product deletion only checks surviving galleries. Convert all these paths to safe detachment before shared reuse.

Evidence covers code, schema, storage metadata and policies—not full-file hashes, every URL or browser workflows. Migration and acceptance tests cover these outstanding checks.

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
Add Media Library navigation with grid/list views, adjustable thumbnails, multi-select, full preview/video controls and information panel: metadata, original download/copy URL, editable names/alt/description/tags, memberships and clickable usage locations.

Implement requested search/filter/sort options across filenames/aliases, product/SKU/variant/category, folders/tags/alt, media type, used/unused/unassigned, duplicates, section, upload date, format, orientation, size, dimensions and usage count. Save view/sort preferences. Support nested virtual folders, rename/move, drag/drop, multiple membership and bulk organisation. Automatic category/section discovery supplements manual folders using actual website categories.

Extend the existing queue for images/videos, multiple files, drag/drop and nested folders preserving relative paths, with destination choice, per-file/overall progress, retries and reports. Products Bulk Photos remains the SKU-attachment mode of the same service, retaining numeric order, ADD default, confirmed REPLACE and exclusions. General uploads need no SKU and do not silently attach to products.

Server-verify hashes and claim uploads with database uniqueness against duplicate races. Reuse exact bulk duplicates and retain aliases; same filename/different content offers keep both, reuse or intentional replacement. Never merge visually similar textile images. Add original downloads and bounded streamed ZIP exports.

### 4. Selector and Hero integration
Selector opens without navigation or lost edits: Upload New / Select from Media Library, compatible types, search/folders/recent uploads, selected-item indication, preview and multiple selection/reordering where supported.

Integrate products, galleries, variants, styles, categories and receipt logos. Add scoped assignments for existing static page/branding media, not full new editorial systems.

Keep Hero controls, assignments and 1920 × 1080 compatibility. Register Hero uploads and reuse compatible library assets without copying originals. Preserve timing, transitions and responsive renditions. Library videos do not silently become supported Hero/product-photo content.

### 5. Inheritance and CSV
Empty variant image means “Use main product image”; show inherited preview with select/upload/remove-custom/revert controls. Never copy the main URL into every inheriting variant. Share effective-image resolution across editor, shop/detail, selection, basket, checkout and both till catalogue paths. Preserve explicit images and weight fallback.

Resolve CSV media in order: stable ID, existing URL, exact relative path, unique filename/alias. Flag ambiguous/missing matches; show preview and downloadable matching/error report before import. Preserve gallery order, JSON compatibility, external references, SKU rules, blank-cell behaviour, inventory protection and publication defaults. Existing media URLs never trigger re-downloads. Export stable references and inheritance versus explicit assignment.

Optional cushion matching applies only to reliable product/category identity: 50x50 square can serve 60x60; 60x40 needs its own rectangular photo. Explicit CSV assignments take precedence; no rule applies to unrelated products.

### 6. Originals, replacement and recovery
Store original bytes unchanged, retaining embedded profiles. Generate separate aspect-preserving, non-upscaled JPEG/WebP thumbnails and responsive/context renditions. No crop, colour enhancement, distortion, background removal or unnecessary original recompression. Test textile/profile fixtures: browser derivative processing is not by itself a guarantee of identical colour handling.

Support MP4/WebM playback and poster extraction where the browser can decode the file; report unsupported codecs. No transcoding/adaptive streaming dependency is included.

Replace here changes one assignment. Replace everywhere previews all affected usages, creates an immutable recoverable version and updates supported references atomically. Code-backed slots must be writable or explicitly block global replacement—never partially replace. Versioned URLs and query invalidation prevent stale images.

Recycle only unused assets and allow restoration for 30 days. An event-triggered delayed workflow rechecks usage, state and deadline at expiry, without recurring polling. Retain referenced versions; document replacement-version retention before enabling cleanup. Permanent deletion performs a final locked usage check and audit entry. Folder removal only removes membership. Static/CDN files remain physically protected during initial rollout.

### 7. Testing and controlled rollout
Test shared product/variant reuse, inheritance, overrides, gallery order, Hero continuity, SKU batches, nested folders, duplicate races/conflicts and interrupted uploads/retry. Verify CSV reconstruction/reports, external references, alt overrides, replacement/cache refresh, recycle/restore and concurrent deletion/assignment.

Compare non-image fingerprints and inventory; exercise website, preview, till and variant weights. Test direct anonymous/POS/manager restrictions and owner/admin management; recheck receipt/label output. Use large synthetic metadata sets for tens-of-thousands pagination/search, without uploading thousands of files. Check desktop/narrow layouts in the running app.

Roll out a small pilot, full registration, selectors, then replacement/deletion. Rerun migration reports at each gate.

## Limits, costs, dependencies and rollback
Keep Bulk Photos at 100 files, 8 MB per product photograph, 30 gallery images and one custom variant image. Proposed general-upload safeguards: resumable 100-file chunks, 100 MB per video, 250 MB active chunk; larger selections queue. These are proposals, not verified current global upload limits. Check storage limits and workflow allowances before implementation.

Originals, derivatives, retained versions, catalogue queries, video delivery/download traffic and recovery runs increase Lovable Cloud costs. Initial duplicate copies remain, so immediate storage savings are not promised. No new external media service is required; later transcoding needs separate permission/cost review. Browser folder-drag/codec support varies: provide folder-picker fallback and clear errors. ZIP exports need streaming and browser testing.

Rollback disables new entry points/selectors, restores assignment/settings snapshots and leaves legacy files/URLs intact. Registration undo removes only introduced metadata. Code rollback does not reverse database changes; reverse additive changes explicitly only after checking new usages. Destructive cleanup stays disabled until final acceptance. Full new editorial/collection/artisan/interior editors and physical consolidation of legacy static/CDN assets are outside this implementation.
