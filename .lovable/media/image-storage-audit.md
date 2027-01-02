# Media Library — Image Storage Audit and Final Interface Refinements

2 January 2027 · Administrator review · No physical consolidation authorised

## Executive findings

- Feather Cushion – Fuchsia Red, SKU **CC-F-FR-15**, has **21 physical files** across its three square photograph families: three legacy masters and eighteen derivatives.
- Fresh downloads verified **one unique master by content and six unique derivatives**. All corresponding files across the three families are byte-for-byte identical, not just visually similar.
- Current square-family storage: **3,458,667 bytes (3.30 MiB)**. One retained copy of each unique content would require **1,152,889 bytes (1.10 MiB)**. Potential exact-duplicate savings: **2,305,778 bytes (2.20 MiB; 66.67%)**.
- This is a **conditional consolidation estimate**, not savings achieved. Safely serving every existing public URL and retaining rollback backups must be addressed first. Keeping all backups in the same counted storage would eliminate net savings.
- New compatible product uploads already share assets across product, variant, Bulk Photos and prepared-library entry points. Reassignment/inheritance creates no variant-specific files. Universal cross-profile reuse cannot be certified: raw uploads and Hero geometry have explicit limitations.
- The non-destructive interface refinements are in place. Test assets remain stored/protected and counted, but standard browsing/selectors hide them. Available sizes appear once per resolution, with every underlying record accessible in Technical Details.
- No existing media was deleted, consolidated, moved or re-encoded; no live product assignments or business fields were changed. Phase 6 remains disabled.

## 1. Feather Cushion: detailed physical inventory

### Families and live assignment evidence

All paths below are relative to `/api/public/product-images/`.

| Family | UUID folder | Existing assignment |
|---|---|---|
| Main square | `8e45308b-5382-47bd-aa77-4c06e01ab167` | Main product gallery, position 1 |
| 50 × 50 square | `2195f28d-168c-4a91-b5dc-62befc8430e0` | Explicit 50 × 50 cm variant photograph |
| 60 × 60 square | `2dbc3401-09e2-4107-ac34-dbc4bf9e403b` | Explicit 60 × 60 cm variant photograph |

The **60 × 40 rectangular photograph is a separate family**, outside these totals, and must remain explicit. The live product has `sell_online=false`, already present when this request began. It was not changed to make the website testable. “Component uses” below means a code-backed consumer when the photograph is shown, not proof that a public website visit currently loads this hidden product.

Legacy masters are labelled **best available legacy master**, not certified original source uploads: original filenames and original source bytes were not recorded for those historical files. The fact that the three retained masters are identical is independently verified.

### File-by-file inventory

Every row was freshly downloaded, dimension-read and SHA-256 verified on 2 January. “Other identical files” counts matching retained locators from the prior full inventory, with both corresponding files in these three families freshly reverified. “Referenced” distinguishes saved assignment from responsive delivery; absence of a saved derivative URL is not absence of use.

