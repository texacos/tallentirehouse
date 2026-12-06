# Admin Printing dashboard: receipts and price labels

Yes, understood. A new **Admin → Printing** page with two modules: Receipt designer and Price labels (Design + Print). Below is the plan, plus the things you may have forgotten.

## Things worth adding (my suggestions)
- **Barcode on the label** (Code 128, equal to the SKU), so the till scanner can read every label. Without it, labels cannot be scanned at the till.
- **Quantity per product**: print one label per unit in Shop stock by default, or a number you type (e.g. 3 labels).
- **Variants**: labels are printed per size/colour, with the variant shown on the label.
- **Reprint list**: a ready-made selection of all products flagged "Reprint label" (SKU changed) and products whose USD price changed since their last label print.
- **Fabric by the metre**: label shows price "per metre".
- **Test print and alignment**: a "Print test label" button and small left/top offset sliders, because thermal printers often print slightly off.
- **Receipt extras**: shop address, phone, website, Instagram, opening hours, VAT number (TIN), return policy text ("Returns within 14 days with receipt"), and a thank-you message. VAT invoice receipts keep the VAT section automatically according to the existing VAT rules.
- **Live preview** at real size next to every setting, and "Reset to default".

## 1. Receipt designer
- Upload a logo (shown black and white, as the thermal printer prints it), choose its width and alignment.
- Header and footer text blocks: shop name, address, phone, website, social, VAT number, return policy, thank-you note.
- Show/hide each information block: date and time, receipt number, staff name, customer name, item SKU, item discounts, payment parts, change, VAT section (only where the VAT rules allow), voucher codes, receipt barcode for quick refund lookup.
- Move blocks up or down to change the order.
- Choose font (a few printer-friendly fonts), size (small / normal / large) and weight (normal / bold) for header, items and totals.
- Paper width: 80 mm (TM-T82), with 58 mm as an option.
- One active design used by every till receipt, refund slip and voucher slip; the Z-report keeps its fixed layout.
- Live preview with a sample sale; "Print test receipt".

## 2a. Price label designer
- Label size presets: **50 × 20 mm** (your stock) plus custom width/height in mm; you can save several label designs (e.g. "Small 50×20", "Fabric 60×40") and mark one as default.
- Tick boxes for fields: product name, variant (size/colour), SKU, barcode, USD price, LKR price, "LKR rate date", category, design, logo.
- Each ticked field: size (S / M / L), bold on/off, alignment (left / centre / right). Fields are placed top to bottom in the order you drag them; price and barcode can sit side by side.
- The LKR price uses the saved rate and the LKR rounding rule, printed with the rate date, e.g. "LKR 13,300 · rate 6/12/26". All amounts with comma separators.
- Warning in the preview if text does not fit the label size.

## 2b. Price label printing
- Search like the till: name, SKU, design, colour, price range, category buttons with breadcrumbs, Shop / Studio / any location, in stock only.
- Barcode scanner field: each scan adds that product (variant) to the print list, or adds 1 more label.
- Quick selections: "Latest CSV import" (every product created or updated by the most recent product import, across all categories), "Needs reprint", "Whole category", "All shown results".
- Print list with label quantity per row (+/−, default = Shop stock or 1), remove row, choose label design, preview.
- Print: one label per page at the exact label size, for the Zebra ZD230 driver (continuous roll, one label under the other).
- After printing, the "Reprint label" flag is cleared for those variants and the print date is recorded.

## Who can use it
Owner and admin edit designs. Owner, admin and manager can print labels.

## Technical details
- New route `src/routes/admin.printing.tsx` with tabs (Receipt, Label design, Print labels); tab in URL search state. Added to Admin menu.
- Tables (with GRANTs + RLS, write via `has_role` admin/owner):
  - `receipt_templates` (id, name, is_active, paper_width_mm, logo_path, settings jsonb: block order, visibility, fonts, texts).
  - `label_templates` (id, name, width_mm, height_mm, is_default, offset_x_mm, offset_y_mm, settings jsonb: fields, sizes, weights, alignment, order).
  - `label_print_jobs` (id, template_id, printed_by, printed_at, items jsonb) for history and clearing reprint flags.
  - `product_variants.label_printed_at` column (nullable).
- Logo in a storage bucket `print-assets` (public read, admin write); converted to grayscale in preview.
- Receipt rendering: one shared `ReceiptView` component driven by the active template, used by `TillPayment`, refunds and vouchers; `print-slip.ts` takes page width from the template. VAT visibility still comes only from `receiptShowsVat`/`offersCashVatInvoice`.
- Label rendering: `LabelView` with mm-based CSS, `@page { size: Wmm Hmm; margin: 0 }`, one label per page; Code 128 via existing `jsbarcode`, rendered at print time, never stored. LKR price via `tillRate` + `roundToIncrement` and the rate's date.
- Product search reuses the server-side `till_catalog` filters (without the Shop-stock-only rule) and `findTillItemByCode` for scans.
- Printing goes through the browser print dialog and the installed printer drivers (Epson TM-T82, Zebra ZD230 set to 50×20 mm). Direct ZPL printing is listed for later below.
- CSV import records an `product_import_batches` row (id, imported_by, imported_at, product_ids) so "Latest CSV import" can load that batch.
- Tests: LKR label price and rate date, label quantity defaults, reprint-flag clearing.

## Later, once the system is running
- Direct Zebra printing (ZPL via Zebra Browser Print) for faster printing without the print dialog.
- Shelf labels / fabric bolt labels in larger sizes.
- Email receipts to saved customers.
