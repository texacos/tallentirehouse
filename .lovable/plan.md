# Barcodes based on the SKU

## Rule
- Each size or colour's barcode is exactly its SKU (for example `CC-P-V-8`). It is created automatically and can't be edited.
- When a SKU is created or changes (new product, new variant, category or design change, single or bulk edit), the barcode changes with it automatically.
- The database stores the code as text. Labels draw it as Code 128 bars at print time.

## Old labels keep working
A category move changes the SKU, so labels already printed would stop scanning. To prevent that:
- Each old code is kept as an "old code" for that same item, so a scan still finds the right product.
- The item is marked "Label needs reprinting", so the future label printing screen can list it.
- Old codes are never given to a different item.

## Inventory tab
- The separate barcode field and the Generate button are removed, because the barcode is always identical to the SKU shown in the SKU field.
- Only a small Code 128 preview of the bars is shown, next to each SKU. It is for display only: drawn on screen from the stored code, never saved, and it changes nothing about scanning. If it ever fails to draw, only the picture is missing.
- Old codes are listed underneath, if there are any.

## Till scanning
- A scan that exactly matches a barcode or old code adds that item straight to the basket, as long as it is in stock at the Shop.
- A code that isn't found, or an item that is out of stock, shows a clear message.

## Technical details
- `product_variants.barcode` is filled by a database trigger as barcode = sku on insert and on SKU update. This covers every path, imports and bulk edits included.
- Make barcode unique among active variants.
- New table `variant_barcode_aliases(code unique, variant_id, retired_at)`, written by the trigger when a SKU changes. Grants: select for authenticated users, writes only through the trigger.
- New column `label_reprint_needed boolean default false`, set by the trigger.
- Backfill: fill every existing barcode from its SKU. The random `THB…` codes can be dropped, because none were saved.
- Till: an exact-match lookup on the server (barcode or alias), kept separate from catalogue search, using `tillAvailable`.
- Tests: barcode follows a SKU change, a scanned alias finds the item, and duplicate codes are rejected.
