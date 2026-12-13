# Bold text in product descriptions

## Current situation
Product text is shown on the website exactly as typed, so `**Product details**` appears with the stars instead of in bold.

## What changes
- Typing `**text**` in any product text box (Description, Care, Size & weight, How we make it) shows that text in **bold** on the website, on desktop tabs and the mobile sections alike.
- Line breaks keep working as today.
- In Admin → Products, a small **B** button above each of these boxes wraps the selected words in `**…**`, so nobody has to type the stars. A short hint under the box explains it.
- Existing descriptions like Esme Dress immediately show "Product details" in bold; nothing needs retyping.
- Only bold is supported, keeping it simple. Stray single stars or other symbols stay as plain text.

## Technical details
- New `src/lib/rich-text.tsx`: tiny safe renderer splitting on `**…**` into `<strong>` React nodes (no HTML injection, no markdown library).
- Use it in `ProductInfoTabs` (`src/routes/product.$slug.tsx`) for all four sections.
- Add a Bold toolbar button to the four textareas in `ProductEditor.tsx` using the textarea selection.
- Small unit test for the renderer (bold pairs, unmatched stars left as text).
- Search results / SEO meta strip the `**` markers.

## Optional ideas
- Italics or bullet lists later if wanted.
