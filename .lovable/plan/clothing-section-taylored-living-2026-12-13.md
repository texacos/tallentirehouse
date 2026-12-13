# Clothing section — Taylored Living

## What I found in the current setup
- Categories already allow 3 levels (Clothing › Women › Dresses fits), and Clothing › Women, Men, Shawls & Scarves, Bespoke already exist — all empty (no clothing products yet).
- A product can already belong to several categories, so Norman Boxer Shorts can sit in Men's and Women's Loungewear as one product with one set of sizes, codes and stock. No duplicates needed. Its SKU comes only from its main category (the first one picked, e.g. Men › Loungewear); adding Women › Loungewear as a second category never changes the SKU.
- Products already have Colour, Collection, Brand and size variants with Material. There is no "garment style" yet.
- Product codes (SKUs) are built from the **first** category (the first one listed on the product, normally the most specific sub-category, e.g. Cotton Canvas → CC), the **Brand** field (used today as the textile design, e.g. "Stem Vetiver") and Colour. This matters below.
- Our Story and Locations pages exist; there is no Interior Design page yet.

## 1. Garment styles (new, managed in Admin)
New Admin → Garment Styles page. Each style has: name, permanent web address (e.g. /clothing/style/esme-dress), photo, silhouette & design description, optional name story, size & fit text, measurements table (size × measurement), which categories it shows under, visible on/off and display order.
Each product gets one **Garment style** dropdown in the editor. A style page lists every visible, in-stock-or-shown product with that style automatically.

## 2. Categories to add (under existing Clothing › Women / Men)
Women: Dresses, Tops & Shirts, Trousers & Shorts, Jackets, Loungewear.
Men: Shirts, Trousers & Shorts, Loungewear.
Existing: Shawls & Scarves, Bespoke.
"Loungewear — Shop All / Women / Men" is a combined page drawing from both Loungewear categories, not a separate category.
Garment names stay out of the menu; they appear as photo tiles on category pages.

## 3. Separate product fields
- **Brand**: no new field (the stored "Brand" field is the one shown as "Design" in Admin, so it stays the Design). The top category "Clothing" is renamed to "Taylored Living Clothing" (label only; its fixed web code stays), so every clothing product carries the label automatically.
- **Design**: stays exactly as it is today (the field already shown as "Design"). SKUs keep using it, so no existing SKU changes.
- **Colourway** (existing Colour), **Material**, **Textile technique** (new, e.g. block print), **Size** (existing variants), **Garment style** (new).
- **Main category**: the first category stays the one that sets the SKU prefix; the product edit screen in Admin → Products gets a separate "Main category" picker (extra categories are chosen below it), and the Products list shows each product's main category in its Category column, so adding extra categories never changes a SKU.

## 4. Pages
- /clothing — Taylored Living landing: campaign photo, intro text, photo links to Women, Men, Loungewear, Shawls & Scarves, Bespoke.
- Women / Men / each garment category page: photo tiles of the styles in it, then a product grid.
- Garment style pages as in section 1.
- Menu: SHOP › Clothing dropdown laid out as above on desktop, and a tap-to-open list on mobile. The rest of the top menu stays as it is today; Locations stays in the footer.
- Empty categories and styles are hidden automatically; the word "unisex" is never used.
- Editorial look: large photography, clean type, balanced spacing.

## 5. CSV import / export
New columns: garment_style (matched by name; unknown name rejects that row, so a typo never creates a duplicate style; new styles are created first in Admin → Garment Styles with an "Add style" button, then used in the import), textile_technique, and categories as a "|"-separated list with the main category first. All existing import rules stay (SKU matching, blank cells don't wipe, stock untouched).

## 6. Till
No change to how the till sells; clothing appears in the till's "Taylored Living Clothing" category (same name as the website) like other products. Styles are not shown in the till.

## What I need from you
- Campaign/garment photos when you have them. Until then, landing, category and style pages show neutral placeholder images you replace in Admin.
- Style descriptions, name stories and measurements — I'll create the 23 named styles (each sitting under its garment category, e.g. Dresses › Jo Dress, Esme Dress, Fiona Sundress, Priscilla Kaftan; every product is one style made in a particular textile design and colour) with placeholder text you update later in Admin.

## Technical details
- New table `garment_styles` (slug unique & fixed after creation, name, image_url, description, name_story, size_fit, measurements jsonb, category_slugs text[], is_active, sort_order); public read of active rows, admin write.
- `products`: add nullable `garment_style_id` (FK, indexed), `textile_technique text default ''`. Existing `brand` column unchanged; it stays shown as "Design" (no rename) so `generateSku` is untouched.
- Seed categories via migration under existing `women`/`men` with new slugs; depth trigger already enforces 3 levels.
- Routes: `clothing.tsx`, `clothing.$category.tsx`, `clothing.style.$slug.tsx`, `admin.styles.tsx`; product grids reuse `catalog_availability()` and `sell_online` rules.
- CSV mapping added in the existing import path through `saveProductCore`.

## Later (after the clothing section is running)
- Our Clothing Story pages: About Taylored Living and A Family Thread.
- Interior Design page (added to the top menu then).

## Optional ideas
- Size guide pop-up on product pages pulled from the style's measurements.
- Show garment style on till receipts.