| Family | Physical file | Role | Dimensions | Format | Bytes | Other identical files | Current reference / component | Automatically generated? |
|---|---|---|---|---|---:|---:|---|---|
| 50 × 50 square | 2195f28d-168c-4a91-b5dc-62befc8430e0/optimized/w1200.jpg | Derivative | 1200 × 1200 | JPEG | 293013 | 2 | Saved gallery/variant URL; detail, gallery, cart/checkout; responsive fallback; library detail | Yes, upload preparation |
| 50 × 50 square | 2195f28d-168c-4a91-b5dc-62befc8430e0/optimized/w1200.webp | Derivative | 1200 × 1200 | WEBP | 215210 | 2 | Responsive ProductImage candidate: detail/high-DPR lists/gallery/drawer | Yes, upload preparation |
| 50 × 50 square | 2195f28d-168c-4a91-b5dc-62befc8430e0/optimized/w400.jpg | Derivative | 400 × 400 | JPEG | 39949 | 2 | Responsive ProductImage candidate; POS small-picture source; library thumbnail candidate | Yes, upload preparation |
| 50 × 50 square | 2195f28d-168c-4a91-b5dc-62befc8430e0/optimized/w400.webp | Derivative | 400 × 400 | WEBP | 33746 | 2 | Responsive ProductImage candidate; POS small-picture source; library thumbnail candidate | Yes, upload preparation |
| 50 × 50 square | 2195f28d-168c-4a91-b5dc-62befc8430e0/optimized/w700.jpg | Derivative | 700 × 700 | JPEG | 109050 | 2 | Responsive ProductImage candidate: cards/detail/gallery/drawer | Yes, upload preparation |
| 50 × 50 square | 2195f28d-168c-4a91-b5dc-62befc8430e0/optimized/w700.webp | Derivative | 700 × 700 | WEBP | 85338 | 2 | Responsive ProductImage candidate: cards/detail/gallery/drawer | Yes, upload preparation |
| 50 × 50 square | 2195f28d-168c-4a91-b5dc-62befc8430e0/original/master.jpg | Legacy master | 1200 × 1200 | JPEG | 376583 | 2 | Library original/best-available preview, details and download; not a saved storefront assignment | Legacy prepared master; original source provenance unknown |
| 60 × 60 square | 2dbc3401-09e2-4107-ac34-dbc4bf9e403b/optimized/w1200.jpg | Derivative | 1200 × 1200 | JPEG | 293013 | 2 | Saved gallery/variant URL; detail, gallery, cart/checkout; responsive fallback; library detail | Yes, upload preparation |
| 60 × 60 square | 2dbc3401-09e2-4107-ac34-dbc4bf9e403b/optimized/w1200.webp | Derivative | 1200 × 1200 | WEBP | 215210 | 2 | Responsive ProductImage candidate: detail/high-DPR lists/gallery/drawer | Yes, upload preparation |
| 60 × 60 square | 2dbc3401-09e2-4107-ac34-dbc4bf9e403b/optimized/w400.jpg | Derivative | 400 × 400 | JPEG | 39949 | 2 | Responsive ProductImage candidate; POS small-picture source; library thumbnail candidate | Yes, upload preparation |
| 60 × 60 square | 2dbc3401-09e2-4107-ac34-dbc4bf9e403b/optimized/w400.webp | Derivative | 400 × 400 | WEBP | 33746 | 2 | Responsive ProductImage candidate; POS small-picture source; library thumbnail candidate | Yes, upload preparation |
| 60 × 60 square | 2dbc3401-09e2-4107-ac34-dbc4bf9e403b/optimized/w700.jpg | Derivative | 700 × 700 | JPEG | 109050 | 2 | Responsive ProductImage candidate: cards/detail/gallery/drawer | Yes, upload preparation |
| 60 × 60 square | 2dbc3401-09e2-4107-ac34-dbc4bf9e403b/optimized/w700.webp | Derivative | 700 × 700 | WEBP | 85338 | 2 | Responsive ProductImage candidate: cards/detail/gallery/drawer | Yes, upload preparation |
| 60 × 60 square | 2dbc3401-09e2-4107-ac34-dbc4bf9e403b/original/master.jpg | Legacy master | 1200 × 1200 | JPEG | 376583 | 2 | Library original/best-available preview, details and download; not a saved storefront assignment | Legacy prepared master; original source provenance unknown |
| Main square | 8e45308b-5382-47bd-aa77-4c06e01ab167/optimized/w1200.jpg | Derivative | 1200 × 1200 | JPEG | 293013 | 2 | Saved gallery/variant URL; detail, gallery, cart/checkout; responsive fallback; library detail | Yes, upload preparation |
| Main square | 8e45308b-5382-47bd-aa77-4c06e01ab167/optimized/w1200.webp | Derivative | 1200 × 1200 | WEBP | 215210 | 2 | Responsive ProductImage candidate: detail/high-DPR lists/gallery/drawer | Yes, upload preparation |
| Main square | 8e45308b-5382-47bd-aa77-4c06e01ab167/optimized/w400.jpg | Derivative | 400 × 400 | JPEG | 39949 | 2 | Responsive ProductImage candidate; POS small-picture source; library thumbnail candidate | Yes, upload preparation |
| Main square | 8e45308b-5382-47bd-aa77-4c06e01ab167/optimized/w400.webp | Derivative | 400 × 400 | WEBP | 33746 | 2 | Responsive ProductImage candidate; POS small-picture source; library thumbnail candidate | Yes, upload preparation |
| Main square | 8e45308b-5382-47bd-aa77-4c06e01ab167/optimized/w700.jpg | Derivative | 700 × 700 | JPEG | 109050 | 2 | Responsive ProductImage candidate: cards/detail/gallery/drawer | Yes, upload preparation |
| Main square | 8e45308b-5382-47bd-aa77-4c06e01ab167/optimized/w700.webp | Derivative | 700 × 700 | WEBP | 85338 | 2 | Responsive ProductImage candidate: cards/detail/gallery/drawer | Yes, upload preparation |
| Main square | 8e45308b-5382-47bd-aa77-4c06e01ab167/original/master.jpg | Legacy master | 1200 × 1200 | JPEG | 376583 | 2 | Library original/best-available preview, details and download; not a saved storefront assignment | Legacy prepared master; original source provenance unknown |

