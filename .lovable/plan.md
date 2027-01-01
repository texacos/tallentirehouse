# Central Media Library

## Goal
Upload images and videos once and reuse them throughout existing admin screens without duplicate originals. Preserve website URLs, product information, inventory, variant shipping weights, Hero behaviour and Bulk Photos.

The audit changed no application, database or media. Implementation starts only after approval.

## Confirmed audit

| Area | Current state | Proposed treatment |
|---|---|---|
| Product images | Private `product-images` bucket; UUID folders; public serving URLs; 400/700/1200 JPEG/WebP renditions | Reuse storage/serving and add central registration |
| Editor | Shared `ImageUploader` for product galleries, variants and Garment styles | Extend with the universal selector |
| Hero | Private `hero-slides` bucket; dedicated screen; exact 1920 × 1080 images; activation, ordering, timing and transitions | Preserve interface and settings; integrate references |
| Bulk Photos | Exact SKU filenames, numeric order, ADD/confirmed REPLACE, validation, retries, reports; 100 files | Extend the same uploader, not a second system |
| Duplicates | Bulk checks are scoped to individual products/variants | Add global hash-based reuse |
| Originals | Bulk preserves exactly 1200 px JPEGs; larger files and regular uploads are re-encoded | Preserve uploaded original bytes separately |
| CSV | Pipe-separated gallery references and JSON variants; no library resolver | Add matching preview/reporting; retain existing rules |
| Inheritance | Website basket and till fall back to the product image; detail gallery includes explicit variant images | Formalise consistent dynamic inheritance |
| Category media | Image column exists but category editor has no image field | Extend existing editor |
| Receipt logo | Embedded resized PNG in the template | Register legacy content; add selection and print rendition |
| Other media | Static product files and CDN pointers, including About images/signature logos | Catalogue in place and protect code-backed usage |
| Content editors | No collection, artisan, interior-design or general editorial admin editors in route inventory | Do not create full new editors; add scoped media slots for existing static content |

Live audit: 77 products; 29 product-gallery references (24 static, 5 managed); 5 explicit variant images in each product representation; 10 active Hero slides; no Bulk Photos history rows. Storage has 56 product objects (~9.1 MB) and 99 Hero objects (~15.1 MB), including derivatives—not 155 unique photographs. There are 100 public files and 88 asset pointers, also not unique-image counts. No central media/folder tables were found. Categories and Garment styles have no assigned images.

Critical conflict: image removal currently deletes stored files immediately, without a complete usage check. Hero replacement/deletion removes files; product deletion considers surviving galleries rather than every usage. All these paths must become detach-only before shared reuse.

Evidence covers code, schema, storage metadata and access policies. Every file has not yet been hashed/downloaded, every URL tested, or each screen exercised; those are migration and acceptance checks.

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
New media-only structures:
- `media_assets`: stable ID, display name, default alt/description, type, current version and recycle state.
- `media_versions`: immutable locator, verified SHA-256, format, size, dimensions/duration and uploader; recoverable previous versions.
- `media_derivatives`: version, size/purpose and locator, including posters and print renditions.
- `media_aliases`: original filenames and relative paths, including duplicate-upload aliases.
- `media_folders` / `media_folder_assets`: nested virtual folders and multiple membership; indexed tags.
- `media_usages`: context identity, asset, gallery position and alt override for products, variants, Hero, categories, styles, receipts and content slots.
- Upload/migration batches and item results for resume/reports; administrator view/sort preferences persisted in Lovable Cloud.

Keep current URL fields and JSON compatible. Attachment functions update URLs and usage records together, including both variant representations. Synchronisation covers supported direct writes; reconciliation detects omissions. Media-only operations do not resave unrelated product fields. Preserve legacy aliases.

Index hashes, aliases, folders, usages and search/category metadata. Database-side filtering/counting, cursor pagination and the installed virtualisation library avoid loading tens of thousands of records at once.

Management uses existing owner/admin checks in handlers, database policies and private storage restrictions. POS-only staff see relevant product images, not library metadata. New upload objects remain restricted until verified. Public delivery exposes no private metadata. Previously public images remain public; catalogue registration cannot make existing public URLs secret.

