# Pre-migration upload reliability and image delivery

## Goal and approval boundaries

Prevent future duplication before catalogue migration; preserve archival bytes, textile detail, assignments and Phase 5B browsing.

Work in two independently reviewable steps:

1. **Upload reliability and basket delivery:** authenticated preflight, complete manifests, safe recovery, efficient sequential uploads and responsive basket images.
2. **Future-only shared storage and colour-safe delivery:** one archival source across compatible entry points, shared physical content for eligible largest renditions, and reviewed colour/privacy handling.

Approval authorises Step 1 only; Step 2 needs a separate review. No app or database changes have been made.

## Confirmed starting point

Source inspection confirms late duplicate checks, incomplete rendition validation, profile-scoped reservations and separately stored identical originals/renditions. The main basket lacks responsive delivery. Explicit colour/privacy handling and absolute-URL recognition need work. Public handlers accept original paths. These are code findings, not a fresh live inventory.

## Step 1 — Prioritised reliability and delivery

### 1. Establish a baseline

Read live registrations, objects, access rules and rollout flags. Snapshot assignments and business fields, including Feather visibility. Report historical inconsistencies without repairing files; use isolated test products.

### 2. Shared authenticated preflight

Use one coordinator across Media Library, folders, individual products, variants, Bulk Photos and compatible Hero uploads.

For one active file at a time:

1. Check size, real format and dimensions; compute SHA-256 before derivative encoding.
2. Send only fingerprint, requested profile and small metadata to an administrator-authorised preflight.
3. Return complete compatible reuse, new upload, recoverable incomplete upload, incompatible profile, or legacy inconsistency.
4. On complete reuse, skip original transfer and encoding. An authorised commit registers filename/path aliases and requested virtual-folder memberships. Keep assignment and SKU checks in existing save/attach paths.
5. Otherwise prepare only missing required representations and transfer original bytes once where required. Recompute fingerprints server-side for new content; never trust a client hash as proof of newly uploaded bytes.

Only administrators can check existence or commit reuse. Revalidate caller-bound, short-lived results at commit; a hash match alone is not profile compatibility.

### 3. Complete manifests and recovery

Define a versioned expected manifest:

- Product: 400/700/1200px, JPEG and WebP.
- Hero: 640/960/1280/1920px, JPEG and WebP, existing 16:9 rules.
- Raw/editorial: their applicable existing contracts; do not force arbitrary geometry or regenerate editorial assets.

Record dimensions, MIME, hashes, bytes, locators, processing-policy version and verification state. Check actual object availability before reuse; verify content at completion and repair/conflict. Keep checks bounded, never download the whole library per preflight.

Publish complete status only after all required representations pass. Unsupported encoding or a missing output must yield an actionable incomplete result, never success or a source set advertising missing files.

Use durable upload ownership/leases and atomic finalisation. Concurrent callers receive pending/retry rather than independently publishing conflicting families. Recover expired interrupted work with the same reservation. Preserve valid originals/renditions; generate only missing outputs when the source and processing conditions are reliable. Conflicting existing bytes stop recovery without overwrite.

Report historical inconsistencies without repair. Reuse only verifiably complete compatible families.

### 4. Large-upload efficiency

Keep file handles/lightweight results for the collection, not all decoded images or base64 payloads. Hash/process bounded sequential batches and release buffers after each file. Send original bytes once rather than duplicating `source`, `master` and identical renditions. Preserve SKU matching, numeric ordering, ADD default, confirmed REPLACE, progress, pause/resume, retry and consolidated reports. Reselection recognises completed items.

### 5. Responsive basket

Use `ProductImage` on the main basket with 128px/mobile and 144px/larger-screen hints; retain the drawer's 88px hint, design and variant inheritance. Safely recognise approved same-site absolute managed URLs and relative equivalents, not arbitrary external hosts. Reuse only 400/700/1200 sources; change no calculations, weights, checkout or payments.

### Step 1 checkpoint

Report browser checks, recovery tests, transfer measurements and baseline reconciliation. Separate simulations from observations. Request Step 2 approval before storage architecture work.

## Step 2 — Separate approval required

### 6. Future-only shared archives and delivery mappings