The 1200 JPEG URL is a direct saved assignment for each family. Other JPEG/WebP sizes are generated source-set candidates, selected by the browser according to display width, DPR and format support. Library grouping retains and can expose all three historical families; it does not rewrite assignments. POS uses the eligible variant/main image and small responsive candidates. Plain cart images currently load the saved full-size JPEG. The exact set fetched depends on selection and viewport; every file is not fetched on every visit.

### Verified totals and duplicate classes

| Measure | Current | Exact-content consolidation target |
|---|---:|---:|
| Master files | 3 | 1 |
| Master bytes | 1,129,749 | 376,583 |
| Derivative files | 18 | 6 |
| Derivative bytes | 2,328,918 | 776,306 |
| All physical files | 21 | 7 |
| All bytes | 3,458,667 | 1,152,889 |
| Potential master savings | — | 753,166 bytes |
| Potential derivative savings | — | 1,552,612 bytes |
| Potential total savings | — | 2,305,778 bytes |

**Identical masters:** the three `original/master.jpg` objects share SHA-256 `8a8cad9e3181a4b5d47906fe8584b5be33e6b9e0904dcfea018a17535586c3cb`.

**Identical derivatives:** each of the six resolution/format combinations has three copies sharing its own SHA-256. Thus there are six distinct derivative contents, each repeated twice.

**Visually equivalent but differently encoded:** JPEG and WebP at the same resolution depict the same composition, but they are neither byte-identical nor decoded-pixel-identical. Their RGB pixel RMSE (0–255 channel scale) is about **6.30 at 400 px, 5.90 at 700 px, 5.00 at 1200 px**. This is an encoding difference measurement, not a perceptual colour-accuracy score or approval to remove either format. The 1200 legacy master and 1200 JPEG rendition also have different bytes. They must not be merged as exact duplicates.

No intentional crop, square/rectangle distinction or differently encoded rendition is counted as an exact duplicate. Dimension equivalence in the interface is presentation grouping only.

## 2. Website-wide storage audit

Live registered metadata contains **128 assets, 128 versions and 225 non-poster derivatives**, representing **353 distinct file locators** and **46,593,134 bytes (44.43 MiB)**. This comprises 172 Cloud objects, 100 retained static product files and 81 registered external/CDN files. A direct Cloud object inventory confirms **172 files / 24,266,308 bytes (23.14 MiB)**. External/static metadata contributes **22,326,826 bytes (21.29 MiB)**; those external locators were not all freshly downloaded in this turn.

These totals include the three protected acceptance fixtures. They are not a billing statement, the whole account's storage, or proof of external CDN billable allocation. Registered exact-hash savings remain an **estimate of 3,796,891 bytes (3.62 MiB)**, including Feather; do not add Feather savings again. Partial/orphan/unregistered objects require a fresh complete manifest before physical cleanup. This turn freshly reverified every Feather file, not every site's file.

### Generation and delivery architecture

