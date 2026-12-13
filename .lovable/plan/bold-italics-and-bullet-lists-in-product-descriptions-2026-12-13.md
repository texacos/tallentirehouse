# Bold, italics and bullet lists in product descriptions

## Current situation
Product text is shown on the website exactly as typed, so `**Product details**` appears with the stars instead of in bold.

## What changes
- In any product text box (Description, Care, Size & weight, How we make it):
  - `**text**` shows as **bold**
  - `*text*` shows as *italics*
  - a line starting with `- ` becomes a bullet point; consecutive lines form one list
- Works on the website's desktop tabs and the mobile sections alike. Line breaks keep working as today.
- In Admin → Products, small **B**, *I* and bullet-list buttons above each of these boxes apply the formatting to the selected words or lines, so nobody has to type the symbols. A short hint under the box explains it.
- Existing descriptions like Esme Dress immediately show "Product details" in bold; nothing needs retyping.
- Stray single stars or other symbols that don't form a pair stay as plain text.

## Technical details
- New `src/lib/rich-text.tsx`: tiny safe renderer producing React nodes — `**…**` → `<strong>`, `*…*` → `<em>`, `- ` lines → `<ul><li>` (no HTML injection, no markdown library).
- Use it in `ProductInfoTabs` (`src/routes/product.$slug.tsx`) for all four sections.
- Add Bold, Italic and Bullet list toolbar buttons to the four textareas in `ProductEditor.tsx` using the textarea selection.
- Small unit tests for the renderer (bold pairs, italic pairs, bullet grouping, unmatched stars left as text).
- Search results / SEO meta strip the formatting markers.
