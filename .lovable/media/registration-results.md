# Central Media Library — administrator review gate

## Working interface

Open **Admin → Media Library** (`/admin/media`) in the preview. Product/variant and garment-style image uploaders offer **Choose from Media Library**. Hero has shared-image add and replacement controls. Categories offer shared-image selection. The existing Products → Bulk Photos entry remains.

This is the Phases 3–5 review workspace, not final destructive rollout. No automatic purge, permanent deletion, recycling, global replacement or physical consolidation has been enabled.

## Registration and reconciliation

- Registered **125 conservative entries**, **125 legacy versions**, **211 established derivatives**, covering **336 existing physical files**: 155 Cloud objects, 100 static files and 81 CDN files.
- **201 physical-file usage references** recorded separately, including code-backed references. One embedded receipt-logo reference remains in its existing embedded representation and safety snapshot, not as a fabricated physical asset.
- **81 CDN entries remain explicitly “unverified CDN rendition”**, not verified unique photographs. No uncertain rendition families were merged.
- Known Hero original filenames were recovered from existing slide metadata. Other unavailable original filenames remain unknown. Legacy `/original/master` files are labelled **best available legacy master**, not original uploaded bytes.
- No existing files moved, overwritten, consolidated or deleted. Explicit Feather Cushion variant images were not converted to inheritance.
- Reconciliation after registration and again after acceptance checks: **303 baseline rows, zero differences** across products, variant representations, inventory, Hero settings, categories, garment styles, print templates and site settings.
- Registration staging and deterministic IDs make repeats stable. The private `media_registration_visibility` operation hides/restores a registration run without deleting metadata, touching files or changing assignments. Physical-file cleanup is not a rollback method.

## Implemented library

- Adjustable thumbnail grid/list, paginated server search, type/usage/protection/folder filters, newest/oldest/name sorting.
- Asset information: original and physical filenames, display name, relative path, aliases, provenance, representations, detected usage, editor links, alternative text and description.
- Individual/bulk protection with reason; management actions verify the administrator role. Database triggers reject asset recycling/deletion even for trusted server callers. Unassigned assets remain active indefinitely.
- Multiple filename aliases, editable/removable without changing URLs. Conflicts are flagged and ambiguous CSV matches rejected. Stable IDs and exact URLs take precedence.
- Nested virtual folders, multiple memberships, folder creation/rename/parent moves, bulk memberships and detach-from-folder. Folder uploads preserve nested relative paths. Folder moves do not touch storage paths.
- Unlimited file selection; bounded sequential work, progress, pause/resume, retry failures, report pagination and downloadable final CSV. After refresh, files must be reselected; completed exact originals are reused.
- Content-based reuse and retry-safe physical paths. Repeated writes verify stored bytes rather than overwrite. SKU/category metadata supports discovery without automatically assigning photographs.
- Storage Overview from maintained metadata: originals/legacy masters, derivatives, Cloud versus static/CDN, unused/protected counts and labelled duplicate-savings estimates. These categories must not be added together twice. Allowance and monetary charges unavailable.
- Video file management and controls, manually selected shared poster images, no automatic video download. MP4/WebM within 8 MB supported.
- Shared selector and SKU-based Suggested Images. Side-by-side enlarged photograph comparison available.
- Existing Hero geometry and representations retained. Existing Bulk Photos exact SKU matching, ADD default, confirmed REPLACE, per-product numeric order and retry records retained; large selections now processed sequentially.

## Original preservation and reuse tests

- Individual product, variant and Bulk Photos preparation preserve the uploaded original buffer; Hero preparation preserves original bytes rather than a re-encoded master. Derivatives are generated separately.
- Stored 1200×1200 PNG square and 1920×1080 PNG Hero fixtures were downloaded and compared byte-for-byte with their uploaded sources, including embedded ICC profiles; all exact.
- MP4 fixture was downloaded and compared byte-for-byte; exact.
- Three-file upload was repeated: all reported reuse. **Three originals and 14 derivatives**, **17 physical files total**, were added once; repeat runs created no extra originals or derivatives.
- Selecting an existing asset changes references only. No copy or derivative generation is performed.
- Interrupted writes preserve partial files and can retry against their content-registered path. Conflicting physical bytes are rejected rather than overwritten.