| Area | Source evidence | Current behaviour / implication |
|---|---|---|
| Product and variant preparation | `src/lib/product-image-prepare.ts:encode, prepareProductImage`; `src/lib/product-images.ts:9–13` | JPEG/PNG/WebP input ≤8 MiB; square, at least 1200 px. Retains original bytes. Generates 400², 700², 1200² WebP and JPEG at canvas quality 0.82. Exactly 1200² JPEG is reused byte-for-byte as the 1200 JPEG rendition; matching-size WebP is reused as WebP. `_preserveJpeg` argument has no effect. |
| Product storage | `src/lib/product-images.server.ts:storeProductImage` | Writes original plus each supplied rendition as separate UUID-scoped objects, `upsert:false`. Normal supported-encoder result: **7 objects**, including an avoidable second physical copy of an already-1200 JPEG original. Byte reuse in memory is not storage deduplication. No automatic 160/200 px product derivative. |
| Entry points | `src/lib/product-images.functions.ts:adminProductImageUpload`; `src/lib/bulk-photos.server.ts:59–60`; `src/lib/hero.functions.ts:100–101`; `src/lib/media-library.functions.ts:adminMediaUpload` | Product uploader, bulk photos and prepared library uploads converge on `storeSharedImage`; Hero does likewise with a different profile. Variant selection/inheritance does not itself generate files. |
| Responsive URL recognition | `src/lib/product-images.ts:MANAGED_RE, STATIC_RE, responsiveSources`; `src/components/site/ProductImage.tsx:8–47` | Only relative managed `…/optimized/w1200.jpg` and numeric static `/products/<slug>/<n>.jpg` get responsive candidates. Managed: 400/700/1200 JPEG + WebP; static: 160/400/700/1200 JPEG. Other URLs—including absolute versions of otherwise managed URLs, raw originals and CDN assets—fall back to plain `img`. |
| Product lists/search | `src/components/site/ProductCard.tsx:16–20`; `src/components/site/SearchBox.tsx:161–164`; `src/routes/shop.tsx`, `src/routes/search.tsx` | Cards advertise 25vw desktop / 50vw tablet / 100vw mobile. Search suggestions advertise 44 px. Small managed images still start at 400 px. |
| Detail/gallery/variant choice | `src/components/site/ProductView.tsx:140–150,243–273`; `src/lib/products.ts:productGalleryImages`; `src/lib/media-library.ts:inheritedImage` | Main detail image uses 50vw desktop / 100vw mobile, eager/high-priority; gallery thumbnails advertise 120 px. Explicit variant image wins; blank variant image dynamically inherits the first main image. Gallery deduplicates URL strings, not visually identical families. |
| Basket drawer | `src/components/site/CartDrawer.tsx:66–69` | Responsive `ProductImage`, 88 px display hint, same variant inheritance. |
| Basket and checkout page | `src/routes/cart.tsx:220–228`, import/use of `createCheckout`; `src/routes/checkout.return.tsx` | Basket, address and checkout initiation live on `/cart`. Its 128–144 CSS-pixel photograph is a **plain img**, so normal managed URLs fetch the 1200 JPEG. Payment return page is not a second responsive product gallery. No photo derivatives are generated by checkout code. |
| POS | `src/lib/till.server.ts:230`; `src/components/till/TillScreen.tsx:32–41,840–876` | Variant/main inheritance; responsive candidates filtered to 160/400 px, with `sizes="210px"`. Managed photos therefore use **400 px only**; static photos can use 160/400. Unrecognised URLs fall back to their full source. Current cap means a 210 px tile cannot request a 700 px image on high-DPR screens. |
| Library grid/detail | `src/lib/media-library.ts:mediaThumbnail, mediaUrl`; `src/components/admin/media/MediaLibrary.tsx:47,58`; `MediaDetails.tsx:22` | Thumbnail chooses the narrowest known candidate ≥300 px (or poster), with no format preference/srcset; normal product result is 400 px, Hero 640 px, raw image potentially full original. Grid control supports 120–300 CSS px; list thumbnail is 64 px. Detail prefers w1200 JPEG; otherwise ready original. The 300/700 HTML dimensions do not create or resize stored files. |
| Hero | `src/lib/hero.ts:HERO_WIDTHS, srcSetOf, fallbackSrc`; `src/lib/hero-image.ts:encode, prepareHeroImage`; `src/lib/hero.server.ts:storeSlideAssets`; `src/components/site/HeroSlider.tsx:14,39–55` | Exactly 1920×1080 input, ≤8 MiB. Original plus JPEG/WebP at widths **640/960/1280/1920**, height preserving 16:9: normally **9 objects**. Original JPEG bytes also stored at w1920.jpg. Display advertises 58vw desktop / 100vw mobile; JPEG fallback is largest rendition. Object-cover can crop what is visible. |
| Editorial / Our Story | `src/routes/about.tsx:1–75,270–300` and named image-set constants | Separate, already-authored asset-pointer families, not runtime product/Hero generation. JPEG + WebP widths 480/960/1440, with 1920 or 1800 for selected families. `StoryPhoto` uses responsive picture, natural aspect ratio, lazy/async images, typically 384/768/1024 px desktop hints. |
| Additional clothing imagery | `src/components/site/clothing/ClothingUI.tsx:12`; `src/components/admin/styles/GarmentStylesEditor.tsx:56` | Plain `img` consumers exist outside product cards; universal optimisation/reuse cannot be inferred from `ProductImage`. |

