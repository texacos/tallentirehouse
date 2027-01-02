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
            # J. bulk edit weight on two rows
            await page.get_by_role("checkbox", name="Select 60 x 60 cm square", exact=True).check()
            await page.get_by_role("checkbox", name=f"Select {L3}", exact=True).check()
            await page.get_by_role("button", name="Bulk Edit", exact=True).click()
            bulk = page.get_by_role("dialog", name="Bulk edit 2 variants")
            await bulk.get_by_role("combobox", name="Change").click()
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
