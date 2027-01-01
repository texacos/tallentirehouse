# Central Media Library

## Goal and scope

Upload an image or video once, catalogue it centrally, and reuse it across existing admin screens without copying its original file. Preserve current website URLs, product information, stock, selected-variant shipping weights, Hero behaviour and Bulk Photos workflows.

No application, database or stored-file changes were made during this audit. Implementation begins only after approval. This plan covers all requested capabilities in staged releases, not a replacement of the existing webshop.

## Confirmed audit findings

| Area | Current implementation | Treatment |
|---|---|---|
| Product photos | Private `product-images` bucket; UUID folders; public image-serving URLs; JPEG/WebP derivatives at 400/700/1200 px | Reuse storage and serving; add central registration and reference safety |
| Product editor | Shared `ImageUploader` for galleries and explicit variant photos; also used by Garment styles | Extend with Upload New / Select from Media Library |
| Hero | Separate private `hero-slides` bucket and dedicated admin screen; 1920 × 1080 images, ordering, activation, timing and transitions | Keep interface and settings; connect asset references and compatible selector |
| Bulk Photos | Exact `<SKU>_01.jpg` matching, numeric ordering, ADD/confirmed REPLACE, validation, retries and CSV reports; 100-file batches | Reuse orchestration; separate central storage from SKU attachment |
| Duplicate checks | Bulk Photos checks content within a product/variant target; not globally across the library | Add global server-verified hashes and race-safe reuse |
| Original preservation | Bulk Photos preserves exactly 1200 × 1200 JPEGs; larger files and regular product/Hero uploads are re-encoded | Store untouched originals; generate separate derivatives |
| CSV | Pipe-separated product image references and JSON variants; no central media resolver | Add resolution preview and reports without changing existing row rules |
| Variant display | Website basket and till already fall back to product image when custom image is empty; product gallery includes explicit variant images | Formalise consistent dynamic inheritance and editor controls |
| Category media | `categories.image_url` exists, but current category editor does not expose image editing | Add selector to the existing editor |
| Receipt branding | Receipt logo is currently an embedded, resized PNG stored in the template | Register embedded legacy content; allow library selection with a print-specific derivative |
| Other website media | Static `/products/...` files and CDN asset pointers, including About-page photos and signature logos | Catalogue in place and group derivatives; protect code-backed usage |
| Content editors | No dedicated collection, artisan, interior-design or general editorial admin editors in the route inventory | Do not invent full new editors; add reusable selection to existing fields and scoped media slots for existing static content |

Live inventory at audit: 77 products, 29 product-gallery references (24 static, 5 managed), 5 explicit variant-image references in each product representation, 10 active Hero slides, and no Bulk Photos history rows. Storage contains 56 product objects (~9.1 MB) and 99 Hero objects (~15.1 MB), including derivatives—not 155 unique photographs. Repository inventory contains 100 public files and 88 asset pointers; these are not unique-asset counts. No central media/folder tables were found. Categories and Garment styles currently have no assigned images.

Important conflict: ImageUploader removal immediately deletes managed files; direct image deletion lacks a complete usage check. Hero replacement/deletion removes its stored files, and product deletion checks surviving product galleries rather than every usage. These paths must become detach-only before shared reuse is enabled.

The audit inspected code, schema, storage metadata and access policies. It did not download/hash every file, verify every URL, or exercise the screens in a browser; those checks belong to migration validation and acceptance testing.

## Proposed architecture

```text
Existing admin fields + Hero + Products Bulk Photos + Media Library
                              |
                One reusable selector and upload queue
                              |
          Validate → hash/reuse → store → register asset
                              |
               Explicit attachment to chosen context
                              |
       Asset catalogue + versions + derivatives + usage records
                              |
       Existing buckets / static URLs / CDN assets stay in place
```

One catalogue does not require one physical bucket. Existing media stays where it is. New general-purpose media uses a private Lovable Cloud media bucket; new contextual uploads use the same shared registration, hash and upload services. A matching existing original is reused across contexts. Context-specific thumbnails are derivatives of that asset, not new library items.

### Technical details

