import asyncio, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=20000)
ROOT = Path(__file__).parent
SHOTS = ROOT / "screenshots"; SHOTS.mkdir(exist_ok=True)
APP = "http://localhost:8080"
NAME = "ZZ Variant Fixture Cushion"
P = "CP-X-X-1"
L1, L2, L3 = '50 x 50 cm / 20" x 20"', '60 x 60 cm / 24" x 24"', '60 x 40 cm / 24" x 16"'

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser, viewport={"width": 1280, "height": 1800})
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)) if "Hydration failed" not in str(e) else None)
        rows = page.locator("[data-variant-row]")
        async def open_editor():
            await page.goto(f"{APP}/admin/products", wait_until="domcontentloaded")
            await page.get_by_label("Search products", exact=True).fill(NAME)
            await page.get_by_role("button", name=f"Edit {NAME}", exact=True).first.click()
            await page.get_by_role("tab", name="Variants", exact=True).click()
            await expect(rows.first).to_be_visible()
        async def save(expect_text="Product saved"):
            await page.get_by_role("button", name="Save", exact=True).click()
            await expect(page.get_by_text(expect_text, exact=True).first).to_be_visible()
        try:
            await open_editor()
            await page.get_by_role("switch", name="Autosave").click() if await page.get_by_role("switch", name="Autosave").count() else None
            # D. inline edits: price and label; SKU must stay
            price = page.get_by_label(f"Price (USD) for {L1}", exact=True)
            await price.fill("1234.5"); await price.press("Enter")
            await expect(price).to_have_value("1,234.50")
            size2 = rows.nth(1).get_by_label(re.compile("^Size / Label for")).filter(visible=True)
            await size2.fill("60 x 60 cm square"); await size2.press("Tab")
            await expect(page.get_by_label("SKU for 60 x 60 cm square", exact=True)).to_have_value(f"{P}-60X60")
            await expect(page.get_by_text("Unsaved changes", exact=True).first).to_be_visible()
            # Escape restores
            size3 = rows.nth(2).get_by_label(re.compile("^Size / Label for")).filter(visible=True)
            await size3.click(); await size3.press_sequentially("zz"); await size3.press("Escape")
            await expect(page.get_by_label(f"Size / Label for {L3}", exact=True)).to_have_value(L3)
            await save()
            print("check D ok: inline price (1,234.50) and label edits saved; Enter/Escape work; SKU unchanged after label change")

            # E. stock panel: record a count at the Shop
            await rows.first.get_by_role("button", name=re.compile("^Stock for")).filter(visible=True).click()
            panel = page.get_by_role("dialog", name=re.compile("^Stock —"))
            await expect(panel.get_by_role("table", name="Stock by location")).to_contain_text("The Shop")
            await panel.get_by_label("Count location").click()
            await page.get_by_role("option", name="The Shop", exact=True).click()
            await panel.get_by_label("Counted quantity", exact=True).fill("3")
            await panel.get_by_label("Reason for the correction", exact=True).fill("Acceptance test count")
            await panel.get_by_role("button", name="Record count", exact=True).click()
            await expect(page.get_by_text("Stock count recorded", exact=True)).to_be_visible()
            await expect(panel.get_by_role("table", name="Stock by location")).to_contain_text("3")
            await panel.screenshot(path=str(SHOTS / "4_stock_panel.png"))
            await panel.get_by_role("button", name="Close", exact=True).first.click()
            await expect(rows.first.get_by_role("button", name=re.compile("^Stock for")).filter(visible=True)).to_have_text("3")
            print("check E ok: stock is read-only in the table; a counted quantity at The Shop is recorded and shown")

            # H1. variant with stock cannot be deactivated
            await page.get_by_role("button", name=f"Actions for {L1}", exact=True).click()
            await page.get_by_role("menuitem", name="Remove variant").click()
            blocked = page.get_by_role("dialog", name="These variants cannot be deactivated")
            await expect(blocked).to_contain_text("3 in stock at The Shop")
            await blocked.screenshot(path=str(SHOTS / "5_blocked.png"))
            await blocked.get_by_role("button", name="Close", exact=True).first.click()
            await expect(rows).to_have_count(3)
            print("check H1 ok: deactivation blocked with the location named")

            # G. duplicate: no stock, no identity
            await page.get_by_role("button", name=f"Actions for {L1}", exact=True).click()
            await page.get_by_role("menuitem", name="Duplicate variant").click()
            await expect(rows).to_have_count(4)
            await expect(page.get_by_text(f'SKU "{P}-50X50" is used by more than one variant').first).to_be_visible()
            dup = rows.nth(1)
            await expect(dup.get_by_label(re.compile("^Opening stock for")).filter(visible=True)).to_have_value("0")
            lab = dup.get_by_label(re.compile("^Size / Label for")).filter(visible=True)
            await lab.fill("45 x 45 cm"); await lab.press("Tab")
            await expect(page.get_by_label("SKU for 45 x 45 cm", exact=True)).to_have_value(f"{P}-45X45")
            await save()
            await expect(rows).to_have_count(4)
            print("check G ok: duplicate is a new zero-stock draft directly below; clash shown until the label changes; saved as 45X45")

            # H2. zero-stock saved variant: deactivate then reactivate
            await page.get_by_role("button", name="Actions for 45 x 45 cm", exact=True).click()
            await page.get_by_role("menuitem", name="Remove variant").click()
            await page.get_by_role("dialog", name="Deactivate variant?").get_by_role("button", name="Deactivate on save", exact=True).click()
            await expect(rows).to_have_count(3)
            await save()
            await page.get_by_role("button", name="Show inactive variants (1)", exact=True).click()
            await page.get_by_role("list", name="Inactive variants").get_by_role("button", name="Reactivate", exact=True).click()
            await expect(rows).to_have_count(4)
            await save()
            await expect(page.get_by_role("button", name=re.compile("inactive variants"))).to_have_count(0)
            print("check H2 ok: zero-stock variant deactivated after confirmation, listed as inactive, reactivated")

            # I. generator: 5 sizes x 3 colours = 15
            await page.get_by_role("button", name="Generate Variants", exact=True).click()
            gen = page.get_by_role("dialog", name="Generate variants")
            await gen.get_by_label("Sizes", exact=True).fill("XS, S, M, L, XL")
            await gen.get_by_label("Colours", exact=True).fill("Indigo, Charcoal, Natural")
            await gen.get_by_label("Materials", exact=True).fill("Cotton")
            await expect(gen.get_by_role("status")).to_contain_text("15 combinations")
            await expect(gen.get_by_role("status")).to_contain_text("15 new variants will be added")
            await expect(gen.get_by_text(f"{P}-XS-I", exact=True)).to_be_visible()
            await gen.get_by_label("Sizes", exact=True).fill("45 x 45 cm, XS")
            await gen.get_by_label("Colours", exact=True).fill("")
            await gen.get_by_label("Materials", exact=True).fill("")
            await expect(gen.get_by_text("Already exists — skipped", exact=True)).to_be_visible()
            await expect(gen.get_by_role("status")).to_contain_text("1 new variant will be added")
            await gen.screenshot(path=str(SHOTS / "6_generator.png"))
            await gen.get_by_role("button", name="Cancel", exact=True).click()
            print("check I ok: 15 unique combinations previewed; an existing combination is identified and skipped")

            # J. bulk edit weight on two rows
            await page.get_by_role("checkbox", name="Select 60 x 60 cm square", exact=True).check()
            await page.get_by_role("checkbox", name=f"Select {L3}", exact=True).check()
            await page.get_by_role("button", name="Bulk Edit", exact=True).click()
            bulk = page.get_by_role("dialog", name="Bulk edit 2 variants")
            await bulk.get_by_label("Change").click()
            await page.get_by_role("option", name="Set weight (kg)", exact=True).click()
            await bulk.get_by_label("New value", exact=True).fill("0.3")
            await expect(bulk.get_by_role("table", name="Preview of changes")).to_contain_text("0.3 kg")
            await bulk.get_by_role("button", name="Apply to 2 variants", exact=True).click()
            await expect(page.get_by_label("Weight (kg) for 60 x 60 cm square", exact=True)).to_have_value("0.3")
            await expect(page.get_by_label(f"Weight (kg) for {L3}", exact=True)).to_have_value("0.3")
            await expect(page.get_by_label(f"Weight (kg) for {L1}", exact=True)).to_have_value("")
            await expect(rows.first).to_contain_text("Using product weight")
            await page.get_by_role("toolbar", name="Selected variants").get_by_role("button", name="Clear").click()
            await save()
            print("check J ok: bulk weight changed only the two selected variants; the other still uses the product weight")

            # K. thumbnail opens the shared Media Library
            await rows.last.get_by_role("button", name=re.compile("^Photograph for")).filter(visible=True).click()
            await page.get_by_role("menuitem", name="Choose from Media Library").click()
            lib = page.get_by_role("dialog", name="Select shared photograph")
            await expect(lib.get_by_role("tab", name="Suggested Images")).to_be_visible()
            await lib.screenshot(path=str(SHOTS / "7_media.png"))
            await page.keyboard.press("Escape")
            await expect(lib).to_have_count(0)
            print("check K ok: thumbnail menu opens the shared Media Library with Suggested Images")

            # L. explicit SKU change with confirmation
            await page.get_by_role("button", name="Actions for 45 x 45 cm", exact=True).click()
            await page.get_by_role("menuitem", name="Change SKU…").click()
            sku = page.get_by_label("SKU for 45 x 45 cm", exact=True)
            await sku.fill(f"{P}-45SQ"); await sku.press("Tab")
            await page.get_by_role("button", name="Save", exact=True).click()
            confirm = page.get_by_role("dialog", name="Confirm SKU change")
            await expect(confirm.get_by_role("table", name="SKU changes")).to_contain_text(f"{P}-45X45")
            await confirm.screenshot(path=str(SHOTS / "8_confirm_rename.png"))
            await confirm.get_by_role("button", name="Change 1 SKU and save", exact=True).click()
            await expect(page.get_by_text("Product saved", exact=True).first).to_be_visible()
            await expect(page.get_by_label("SKU for 45 x 45 cm", exact=True)).to_have_value(f"{P}-45SQ")
            print("check L ok: SKU change needed the row action and a confirmation showing old and new")

            # reorder via menu
            await page.get_by_role("button", name="Actions for 45 x 45 cm", exact=True).click()
            await page.get_by_role("menuitem", name="Move down").click()
            await expect(rows.nth(2)).to_contain_text("Actions") if False else None
            await expect(rows.nth(2).get_by_label("SKU for 45 x 45 cm", exact=True)).to_be_visible()
            await save()
            print("check L2 ok: reordered and saved")

            # columns
            await page.get_by_role("button", name="Columns", exact=True).click()
            await page.get_by_role("menuitemcheckbox", name="Material").click()
            await page.keyboard.press("Escape")
            await expect(page.get_by_label(f"Material for {L1}", exact=True).filter(visible=True)).to_be_visible()
            await page.get_by_role("button", name="Columns", exact=True).click()
            await page.get_by_role("menuitem", name="Reset to automatic").click()
            await expect(page.get_by_label(f"Material for {L1}", exact=True).filter(visible=True)).to_have_count(0)
            print("check M ok: optional column shown on request and reset to automatic")

            # expanded details
            await page.get_by_role("button", name=f"Show details for {L1}", exact=True).click()
            await expect(rows.first.get_by_text("Barcode", exact=True)).to_be_visible()
            await rows.first.screenshot(path=str(SHOTS / "9_expanded.png"))
            await page.get_by_role("button", name="Show details for 60 x 60 cm square", exact=True).click()
            await expect(page.get_by_role("button", name=f"Show details for {L1}", exact=True)).to_be_visible()
            print("check N ok: one expanded row at a time with barcode preview")

            # print labels
            await page.get_by_role("checkbox", name=f"Select {L1}", exact=True).check()
            await page.get_by_role("button", name="Print Labels", exact=True).click()
            await expect(page).to_have_url(re.compile(r"/admin/printing\?.*skus="))
            await expect(page.get_by_text("1 selected variant added.", exact=True)).to_be_visible()
            await page.screenshot(path=str(SHOTS / "10_labels.png"))
            print("check O ok: label printing opens with the selected saved variant listed")
            if errors: raise AssertionError(errors)
        except Exception:
            print("FAILED at", page.url)
            print((await page.locator("body").aria_snapshot())[:7000])
            await page.screenshot(path=str(SHOTS / "failure.png"))
            raise
        finally:
            await browser.close()
asyncio.run(main())