### Delivery and processing costs

`src/routes/api/public/product-images.$.ts` and `hero-images.$.ts` validate paths, download from private Lovable Cloud buckets using the server admin client, then return **public, one-year immutable** responses. They do not resize, negotiate formats, inspect media IDs/aliases, or consult a canonical URL mapping. Public knowledge of an accepted path is sufficient to read it; the private bucket is not end-user access protection for these images. Hero additionally sets `nosniff` and inline disposition.

Generation runs in the uploader's browser, keeping image processing off the edge but consuming admin CPU and sending base64 master/renditions. Library uploads also include source and prepared master strings. Deduplication happens **after** preparation/submission, so “no new objects” does not mean “no processing or transfer cost.” Base64 expands binary payloads by approximately one third. Actual CDN hit rate, invocation/egress costs and browser selection require measurement; response headers alone do not prove edge-cache effectiveness.

Editorial pointers use a distinct `/__l5e/assets-v1/…` namespace (example `src/assets/story/indigo-dyeing-w480.webp.asset.json`: declared size 27,182 bytes). Pointer metadata is not a fresh physical-file inventory or download verification.

### Colour profiles, metadata and canvas effects

**Implemented:** both preparation paths retain master bytes. Exactly 1200 JPEG products and 1920 JPEG Hero fallbacks retain original bytes too. Other renditions pass through `createImageBitmap` → default 2D canvas → `drawImage` → `toBlob(…,0.82)`. There is no explicit colour-space policy, ICC copying, perceptual colour validation, matte colour, or deterministic encoder/version tracking. Product geometry is constrained square rather than automatically cropped from a rectangle.

**Consequences to validate, not measured defects:** browser colour conversion/encoding can change textile colours and fine weave; derivative ICC/EXIF preservation is not guaranteed. Unchanged JPEG fallback and canvas WebP can differ. Transparent PNG/WebP converted to JPEG loses alpha; without an explicit matte, unwanted backgrounds can result. CSS `object-cover` changes composition, not stored pixel bytes. Byte-preserving masters may retain embedded metadata, including location information, and originals are accessible through the public proxy when the path is known.

**Recommendation:** retain archival originals unchanged; create explicitly colour-managed sRGB delivery representations, preserve/normalise orientation, define alpha/matte policy, and compare real textile swatches/reds/indigos in Safari, Chrome and Firefox. Do not equate pixel dimensions, quality=0.82, matching hashes of masters, or mocked “ICC” test strings with proven colour fidelity. Reuse 1200 JPEG directly only after byte-size, profile, orientation and metadata/privacy checks.

### Recommended size/format policy — proposed, not implemented

| Use | Recommended starting policy | Rationale |
|---|---|---|
| Product detail / lists | **Retain 400,700,1200**; WebP preferred + JPEG compatibility | Current responsive consumers use these tiers; 1200 is useful for ~600 CSS px at DPR2. Larger sources would need separate evidence of zoom/detail demand. Do not replace mobile cards with full originals. |
| Search, admin list, drawer, gallery thumbs | Add one shared **160 or 200 px** tier only after measurement; retain 400 for larger/high-DPR tiles | 44/40/64/88 px displays waste bandwidth at 400. Share the tier across consumers rather than per-component duplicates. |
| POS | Keep shared **400 px**; optionally allow 700 for genuinely large/high-DPR tiles | A ~210 CSS-pixel tile already needs ~420 physical pixels at DPR2; a 160/200-only POS replacement would reduce quality. A dedicated smaller POS family is not automatically beneficial. |
| Library | Continue shared 400; optionally 160/200 for list/small grid, 700 for 300 px DPR2 preview | Existing 400 is already a useful thumbnail. Biggest gap is raw/large editorial originals with no small representation. Generate aspect-preserving previews, not destructive square crops. |
| Basket/checkout | Switch plain image to responsive delivery with a truthful ~144 px size hint | Reuses existing 400 now; smaller tier later. No new checkout-specific family. |
| Hero | Retain **640/960/1280/1920**, WebP + JPEG initially | Useful full-width/mobile and desktop DPR coverage; audit actual candidate selection before removing 960 or 1280. |
| Editorial | Retain declared **480/960/1440/(1800 or 1920)** where used | Real responsive art families; not duplicate originals simply because grouped in the library. Don't upscale the 1440-only families. |