## Implementation phases

### 1. Baseline and safety foundation
Capture assignments, gallery order, Hero settings, product/variant non-image fingerprints and inventory totals. Add catalogue and image-only attachment services behind a rollout flag. Convert product, variant, style and Hero removal to detachment; protect product deletion too. Make deletion versus assignment transaction-safe. Keep existing files throughout rollout.

### 2. Non-destructive migration
Enumerate both buckets, static files, CDN pointers, embedded receipt logos and code-backed page media in bounded batches. Group known originals/derivatives without changing locators. Discover usages in galleries, variant JSON/rows, Hero, categories, styles, templates and static content.

Hash existing files and report duplicates without merging/deleting them. Original filenames never recorded must be marked unavailable; a derivative cannot reconstruct a missing original. Produce dry-run and repeatable registration reports: files, logical assets, assignments, duplicates, broken references, unassigned files and errors. Save checkpoints and an undo manifest.

### 3. Central interface and shared uploads
Add Media Library to existing navigation: grid/list, thumbnail-size adjustment, multi-select, full image/video preview and information panel. Show metadata, original download/copy URL, editable name/alt/description/tags, memberships and clickable usage locations.

Support all requested searches, filters and sorts: names/aliases, product/SKU/variant/category, folders/tags/alt, media type, used/unused/unassigned, potential duplicates, section, date, format, orientation, size, dimensions and usage count. Save view preferences.

Add nested virtual folders, rename/move, multiple memberships, drag/drop and bulk organisation. Automatic category/section discovery supplements manual organisation, never overrides it; derive category views from actual website categories.

Extend the existing queue for images/videos, file selection, drag/drop and folders with nested relative paths. Choose destination first. Keep Products Bulk Photos as the SKU-attachment mode of the same service, retaining numeric order, ADD default, confirmed REPLACE, exclusions, retries and reports. General library uploads do not require SKU filenames or automatically attach to products.

Server-verify hashes and use database claims/unique keys against simultaneous duplicate originals. Reuse exact bulk duplicates and retain aliases. Same filename/different content requires keep both, reuse existing or intentional replacement. Never merge visually similar textile images.

Provide per-file/overall progress, completion reports and bounded streamed ZIP downloads, not whole-library archives assembled in memory.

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
Test shared product/variant reuse, dynamic inheritance/overrides, gallery order, Hero continuity, SKU batches, nested folders, duplicate races/conflicts, interrupted upload/retry, CSV reconstruction and reports, external references and alt overrides.

Exercise local/global replacement, cache refresh, recycling/restoration, and concurrent delete-versus-assign. Compare non-image fingerprints and inventory; verify website, preview, till and selected-variant weights unchanged. Test direct anonymous/POS/manager requests and owner/admin management. Recheck receipt/label output after logo integration.

Use synthetic large metadata datasets to test tens-of-thousands pagination/search without uploading thousands of real files. Verify desktop and narrow layouts in the running app. Pilot a small existing-media set, then full registration, selectors and finally replacement/deletion; rerun reports at each gate.

## Limits, costs, dependencies and rollback
Keep Bulk Photos at 100 files, 8 MB per product photograph, 30 gallery images and one custom variant image. Proposed general-upload safeguards: resumable 100-file chunks, 100 MB per video, 250 MB active chunk; larger selections queue. These are proposals, not verified current global upload limits. Check storage limits and workflow allowances before implementation.

Originals, derivatives, retained versions, catalogue queries, video delivery/download traffic and recovery runs increase Lovable Cloud costs. Initial duplicate copies remain, so immediate storage savings are not promised. No new external media service is required; later transcoding needs separate permission/cost review. Browser folder-drag/codec support varies: provide folder-picker fallback and clear errors. ZIP exports need streaming and browser testing.

Rollback disables new entry points/selectors, restores assignment/settings snapshots and leaves legacy files/URLs intact. Registration undo removes only introduced metadata. Code rollback does not reverse database changes; reverse additive changes explicitly only after checking new usages. Destructive cleanup stays disabled until final acceptance. Full new editorial/collection/artisan/interior editors and physical consolidation of legacy static/CDN assets are outside this implementation.
