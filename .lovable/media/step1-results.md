# Step 1 — Pre-migration Upload Reliability and Image Delivery

2 January 2027 · Administrator review · Step 2 not implemented

## Outcome

Step 1 adds shared administrator-only content preflight before image encoding, full JPEG/WebP profile checks, durable upload reservations and folder/Bulk Photos checkpoints, atomic idempotent replacement operations, and responsive main-basket images. Existing originals are never overwritten. Incomplete historical reservations are reported, not repaired. New incomplete uploads can resume using their recorded owner-bound reservation.

The library retains filename/path aliases, virtual folder membership and one final CSV report. Folder creation now resolves the same parent/name under a lock; ambiguous existing names are reported. Product and Hero uploaders retain their previous ability to accept a common filename with different content; library filename conflict confirmation and Bulk Photos per-target checks remain enforced.

The large folder processor remains sequential. No unrestricted or arbitrary concurrency increase was introduced. Product/variant uploads now also use bounded sequential preparation.

## Actual browser checks

All checks ran against the local running app with Lovable Cloud data and storage, not a published deployment. Tests used isolated fixtures; no paid checkout was performed.

| Check | Actual result |
|---|---|
| 12-photo textile folder | Completed in 35.29 seconds; this run resumed ten earlier files and uploaded two new files. It is **not** an all-new 12-photo timing. |
| Reopen same 12-photo folder | 3.38 seconds, all completed records restored, zero image encoding and zero image transfer. |
| Same 12 originals, fresh filename aliases | 30.36 seconds, all reused, zero original/derivative payload; metadata requests remained. |
| 2,000-file selection | Paged progress/report UI displayed correctly. These were selection-only tiny test files, **not** a 2,000-photograph upload. |
| Main gallery + two explicit variants + another product | Four isolated SKU matches reused one registered image family. Final assignments were checked; no new family. Temporary products were then removed. |
| Confirmed Bulk Photos REPLACE with lost reply | The server committed replacement; the browser reply was deliberately aborted. Reopening/reselection/revalidation succeeded using the same operation key without a second replacement or clearing the gallery. |
| Simultaneous identical uploads | One contender completed; the other reported the active upload and then reused it. One version/family, seven objects, was verified. |
| Transfer interrupted before reaching the handler | Browser request deliberately aborted after reservation; reopening recovered immediately using the recorded reservation, not after ten-minute expiry. Completion took 15.57 seconds. |
| Compatible Hero original through library | Existing 1920×1080 Hero content reused with no image transfer and no slide changes. |
| Idempotent upload folder | Existing photograph reused into one new virtual folder; zero new image families. Test folders were removed after verification. |
| Main basket desktop/mobile | Correct inherited S/M photograph, existing responsive sources and unchanged visual layout; checkout was not submitted. |
| Archival originals | 12 initial fixtures and six representative textiles freshly downloaded and verified byte-for-byte against their selected originals. |

A preview reload during the first long folder check closed the dialog. Its successfully completed work was retained and the corrected check recovered it. A later representative script initially asserted an incorrect count; first-time measurements below were recovered from durable checkpoints, and the corrected browser run separately verified resume/repeat results. These are not hidden as successful first-run browser assertions.

## Representative first-time uploads

Six real textile fixtures used three available photographs: fuchsia embroidered cushion, fine charcoal-check garment and lilac silk cushion. Two distinct byte-preserving fixture copies per photograph were created by appending a test marker; these are controlled fixture files, not six different catalogue photographs. Originals remained unchanged once selected.

The running app recorded first-time measurements in its durable checkpoints:

| Mean per photograph | Recorded result |
|---|---:|
| Original content/profile preflight | 0.749 seconds |
| Image preparation | 0.211 seconds |
| Upload handler | 2.782 seconds |
| Full per-file work including folder/journal overhead | 4.626 seconds |
| Sum of six per-file durations | 27.754 seconds |

The sum is **not an independently measured uninterrupted wall-clock batch duration**. Initial preparation timing included a small checkpoint wait; the final code separates that overhead from preparation.

First-time selected originals: **1,508,712 bytes**. Transferred generated representation bytes: **2,303,888 bytes**. Combined image bytes: **3,812,600 bytes**. The identical largest JPEG was referenced from the original within the request, rather than sent again. JSON/base64 still adds transfer overhead.

Physical result: **42 objects / 5,321,312 bytes** across six families. Step 1 deliberately still stores the archival original and identical largest rendition separately; eliminating this physical duplication belongs to Step 2B.

The corrected later run restored the same six completed files in **1.42 seconds**; reopening again took **0.60 seconds**. Fresh aliases for those six originals took **12.56 seconds**, with average preflight **0.579 seconds**, zero encoding, zero original/derivative bytes, and approximately **600 bytes of JSON upload payload per file**, excluding other metadata requests and protocol overhead.

## Browser memory and performance assessment

For the 12-file test, Chromium reported JavaScript heap usage of **25,464,620 bytes before** and **29,525,004 bytes after** the run. The 2,000-file selection showed **41,924,180 bytes**. These are instantaneous JS heap observations, not total browser process memory, decoded-image memory peaks or a proven bound for thousands of full photographs.