Every JPEG/WebP pair is not necessarily byte-efficient, but both formats currently have real delivery roles. JPEG supplies fallback, direct consumers and canonical product URLs; WebP supplies preferred picture sources. **Do not remove all JPEG derivatives or all high-resolution WebP.** Compare per-image encoded byte sizes and visual quality before selecting which representations merit future generation; consider a largest-JPEG-plus-responsive-WebP policy only after consumers/compatibility contracts are redesigned. AVIF is not generated; defer adding a third full set until net savings justify processing/storage complexity.

Illustrative **measurement targets, not observed sizes or hard acceptance limits**: 160/200 photo ≤10–25 KiB; 400 ≤25–60 KiB; 700 ≤60–130 KiB; 1200 ≤130–300 KiB; 1920 Hero ≤200–450 KiB. Complex textiles may exceed these to preserve weave/colour. Report median/p95 bytes, visual review and real mobile LCP before enforcing budgets.

The clearest redundant physical objects are preserved JPEG masters copied into their largest JPEG rendition path. A future mapping can point both representations at one object without re-encoding. Existing objects must remain until every historical public path is served compatibly. Repeated generation on re-upload could be avoided with an authenticated content-check/reservation before preparation; that is a proposal, not current behaviour.


## 3. Future reuse: isolated demonstration and limits

### What was exercised

1. The existing **protected isolated square acceptance fixture** was downloaded unchanged and uploaded twice through Media Library using the same bytes and original filename. Both downloaded CSV reports returned **reused**, the same asset ID and the same 1200 JPEG URL; no new asset/version/derivative records appeared.
2. That fixture remains **one physical original plus six shared derivatives**, protected and separate from any live product assignment. Its original is 7,312 bytes. The registered totals remain 128 assets / 128 versions / 225 derivatives; no assignment snapshots were added during this request.
3. A kept isolated automated test calls the real shared storage helper for four compatible requests, representing main, 50 cm, 60 cm and another gallery. It asserts the same asset/URL, the shared six-rendition set, filename-alias registration and **zero physical writes** after readiness. Storage/database responses are controlled test doubles; this does not simulate PostgreSQL locking.
4. Existing isolated Feather tests verify main-square inheritance for both square sizes, unchanged explicit rectangular image, gallery ordering, CSV round-trip and variant weights. No live product was created or assigned for these checks.
5. Source inspection confirms product/variant uploads, Bulk Photos and prepared library uploads converge on `storeSharedImage(...,'product')`. Thus reuse does not depend on the target product or variant name. Reference reuse across another product/gallery adds no file-generation step.

### Precise guarantee

**For the same exact original bytes, a ready compatible product asset with suitable existing renditions is reused; selecting that same asset as main and two square variants does not generate three image families.** Blank variant images inherit dynamically and generate no files at all. Compatible section selection reuses the existing representation.

**Not a universal guarantee:**

- Product, Hero and raw profiles reserve independently. Hero requires 1920 × 1080; square products require square ≥1200. An unchanged square original cannot satisfy Hero geometry. General editorial/raw uploads do not automatically gain all product/Hero renditions.
- A raw original later submitted as prepared product can gain a second original because the current reuse check requires a compatible largest JPEG rendition. Profile-independent archival-original deduplication needs a separately reviewed change.
- Visually identical re-exports with different metadata, profiles or encoding are different hashes. They are not automatically reused as exact content.
- The current legacy reuse gate checks the largest JPEG, not every rendition or its object existence. A ready record with an incomplete manifest can be reused. Missing-output/browser-encoder and interrupted/concurrent upload cases need dedicated acceptance before claiming universal completeness.
- Repeated upload preparation still performs browser encoding and base64 transfer before the server reports reuse. Reuse saves new stored objects, not all client CPU/transfer.
- A new 1200 JPEG upload preserves its bytes but currently stores those bytes in **both** the original object and w1200 JPEG object. There is one original record and one shared derivative set, but an avoidable duplicate physical copy inside that set. An unchanged original/rendition locator mapping is an optimisation proposal, not implemented here.