## CSV and inheritance

- Media cells resolve stable media IDs, exact existing URLs, relative paths, original filenames and aliases; missing/ambiguous filename references reject their row.
- Existing URL cells retain their exact URLs and ordering. Blank cells retain existing behavior. Explicit variant images remain explicit; blank variant image strings retain dynamic inheritance.
- Product CSV exports retain existing `images` and variant JSON and add information-only human-readable filenames, stable IDs and explicit/inherited relationship references. Import offers a media-matching report.
- Isolated Feather Cushion fixture: one square main serves 50×50 and 60×60 inheritance; 60×40 remains rectangular. Main changes update the two inherited variants, not the rectangle. Explicit shared choices stay independent. Existing CSV format round-trips these relationships.
- Variant-specific weights and zero/unset fallback remain unchanged. Storefront, basket/checkout display and till use the same image inheritance rule. Live Feather Cushion remains untouched.

## Verification

- **42 application test files / 264 tests passed**, including preservation, conflicting aliases, retry-safe writes, Feather fixture, CSV integrity, stock, checkout, till, VAT and Bulk Photos regressions.
- Four dry-run audit grouping tests passed.
- Independent code review reported **0 critical / 0 high findings** on the reviewed implementation snapshot. Later browser-discovered detail refresh/lifecycle fixes and registration visibility changes were checked separately.
- Live administrator browser checks: library counts/search/provenance, aliases, persistent protection, grid/list/mobile, upload and reuse, actual CSV download, video controls, existing Bulk Photos ADD/pause controls, existing Hero list and shared selector. Screenshots and DOM sanity reviewed.

## Storage and costs

Existing registered physical metadata totals: **46,520,455 bytes (44.37 MiB)**, including approximately **23.07 MiB Cloud** and **21.29 MiB static/CDN**. This supersedes the Phase 1 report's understated total; registration does not itself duplicate this storage. Embedded receipt logo remains separate (125,510 bytes). Exact-duplicate savings estimate approximately **3.62 MiB**; no savings realised because no files removed.

Acceptance fixtures increased Cloud storage by only their three originals and 14 renditions (query current metadata for exact total). The three generated acceptance assets are clearly tagged `acceptance-test-fixture` and protected; they are not product photographs and have no live product or Hero assignments. They remain because deletion is disabled.

Registration added metadata and database indexes; runtime actions add database/storage usage. No verified monetary rates or storage allowance were available, so no invented cost projection is supplied.

## Remaining limitations and outstanding verification

- Full end-to-end Feather fixture interaction through storefront, basket, checkout payment and PIN-unlocked POS was **not** exercised. Shared fallback behavior and CSV relationships were verified with isolated automated fixtures; existing real selling surfaces remain unchanged apart from their shared image helper.
- Bulk Photos actual image-upload attachment to an isolated live product, cross-refresh REPLACE and very large thousand-file selections were not exercised in the browser this turn; existing automated tests pass and browser entry/default controls were checked.
- Suggested Images currently uses exact searchable SKU/alias/category associations; no speculative visual matching or automatic cushion-size assignment is performed.
- Folder creation/membership/rename/parent moves and nested upload reconstruction are available; large nested-folder collections were not exercised in the browser this turn.
- Videos use manually selected poster images. Duration metadata extraction, automatic poster generation, large-video uploads and public video Range/seek optimization remain outstanding. Storefront mixed video galleries are deliberately deferred.
- Filename conflict prevention is server-checked, but simultaneous same-name uploads with different bytes can still create a flagged ambiguous alias; no guess is made on CSV import. Bulk operations are bounded to 100 selected assets per action.
- The pre-existing Clothing navigation hydration mismatch and an external missing-resource console warning were observed and left unchanged. No request expanded unrelated website design.
- Retention approved in principle: unused previous versions 90 days, recycled assets 30 days, current/referenced/protected retain. **All automated retention and destructive cleanup stay disabled.** An unassigned asset is never considered recycled.

Please review the working library before authorising any remaining Phase 6 global replacement, destructive deletion, automated retention or final rollout work.
