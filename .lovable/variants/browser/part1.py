import asyncio, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=20000)
ROOT = Path(__file__).parent
SHOTS = ROOT / "screenshots"; SHOTS.mkdir(exist_ok=True)
APP = "http://localhost:8080"
NAME = "ZZ Variant Fixture Cushion"
TPL = "ZZ Fixture Cushions"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser, viewport={"width": 1280, "height": 1800})
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)) if "Hydration failed" not in str(e) else None)
        try:
            # A. template with category
            await page.goto(f"{APP}/admin/variant-templates", wait_until="domcontentloaded")
            await page.get_by_role("button", name="Create template", exact=True).click()
            await page.get_by_role("combobox", name="Start from an example").click()
            await page.get_by_role("option", name="Cotton Cushions", exact=True).click()
            await page.get_by_label("Template name", exact=True).fill(TPL)
            await expect(page.get_by_label("SKU suffix 1", exact=True)).to_have_value("50X50")
            await page.get_by_role("group", name="Associated categories").get_by_label("Cosmetics Purses", exact=True).check()
            await page.get_by_role("button", name="Save template", exact=True).click()
            await expect(page.get_by_role("list", name="Variant templates").get_by_text(TPL, exact=True)).to_be_visible()
            await page.screenshot(path=str(SHOTS / "1_templates.png"))
            print("check A ok: template created from the Cotton Cushions starting point with a category")
            # abbreviations tab
            await page.get_by_role("tab", name="Abbreviations", exact=True).click()
            await expect(page.get_by_label("Abbreviation type")).to_be_visible()
            print("check A2 ok: abbreviations section opens")

            # B. new product gets the suggestion, nothing applied automatically
            await page.goto(f"{APP}/admin/products", wait_until="domcontentloaded")
            await page.get_by_role("button", name="New product", exact=True).first.click()
            offer = page.get_by_role("region", name="Variant template suggestion")
            await expect(offer).to_contain_text(f"Apply {TPL} template?")
            await page.get_by_role("tab", name="Variants", exact=True).click()
            await expect(page.get_by_text("This product has no variants.")).to_be_visible()
            await page.get_by_role("tab", name="Inventory", exact=True).click()
            sku = page.locator("#p-sku")
            await expect(sku).to_have_value(re.compile(r"^CP-"))
            parent = await sku.input_value()
            await page.get_by_role("tab", name="General", exact=True).click()
            await page.locator("#p-name").fill(NAME)
            await offer.get_by_role("button", name="Apply Template", exact=True).click()
            dialog = page.get_by_role("dialog", name="Apply template")
            await expect(dialog.get_by_text("3 variants will be added")).to_be_visible()
            for s in ["50X50", "60X60", "60X40"]:
                await expect(dialog.get_by_text(f"{parent}-{s}", exact=True)).to_be_visible()
            await dialog.screenshot(path=str(SHOTS / "2_apply_template.png"))
            await dialog.get_by_role("button", name="Apply template", exact=True).click()
            rows = page.locator("[data-variant-row]")
            await expect(rows).to_have_count(3)
            await expect(page.get_by_label('SKU for 50 x 50 cm / 20" x 20"', exact=True)).to_have_value(f"{parent}-50X50")
            await expect(page.get_by_label('Opening stock for 60 x 40 cm / 24" x 16"', exact=True)).to_have_value("0")
            print("check B ok: category suggestion offered, previewed, three ordered drafts with clean SKUs and zero stock:", parent)
            await page.get_by_role("button", name="Save", exact=True).click()
            await expect(page.get_by_text("Product saved", exact=True)).to_be_visible()
            print("check B2 ok: new product saved")

            # C. reopen: compact table
            await page.goto(f"{APP}/admin/products", wait_until="domcontentloaded")
            await page.get_by_label("Search products", exact=True).fill(NAME)
            await page.get_by_role("button", name=f"Edit {NAME}", exact=True).first.click()
            await page.get_by_role("tab", name="Variants", exact=True).click()
            await expect(rows).to_have_count(3)
            heights = [ (await rows.nth(i).bounding_box())["height"] for i in range(3) ]
            assert all(60 <= h <= 84 for h in heights), heights
            last = await rows.nth(2).bounding_box()
            assert last["y"] + last["height"] < 1800
            s1 = page.get_by_label('SKU for 50 x 50 cm / 20" x 20"', exact=True)
            await expect(s1).to_have_value(f"{parent}-50X50")
            assert await s1.get_attribute("readonly") is not None
            await expect(page.get_by_role("status").filter(has_text="3 variants")).to_contain_text("0 in stock")
            await page.locator("[data-variant-row]").first.locator("xpath=..").screenshot(path=str(SHOTS / "3_table.png"))
            print("check C ok: three variants in compact rows", heights, "saved SKUs read-only")
            if errors: raise AssertionError(errors)
        except Exception:
            print("FAILED at", page.url)
            print((await page.locator("body").aria_snapshot())[:6000])
            await page.screenshot(path=str(SHOTS / "failure.png"))
            raise
        finally:
            await browser.close()
asyncio.run(main())