A real repeat upload was exercised for Media Library. Other entry points are confirmed by their shared code path and controlled helper tests, **not separately live-uploaded into real products**, and end-to-end till/checkout acceptance remains unclaimed. The tests do not prove browser colour rendering, universal raw-to-prepared reuse, or concurrency safety for consolidation.

## 4. Non-destructive interface refinements

- **Available Image Sizes:** one normal option per resolution, with JPEG/WebP listed together. Feather Square shows **400, 700 and 1200 px**, not 21 repeated options. Differently encoded files remain distinct in Technical Details.
- A concise **“2 historical duplicate originals retained (identical bytes)”** summary appears for Feather Square. It is based on verified hash + distinct URL, not arbitrary visual membership.
- **Technical Details** retains every master, derivative, media/version ID, URL and recorded usage. Original/Best Available download remains a single primary action.
- **Test Assets:** the three protected fixtures are hidden from standard All Media, Recently Uploaded, product/Suggested/Hero selectors. They remain available through Technical → Test Assets in the main library; selectors hide that collection and the server excludes test rows even if requested as a selector.
- Storage & Statistics still includes fixtures; protection was not removed and no files were deleted.
- Names can occupy **two lines**, with full hover/title text and rename action. Square/Rectangle is placed on its own line so the distinguishing information is not truncated away.
- Category paths use real parent relationships and display **Home → Cushions → Cotton Cushions**. Each segment navigates to that category's media. Following a detail-panel category link closes the panel; toolbar category segments also navigate.
- **Recently Uploaded** now uses genuinely `uploaded` assets within 30 days, not historical migration registration dates. It is currently empty after excluding the three fixtures. Historical original upload dates remain unknown rather than invented.

Dates in other general From/Until filters and legacy Newest/Oldest sorts still refer to registration timestamps; those were not converted to a new archival-date model. Historical upload dates can only be recovered from reliable original metadata, not assumed.

## 5. Safe optimisation plan — proposal for review

Implement in this order, only after approval:

1. **Reliable manifests and preflight reuse:** require/describe complete compatible rendition manifests, test unsupported encoders and partial/concurrent uploads, and check ready content before doing unnecessary browser encoding. Preserve immutable originals and colour profiles.
2. **One archival original, reusable profile renditions:** separate content identity from product/Hero/raw delivery profiles. Reuse archival bytes once, then attach compatible geometry/colour/format rendition sets. Preserve profile differences; no automatic crop or re-encode of existing files.
3. **Remove largest-JPEG physical duplication for future uploads:** let unchanged 1200 product JPEG / 1920 Hero JPEG fallback map to the same original object while preserving both public URL contracts. Do not silently drop the legacy fallback path.
4. **Use existing responsive sources everywhere appropriate:** address the plain cart/checkout image and raw thumbnail fallback first. Reuse existing shared 400/700/1200 sources rather than creating checkout-specific files.
5. **Optional shared small thumbnail:** measure 160 or 200 px for 44/64/88 px search/list/drawer/thumb views. Keep 400 for POS and larger library grids; consider 700 for high-DPR 300 px grids. A small-only POS thumbnail is not sufficient for a 210 px DPR2 tile.
6. **Colour and format validation:** retain master bytes; define colour-managed delivery, orientation and transparency/matte behaviour. Compare real textile colours in major browsers. Retain existing JPEG/WebP responsive tiers until measured visual/loading/compatibility evidence supports fewer formats.
7. **Measure before expansion:** record per-image sizes, mobile load/LCP, cache hits, generation/transfer and delivery costs. Avoid adding AVIF or another full tier merely because it is available. Exact billing rates/allowance and real visitor performance were not available in this audit.

No changes to derivative generation, delivery format contracts or existing physical media have been made under this interface authority.

## 6. Separate reversible consolidation plan — proposal only

### A. Inventory and recovery baseline

Create an immutable manifest of every exact locator, content hash, bytes, dimensions, format, profile/orientation/crop, version, alias, protection and usage. Include original/rendition paths, static/CDN references, partial uploads and possible external URLs. Snapshot all product galleries/order, explicit and inherited variants, Hero settings and registrations. Validate recovery backups byte-for-byte before any removal approval.

### B. Canonical original and compatible derivatives