For uploads under the new policy, use verified original-content identity independent of product/Hero/raw entry point. Attach separate profile manifests. Later compatible uses add only missing renditions, not another archive.

Keep historical IDs, paths, assignments and buckets intact. Add source/profile metadata and logical-to-physical locator mappings for new content. Resolve product `w1200.jpg`, JPEG/WebP source sets and Hero path/variant contracts without copying files solely to satisfy URL shapes. Count distinct physical locators in storage totals, not logical aliases.

Square product and 1920×1080 Hero geometry remain strict. Sharing a source does not authorise cropping, distortion or incompatible profile reuse.

### 7. Colour, orientation, transparency and privacy

Keep archival bytes and embedded ICC unchanged. Generated public renditions follow a documented sRGB policy, correct orientation and omission of GPS/private camera metadata. Preserve WebP alpha; review a neutral white JPEG matte for transparency. No enhancement, sharpening, saturation, contrast changes or destructive crop.

Qualify browser conversion, encoding and metadata inspection with representative real files and supported browsers. Unsupported profiles or unverified privacy safety must be reported, not labelled compliant. Any substantial colour-processing dependency or alternative local processing solution is part of the separate Step 2 review. No external photograph processor without explicit permission.

Reuse originals directly for public delivery only when dimensions, format, size, orientation, colour and metadata are demonstrably suitable. Eligible 1200px JPEG/WebP or 1920px Hero JPEG then uses one physical object with multiple logical roles. Otherwise retain a separate colour-corrected/privacy-safe rendition. Update Bulk Photos' current byte-identical rendition requirement for this exception while preserving archival originals exactly.

New private archives require authorised administrator retrieval with private/no-store responses or short-lived access. Review this new-original access boundary before activation. Historical public URLs remain reachable. An original intentionally shared as a safe public rendition is public content and must be labelled accordingly.

### 8. Visual review and optional thumbnail measurement

Compare available real fuchsia, indigo, turquoise, mustard, fine checks and woven textures, using originals and delivery detail crops. Record unavailable examples. Visual approval is required; hashes do not prove colour accuracy.

Measure temporary 160/200px thumbnails against 400px for bytes, encoding work, loading and fine detail. No permanent tier without measured results and a separate decision. Retain existing product/Hero/editorial sizes, 400px POS and JPEG/WebP; no AVIF.

## Infrastructure and complexity

Basket changes: **low**. Shared authenticated preflight/payload reduction: **medium**. Additive manifests, durable leases, atomic finalisation and bounded verification: **medium–high**. Future shared archives, logical mappings and storage accounting: **high**, separate approval. Colour/privacy qualification: **medium–high**, with any substantial processing dependency separately reviewed.

No external processing or recurring jobs are assumed.

## Acceptance and before/after measurements

Use protected, isolated fixtures hidden from normal browsing and selectors but counted in storage.

- Measure first/repeated uploads: physical objects, unique bytes, encoding count, request bytes and timing. Repeat browser uploads must skip original/derivative transfer and encoding. After Step 2, eligible original/largest delivery shares one physical object.
- Share one photograph across a test main gallery, two variants and another compatible product. Exercise each uploader, folder uploads and compatible Hero reuse without extra families.
- Test missing objects/registration, failed encoding, interruption, expired leases and simultaneous duplicates; no overwrite or false-complete result.
- Inspect real basket requests at mobile/desktop sizes and pixel densities, relative/approved absolute URLs and variant inheritance.
- Verify downloaded archival bytes, administrator-only new archive access, safe public metadata, Hero geometry/functionality and unchanged editorial delivery.
- Reconcile existing assignments, inventory, prices, weights, SKUs, status and visibility. Feather Cushion remains hidden.
- Clearly separate real browser results from simulated/automated tests, actual storage savings from transfer savings, and measurements from estimates.

## Exclusions

No historical consolidation, deletion, moving, overwrite or re-encoding. No live image-assignment changes. Global replacement, permanent deletion, recycling, purge and Phase 6 remain disabled. Preserve Phase 5B folders, names, grouping, protection and interface. No perceptual colour-accuracy claim without administrator review.
