# Descriptive names for bulk-uploaded product photographs

Separate from the Payment and Inventory Consistency project, which stays untouched and on hold, as do all deferred Media Library steps.

## What stays exactly as it is

- The `<SKU>_<Sequence>.jpg` filename convention, the Bulk Photos filename reader and SKU matching.
- Original filenames, filename aliases, media IDs, storage paths, physical files and image assignments.
- Duplicate detection and reuse of identical photographs.
- Sequential uploads, ADD as default, confirmed REPLACE.
- Product data, stock, prices, website visibility and every existing photograph's current name (no retrospective rename; no existing photograph currently has a SKU-style name).

## What changes

### 1. Descriptive name after successful attachment

When Bulk Photos has successfully attached a SKU-named photograph, its display name is set once:

- Product photograph: `Product Name – 01`
- Variant photograph: `Product Name – Variant Attributes – 01`

Rules:

- The complete saved product name is always kept, including the word `Various` where it already appears in that name.
- Variant colour, then size, are added only when they are not already contained in the product name (compared without regard to capitals or punctuation).
- `Various` is only never appended as an additional colour attribute.
- Sizes with metric and inch parts use the metric part, tidied: `60 x 40cm / 24" x 16"` becomes `60 × 40 cm`. Other sizes are used as written.
- The number for a product photograph starts from its place in the product's gallery at the moment of attachment. If that would produce a display name another photograph already has (for example after gallery deletions or reordering), it advances to the next unused number. Existing photographs are never renamed to make room. A variant photograph starts at 01 under the same rule.
- A photograph that is uploaded but not attached keeps its filename-based name.

### 2. Names are set once and then left alone

A name is only written when the photograph still carries its automatic filename-based name. It is never written when:

- the name was assigned manually,
- the photograph already received a descriptive name (repeat upload, retry, resume, REPLACE with identical content, or reuse on another product or variant),
- an administrator used "undo automatic name".

Reused photographs keep their first name and gain the additional product or variant as a searchable association. Later gallery reordering or product renaming does not alter a name already given.

The existing "automatically named" indicator and undo control in the photograph details apply to these names; undo restores the filename-based name and it is not regenerated afterwards.

### 3. Search by design and colour

Media Library search (and the photograph selector, which shares it) additionally matches the associated product's Design and Colour fields, independently of the product name. This covers product photographs, explicit variant photographs and inherited main photographs. Existing search behaviour, including case-insensitive partial matching, is retained.

## Verification

Carried out only on isolated test products and test photographs (hidden from normal browsing, removed afterwards), with before/after fingerprints of live products, variants, stock, media records and assignments:

| Scenario | Expected |
|---|---|
| Simple product, several photographs | `Name – 01`, `– 02`, `– 03` in gallery order |
| Variable product, inherited main photograph | Main photograph named as product photograph; found by variant SKU, size and colour |
| Variable product, explicit variant photograph | `Name – attributes – 01`, without repeating words already in the product name |
| Identical photograph reused across variants | First name kept; every variant searchable; one stored file |
| Manually named photograph | Name unchanged after attachment and re-upload |
| Product colour `Various` | Not added to the name; found by searching `Various` |
| Design and colour search | Found by Design value and by Colour value not present in the name |
| Repeat upload, retry and REPLACE with same files | Names unchanged |
| Attachment after gallery deletion and reordering | New name takes the next unused number; no existing name changes |
| Product name containing `Various` | Name kept in full |
| Undo automatic name | Filename-based name restored and not regenerated |

Also: existing automated tests plus new tests for the naming rules; a short report of results.

## Technical details

- New pure helper `src/lib/media-association-name.ts` (name builder, attribute de-duplication, size tidy) with unit tests taken from the examples in the brief.
- `attachBulkPhotos` (`src/lib/bulk-photos.server.ts`): after a successful attach result, including an already-linked result on retry, read the import rows, product, variant and gallery position, build names and apply them through one guarded database function.
- One migration:
  - allow `media_assets.name_source = 'association'` alongside `legacy`, `manual`, `original`;
  - `media_apply_association_name(asset, name)`: updates only where `name_source = 'legacy'` and the stored name is the SKU-style upload filename; service role only; the collision check against existing display names and the update run under one lock so simultaneous attachments cannot take the same number;
  - `media_visual_documents`: show the stored name for `association`, and count it as automatically named; the existing generic-filename rule (`master.jpg`, `source.jpg`, `01.jpg`) is unchanged;
  - `media_browse`: one extra search condition matching `products.brand` / `products.colour` through the photograph's product associations (including inherited variant associations), rather than adding JSON keys that would match unrelated words.
- `adminMediaEdit` undo: for an `association` name, restore the original filename when marking it `original`.
- `parsePhotoFilename`, `attach_product_photos`, `register_product_photo`, `media_reserve_upload`, aliases and storage are not modified.

## Rollback

Reverting the migration and code restores filename-based display; names already written can be returned to the original filename from the retained version record. No files or assignments are involved.