For Feather, choose the main square master at `8e45308b…/original/master.jpg` as the proposed canonical content because it is the existing main gallery family and verified identical to both square-variant masters. Retain the three original media IDs as durable aliases/references with their provenance; do not delete or reinterpret historical identities.

Reuse the six existing matching derivative contents of that family. Verify each derivative independently by SHA-256, dimensions, MIME and colour/orientation/crop compatibility. Do not equate JPEG/WebP or merely visual similarity with identical content; do not touch the rectangle. No new re-encoding is needed for exact Feather consolidation.

### C. Preserve every public URL first

Introduce a **durable delivery mapping** from every old namespace/bucket/path to the canonical physical content. All 21 Feather URLs must continue returning the same bytes and MIME, including synthesised 400/700/1200 JPEG/WebP children. Keep external hotlinks and immutable cache semantics. Media-ID/filename aliases alone do not preserve an HTTP path after its object is removed: the current delivery handlers address objects by their path.

The main and explicit variant assignments and gallery order remain unchanged. Test old and new URLs from cold/warm caches and both relative/absolute links. Do not assume no internal usage means no external consumers; logs cannot prove absence of saved external links. Static `/products/` and external/CDN namespaces need their own supported mapping or retained files.

### D. Concurrency and reversible activation

Use stable-order transaction/advisory locks over all participating media/version/assignment groups, expected revisions/checksums and a mapping journal. Every upload/assignment/consolidation writer must participate; current per-upload reservation locking alone is insufficient. Abort and recompute if assignments change. Activate mappings atomically while retaining the old objects, IDs, aliases and all assignment values.

### E. Shadow verification before deletion approval

With old objects still present, verify mapped bytes, MIME, status, responsive child requests and all selling/display surfaces, external links, protection and explicit/inherited variant behaviour. Test an assignment occurring during consolidation and an interrupted run. Provide a reconciled report before any separately authorised physical removal.

### F. Rollback and true savings

Rollback must disable/revert mappings and restore original locators from verified backups without changing gallery or variant assignments. Test this before a removal window. Keep backup location, retention, availability and restoration SLA explicit. Report both active-store reduction and **net storage after backups/CDN copies**, not just removed-object counts.

For Feather, the conditional target is seven retained unique contents / 1,152,889 bytes, with 2,305,778 bytes of active-store duplicate removal. If the other fourteen objects remain in counted backups, net total-storage savings are zero until those backups are separately approved for expiry or moved to an explicitly authorised backup destination. There is no authorised physical removal in this request.

**Visual grouping** changes browsing metadata only and saves zero physical bytes. **Physical consolidation** changes where bytes are stored/served and requires mapping, backup, locking and acceptance. Phase 6, permanent deletion, consolidation and automatic purging remain disabled.

## 7. Verification and remaining boundaries

- Fresh Feather downloads: **21/21 successful**, sizes/dimensions/formats/hashes verified. All three masters and all corresponding derivatives are exact duplicates.
- Application tests: **43 files / 281 tests passed**. New tests cover size grouping, exact duplicate counts, parent-first ancestry, compatible ready-asset reuse and incompatible Hero geometry.
- Running application: standard/recent/test collections, three Feather size options, duplicate summary, technical-record access, category navigation, mobile controls and product selector exclusion exercised. Isolated protected repeat uploads and CSV downloads succeeded twice with unchanged storage counts.
- Independent review of the initial refinement diff: **0 critical / 0 high**. Later narrow selector exclusion and name refinements were verified by compilation/browser/tests, not a second independent review.
- Live safety: **128 assets / 128 versions / 225 derivatives remain**; no assignment snapshots were created after this request began; permanent deletion/consolidation/purge flags remain false. Feather visibility was already false and remains untouched.
- A pre-existing **Clothing versus Taylored Living Clothing hydration warning** recurred; it was left unchanged as unrelated. Some repeated broad-collection browser runs exceeded the check window; the focused loaded Feather desktop/mobile check succeeded. No across-all-categories latency guarantee or large-catalogue performance certification is made.
- No new live product assignments, sellable test products, till PIN operations or paid checkout were performed. All-entry-point live uploads, universal cross-profile deduplication, full rendition completeness/concurrency and perceptual colour fidelity require the proposed follow-up acceptance work.
- Storage estimates are not realised savings or monetary cost quotes. Physical consolidation and derivative-policy changes await review/approval; this audit does not enable them.