Add only media-related structures:
- `media_assets`: stable ID, display name, default alt text/description, type, original metadata, current version and recycle state.
- `media_versions`: immutable storage locator, verified SHA-256, format, dimensions/duration, uploader and original size; historical versions remain recoverable.
- `media_derivatives`: version, purpose/size, storage locator, dimensions and format; includes video posters and print renditions.
- `media_aliases`: original filename and relative path aliases, including aliases from reused duplicate uploads.
- `media_folders` and `media_folder_assets`: nested virtual folders with many-to-many membership; tags use searchable indexed metadata.
- `media_usages`: asset, context, owner identity, gallery position and context alt override; references for products, variants, Hero, categories, styles, receipts and existing content slots.
- Upload/migration batch records and item results for resumability, review and downloadable reports; saved media view/sort preferences persist per administrator in Lovable Cloud.

Keep legacy image URL columns and JSON compatible. Attachment functions update URLs and usage records together, including both variant representations. Database synchronisation covers supported direct writes; a reconciliation report catches omissions. No wholesale product resave for media-only operations. Legacy URL aliases stay resolvable.

Use database indexes for hashes, aliases, context identities, folder membership, category discovery and search. Search/pagination/counts run in the database; do not load the full catalogue into the browser. Use cursor-based loading and the installed virtualisation library where needed.

All management actions check existing owner/admin authority server-side, with matching database policies and private storage restrictions. Staff receive only the product media they can already view, not library metadata. New upload paths use restricted authorisation and verification before publication. Public serving reveals no private metadata; do not make the general bucket public. Existing public URLs remain public—cataloguing cannot make previously published images secret.

## Implementation phases

### 1. Baseline and safety foundation
- Capture image assignments, gallery order, Hero settings, non-image product/variant fingerprints and inventory totals.
- Add the catalogue structures and shared image-only attachment/detachment services behind a rollout flag.
- Convert product, variant, style and Hero removal to detachment; protect all storage deletion paths, including product deletion.
- Make usage checks transaction-safe: prevent new assignments while deletion is being committed. Retain existing files throughout rollout.

### 2. Non-destructive registration and migration
- Enumerate both buckets, static product images, CDN pointers, embedded receipt logos and code-backed page media in bounded batches.
- Group known originals and derivatives; preserve each existing physical locator. When original filenames were never saved, retain path-derived names and explicitly report unavailable metadata.
- Discover assignments across galleries, variant JSON and variant rows, Hero, categories, styles, templates and static content. Register code-backed usage so it cannot be accidentally deleted.
- Hash existing bytes and report exact duplicates; do not move, merge or delete existing copies. Missing originals cannot be reconstructed from derivatives.
- Provide a dry-run report followed by repeatable registration: files, logical assets, usages, duplicates, broken references, unassigned objects and errors. Save checkpoints and an undo manifest.

### 3. Central interface and unified uploads
- Add Media Library to the existing admin navigation, with balanced grid/list views, adjustable thumbnail sizes, multi-select, full preview and an information/usage panel.
- Add search, requested filters/sorts, recently uploaded, virtual folder tree, nested folder creation/rename/moves, multiple folder membership, tags and bulk organisation. Automatic category/section discovery supplements manual folders rather than overwriting them.
- Extend the existing upload queue for images and videos, drag/drop and folder selection, including nested relative paths. Destination folder is selected first. Keep the Products Bulk Photos entry point as the SKU-attachment mode of this same service.
- Retain SKU numeric ordering, ADD default, confirmed REPLACE, exclusions and per-item retry/reporting. Central uploads do not require SKU filenames; automatic product attachment remains an explicit mode.
- Verify original hashes server-side; use a database claim/unique key to prevent simultaneous duplicate originals. Bulk exact duplicates reuse automatically and add aliases. Same filename/different content requires keep both, reuse existing or intentional replacement; never guess.
- Provide original downloads and bounded, streamed ZIP downloads, not whole-library archives assembled in server memory.

### 4. Universal selector and Hero integration
- Selector opens without navigation or losing unsaved edits: Upload New / Select from Media Library, compatible types, search/folders/recent uploads, selected-item indication, preview and multi-selection/reordering where supported.
- Integrate products, galleries, variants, Garment styles, categories and receipt logos. Add scoped media assignments for existing static page/branding slots without creating full editorial systems.
- Keep the Hero screen, controls, assignments and 1920 × 1080 compatibility rules. Register new Hero uploads automatically and allow compatible library assets without copying originals. Existing timing, transitions and responsive variants remain intact.
- Library video support does not silently add video playback to the Hero or product-photo fields.

