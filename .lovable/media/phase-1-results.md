# Central Media Library — Phase 1 and migration dry-run

Date: 1 January 2027. Existing-media registration has **not** been performed.
The remaining implementation phases are held for your review.

## Phase 1: safety foundation

Implemented:
- Private media foundations for images and videos, original versions,
  derivatives/posters, filename aliases, nested folders, multiple memberships,
  ordered usages and migration checkpoints. These are not yet a user-facing library.
- Baseline snapshots of 77 products, 113 variant rows, 47 inventory balances,
  10 Hero slides, 33 categories, 19 garment styles, both print templates and
  2 site settings: 303 baseline records in total.
- Previous assignment/settings values are archived when supported records are
  changed or deleted. Browser clients cannot write or delete the new metadata;
  admins can read it. Snapshot records are append-only for application clients.
- Removing a product/variant/style image only removes its assignment when saved.
  Product deletion and Hero replacement/deletion retain physical images.
- Partial uploads and redundant concurrent Bulk Photos uploads are retained for
  later reconciliation, not physically deleted.
- Existing files in the product and Hero buckets cannot be overwritten or deleted
  by authenticated storage clients. Shared reuse, consolidation, permanent
  deletion and automatic purge remain disabled.

Tested:
- 242 tests passed across 41 test files, including six new safety cases for image
  removal, Hero removal, product cleanup, invalid IDs and partial upload failure.
- Four additional audit tests passed for conservative managed/static grouping
  and separation of unrelated image locators.
- Signed-in browser: existing Bulk Photos entry, folder picker and ADD default;
  draft image detachment; stored image remained readable; discarding the draft
  retained its saved assignment; Hero list and recovery confirmation.
- A uniquely identified inactive test slide exercised real update/delete snapshot
  triggers. Both previous values were recorded; the test slide was removed.
  Its two audit snapshots remain as test evidence; no test files were uploaded.
- Verified restrictive storage policies, denied browser write grants, private
  metadata policies and disabled rollout flags. Independent safety review found
  no critical or high-severity defects. Latest build checks passed.
- Compared every baseline row with current products, variants, inventory,
  categories, styles, Hero, settings and print templates: no differences.

Outstanding/limitations:
- Recovery is backed by snapshots and retained URLs; a recovery interface and
  shared attachment/selector services belong to later phases.
- Existing navigation hydration and editor dialog-accessibility warnings were
  observed and left unchanged, in keeping with the unrelated-functionality limit.
- Existing upload transformation rules are unchanged at this gate. Unified
  original-byte/profile preservation and unlimited folder selection are pending,
  not features that are already available.
- Physical printer output, payment posting and a fresh full Bulk Photos upload
  were not repeated. Their existing automated tests passed.

## Phase 2: non-destructive migration dry-run

The audit reads storage metadata, current assignments, static files and CDN
pointers. It hashes delivery bytes in sequence with per-file checkpoints and
checks known references. It neither registers assets nor changes assignments.
A repeat run reused successful file checks and returned the same results.

| Inventory result | Count / size |
| --- | ---: |
| Discovered physical image/delivery files | 336 |
| Product/Hero Cloud objects | 155 |
| Static image files | 100 |
| CDN image files | 81 |
| Discovered physical bytes | 46,520,455 bytes (46.52 MB) |
| Cloud bucket physical bytes | 24,193,629 bytes (24.19 MB) |
| Cloud stored master files | 7,160,737 bytes (7.16 MB) |
| Cloud derivative files | 17,032,892 bytes (17.03 MB) |
| Embedded receipt logo, separate from file totals | 125,510 bytes |
| Discovered references, including code-backed usage | 202 |
| Product gallery references | 29 |
| Explicit variant references | 5 in each representation |
| Active variants without a custom image | 2 |
| Current Hero slides | 10 |
| Failed file/hash checks | 0 |
| Missing references in discovered scope | 0 |
| Exact-byte duplicate groups | 20 |
| Candidate duplicate savings | 3,796,891 bytes (3.80 MB) |
| Apparently unused files | 23 / 4,158,909 bytes (4.16 MB) |

Sizes use decimal MB. These categories do not all add together: Cloud totals are
part of the overall physical total; unused and duplicate candidates overlap it.
Duplicate savings are not actual savings. Nothing has been removed.

Grouping:
- 19 managed Cloud image families, each with a stored master.
- 25 static product image families with their derivatives.
- 81 CDN delivery files; their editorial rendition families require further
  original/version mapping before giving a final unique-asset count.
- The script reports 125 conservative locator groups, **not** 125 verified unique
  image assets. No videos were discovered in the audited media sources.

Findings requiring review:
- One unassigned legacy Hero family duplicates the currently assigned replacement
  byte-for-byte. It is retained, including its master and eight renditions.
- The Feather Cushion's main image and its 50 × 50 / 60 × 60 variant families
  contain identical bytes. All assignments and files remain unchanged.
- The extra Noto Cotton Canvas Blue static image duplicates another static image.
- Apparently unused files may still be used by historic revisions, signature
  links or external consumers. They are not deletion candidates without review.
- Historical product filenames are not recoverable from UUID/master paths alone.
  Existing Hero filename metadata and CDN pointer filenames remain available.
- Stored legacy “masters” were often re-encoded by the old uploader. Their
  pre-upload bytes/colour profiles cannot be recreated from those files.

## Costs and retention

- No media was uploaded, moved or duplicated by this gate. Cloud storage object
  count and bytes stayed unchanged. New metadata/snapshots add a small amount of
  database storage; ongoing snapshots and retained partial uploads may grow it.
- The dry-run read about 36.67 MB from Cloud/CDN delivery and hashed 9.85 MB of
  local static files. Reads, delivery and database queries may consume Cloud
  credits; an exact monetary amount is not available from this audit.
- Available storage allowance, exact rates and reliable account-specific cost
  estimates were not available. They must be labelled unavailable, not guessed.
- Proposed retention for your later review: configurable 90-day retention of
  unused previous versions, never current/referenced versions; recycled assets
  retain the approved 30-day restoration window. Neither policy purges anything
  until reviewed and enabled after final acceptance. The retention setting is
  currently unset and unapproved.

## Next acceptance gate

Review these results before existing-media registration. The remaining phases
include unlimited file selection with sequential batches in both uploaders,
original-byte preservation at all entry points, the Media Library and Storage
Overview interfaces, video metadata/posters/preview, Suggested Images, shared
selectors and CSV matching/exports. They are not started or enabled at this gate.

Rollback retains the old files/URLs and restores only the affected media fields
from a specific snapshot. It must never restore stale pricing, weights, stock or
other unrelated product values. Registration has not happened, so no registration
undo is required. Destructive cleanup stays disabled until final acceptance.