Only the active file is hashed/decoded/prepared; collection rows retain file handles and lightweight results. Active bitmaps are closed. Results are paged. The original is no longer repeated as source/master/identical-largest payload. Duplicate preflight uses indexed hash/alias lookups and bounded storage-directory availability checks; complete existing image bytes are not downloaded merely to establish existence.

Repeated duplicates remain dominated by authentication/metadata and bounded availability checks, not image encoding. The new lease/checkpoint and alias/folder operations add predictable overhead. Limited concurrency of two could potentially overlap these waits, but the current sample does not establish safe memory behaviour or a reliable improvement for several thousand photographs. **Recommendation: retain sequential processing now.** A future configurable one/two-worker experiment should measure memory, contention and ordered group commits before activation; no speed target or parallel benefit is promised.

A full several-thousand-photo transfer was not performed. This report does not certify its duration or total memory. Predictable sequential progress and recoverability have been tested on the stated samples.

## Responsive basket measurement

At a desktop 144 CSS-pixel basket photograph, Chromium selected the existing **400px WebP**:

- Selected file: **21,476 bytes**.
- The previous plain-image full-size JPEG source, fetched for comparison: **213,696 bytes**.
- Difference: **192,220 bytes / 89.95% smaller** for this photograph.

Hints are 128px below 640px and 144px above; drawer remains 88px. Relative managed URLs and approved same-site absolute equivalents resolve existing 400/700/1200 sources. Unknown external hosts remain ordinary images. Variant selection/inheritance and all basket calculations are unchanged. This comparison measures files, not an old-version page-load benchmark or universal savings.

## Automated and simulated evidence

**44 test files / 298 tests passed**; latest build check passed. Targeted tests cover complete product/Hero manifests, missing physical files, missing registration, invalid byte counts, stale reuse, original availability, profile geometry, no-download preflight, compatible reuse, private checkpoint identity, trusted URLs, simulated reservation contention/recovery and historical-file protection.

Missing-object/registration and encoding-support cases were automated/simulated, not deliberate deletion of historical Cloud objects. Physical conflict handling retains its exact-byte comparison tests. No perceptual colour accuracy is claimed. The independent review found one filename compatibility issue; it was corrected. Its interrupted-lease question was addressed with durable owner-bound tokens and actual recovery. Stale replacement expectations deliberately retain the approved snapshot and refuse changed inputs, while committed lost replies replay their stored result.

## Reconciliation and retained fixtures

Before and after isolated product cleanup:

| Existing data | Rows | Fingerprint unchanged |
|---|---:|---|
| Products | 77 | Yes |
| Product variants | 113 | Yes |
| Inventory levels | 47 | Yes |
| Hero slides | 10 | Yes |

Fingerprints covered entire rows, including prices, weights, SKUs, barcodes, image assignments, status and visibility. **Feather Cushion `sell_online=false` remained unchanged.** Existing virtual organisation had zero folders; only test folders were created and subsequently removed. Existing assets were not consolidated, moved, deleted or re-encoded.

Twenty new fixture families remain protected under **Technical → Test Assets**, excluded from normal browsing/selectors and included in storage totals. The two temporary product records and their temporary variants were removed by exact IDs after checks. Test checkpoints and operation evidence remain private. Fixture names and marker bytes are test-only, not business facts.

Private upload records have RLS enabled and no visitor/ordinary authenticated read grants. Administrator authorisation is checked before preflight or journal access. New incomplete families have a Step 1 policy marker; an incomplete historical reservation is never repaired automatically. A read-only metadata check found no incomplete historical managed product-image family under the six-representation count criterion; it is not a fresh verification of every historical storage file. The previously registered video is outside image-manifest checks.

Permanent deletion, consolidation and automatic purge remain disabled. Phase 6 and global replacement remain on hold.

## Separately reviewable remaining Step 2 areas

### Step 2A — Colour, orientation, transparency and metadata privacy

Define and qualify colour-managed sRGB delivery, orientation handling, WebP alpha/JPEG matte, safe public metadata and administrator-only archival access for future uploads. Compare available real fuchsia/indigo/turquoise/mustard/check/weave examples. Do not equate hashes with perceptual accuracy or change historical public access. Any substantial processing solution needs its own review; no external processor is authorised.

### Step 2B — Shared archival storage and physical mapping

Separate verified archival identity from product/Hero/raw delivery profiles. Map required logical URLs to shared physical originals and compatible renditions. Avoid physically duplicating eligible identical original/largest delivery bytes while retaining privacy-safe/colour-corrected derivatives where necessary. Count unique physical objects accurately. Keep historical IDs/files/URLs untouched. No historical consolidation.

These areas may be approved and implemented at different times. Neither was implemented in Step 1. A permanent 160/200px thumbnail tier also remains a measurement-only proposal, not an added delivery family.

## Outstanding verification limits

No published-deployment check, multi-thousand-photo transfer, paid checkout, live POS sale or cross-browser colour review was performed. Individual product/variant and Hero uploaders are wired to the shared coordinator; actual cross-entry reuse was exercised through Media Library, SKU Bulk Photos and compatible Hero library use, not a newly created live Hero slide. The previously documented Clothing navigation hydration warning still occurs on public pages and is outside this image-upload request.