### 5. Variant inheritance and CSV
- Empty custom image means “Use main product image”; editor displays the inherited preview and offers select, upload or remove-custom/revert. Never copy the main image URL into every inheriting variant.
- Share effective-image resolution across editor, website listing/detail, selectors, basket, checkout and both till catalogue paths. Existing custom images remain explicit. Leave weight fallback untouched.
- Resolve CSV references in order: stable media ID, existing URL, exact relative path, unique filename/alias. Flag ambiguous/missing matches; show matching preview and downloadable report before import.
- Preserve pipe gallery order, JSON variant compatibility, external URL references and all existing SKU/blank-cell/stock/publication rules. Existing URL references do not cause re-downloads. Add export information for stable IDs and inherited versus explicit assignments.
- Add the optional cushion rule only after reliable product/category identity matches: 50x50 square may serve 60x60; 60x40 needs its rectangular photo. Explicit CSV assignments always win.

### 6. Originals, replacement, recycling and recovery
- Store original bytes unchanged, regardless of image size; retain embedded original profiles. Generate aspect-preserving, non-upscaled JPEG/WebP thumbnails and responsive/context renditions separately. No automatic crop or appearance edits. Verify derivative colour behaviour with textile fixtures; browser processing alone is not a guarantee of identical colour-profile handling.
- Support MP4/WebM playback and poster extraction where the browser can decode the file; report unsupported codecs. Do not promise transcoding or adaptive streaming without a separately approved processing service.
- Replace here updates one assignment. Replace everywhere previews every usage, creates a new immutable version and updates supported references atomically; code-backed slots must be writable or explicitly blocked, never partially replaced. Use versioned URLs and query invalidation to avoid stale caches.
- Recycle only unused assets; restore for 30 days. An event-triggered delayed workflow rechecks usage, state and deadline before expiry, avoiding recurring polling. Global replacement versions remain available under a documented retention policy; never delete a referenced version.
- Permanent deletion performs a final usage check, excludes protected static/CDN files and records an audit entry. Removing folder membership never removes the asset.

### 7. Acceptance and controlled rollout
- Test shared product/variant reuse, dynamic inheritance, explicit overrides, gallery order, Hero continuity, SKU uploads, nested folders, exact duplicate races, conflicts, interrupted uploads and retry.
- Test CSV reconstruction/ambiguity/error reports, external references, alt overrides, local/global replacement, cache refresh, recycling/restore and concurrent delete-versus-assign.
- Compare all non-image fingerprints and inventory before/after; verify website, preview, till and selected-variant weights unchanged.
- Test anonymous/POS/manager restrictions and owner/admin management, including direct requests. Exercise existing receipt/label output after logo integration.
- Use a synthetic large metadata catalogue to check tens-of-thousands search and pagination without uploading thousands of real files. Verify desktop and narrow layouts in the running app.
- Roll out with a small existing-media pilot, then full registration, selector activation and finally replacement/deletion. Re-run the migration report after each stage.

## Limits, costs and rollback

Proposed initial limits: keep Bulk Photos at 100 files, 8 MB per product photograph and 30 gallery images/one custom variant photo. For general uploads, process folders in resumable 100-file chunks; propose 100 MB per video and a 250 MB active chunk, with larger selections queued. These are proposed safeguards, not verified current global storage limits. Verify project upload limits and plan allowances before configuring the new bucket.

Costs increase through original retention, derivatives, retained versions, catalogue queries, video delivery/download traffic and recovery workflow runs. Existing duplicates remain during initial migration, so immediate storage savings are not promised. No external media processing service is required for the initial image/video-upload scope; any later transcoding service needs separate permission and cost review. Large ZIP exports need streaming and browser-specific download testing.

Browser folder-drag and video-codec support vary; provide the folder picker and clear per-file errors. Static/CDN files stay protected and registered by source manifest; physical deletion/consolidation of these assets is outside the initial migration. Compatibility adapters remain until all consumers have been verified.

Rollback disables new entry points/selectors, restores assignment/settings snapshots, and leaves existing files and URLs untouched. Registration undo removes only the introduced catalogue records, not originals. Reverting code does not undo database changes; reverse additive changes explicitly after checking no new usages depend on them. Destructive cleanup remains disabled until the final acceptance stage.
