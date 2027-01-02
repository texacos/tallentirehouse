import asyncio, re
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=20000)
ROOT = Path(__file__).parent
SHOTS = ROOT / "screenshots"
APP = "http://localhost:8080"
NAME = "ZZ Variant Fixture Cushion"
PID = "9a9caa05-5f42-4be0-bff3-95316a3f229f"

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser, viewport={"width": 1280, "height": 1800})
        page = await context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)) if "Hydration failed" not in str(e) else None)
        rows = page.locator("[data-variant-row]")
        try:
            # deep link opens the product, the Variants tab and the variant
            await page.goto(f"{APP}/admin/products?edit={PID}&tab=variants&variant=CP-X-X-1-60X40", wait_until="domcontentloaded")
            await expect(rows).to_have_count(4)
            await expect(page.get_by_role("button", name=re.compile("^Hide details for 60 x 40 cm"))).to_be_visible()
            print("check P ok: direct link opens the product and expands the linked variant")

            # category/design change must not change the SKU
            await page.get_by_role("switch", name="Autosave").click()
            await page.get_by_role("tab", name="General", exact=True).click()
            await page.locator("#p-brand").fill("Zed Fixture")
            await page.get_by_role("button", name="Save", exact=True).click()
            await expect(page.get_by_text("Product saved", exact=True).first).to_be_visible()
            await page.get_by_role("tab", name="Inventory", exact=True).click()
            await expect(page.locator("#p-sku")).to_have_value("CP-X-X-1")
            print("check Q ok: changing the design left the saved product SKU unchanged")

            await page.get_by_role("button", name="Regenerate SKU", exact=True).click()
            dlg = page.get_by_role("dialog", name="Regenerate SKU")
            await expect(dlg).to_contain_text("CP-ZF-X-1")
            table = dlg.get_by_role("table", name="Affected variant SKUs")
            await expect(table).to_contain_text("Kept")
            await dlg.get_by_role("switch").click()
            await expect(table).to_contain_text("CP-ZF-X-1-50X50")
            await dlg.screenshot(path=str(SHOTS / "11_regenerate.png"))
            await dlg.get_by_role("button", name="Change SKU to CP-ZF-X-1", exact=True).click()
            await expect(page.locator("#p-sku")).to_have_value("CP-ZF-X-1")
            await page.get_by_role("tab", name="Variants", exact=True).click()
            await expect(rows.first.get_by_label(re.compile("^SKU for")).filter(visible=True)).to_have_value("CP-ZF-X-1-50X50")
            await expect(rows.first.get_by_role("button", name=re.compile("^Stock for")).filter(visible=True)).to_have_text("3")
            print("check R ok: Regenerate SKU previewed existing, proposed and affected variant SKUs, and applied after confirmation; stock still 3")

            # narrow screen
            await page.set_viewport_size({"width": 390, "height": 844})
            await expect(rows.first.get_by_text("in stock", exact=False).filter(visible=True)).to_be_visible()
            await expect(rows.first.get_by_label(re.compile("^Size / Label for")).filter(visible=True)).to_have_count(0)
            await rows.first.get_by_role("button", name=re.compile("^Show details for")).click()
            await expect(rows.first.get_by_label(re.compile("^Size / Label for")).filter(visible=True)).to_have_count(1)
            await expect(rows.first.get_by_label(re.compile("^Price")).filter(visible=True)).to_have_count(1)
            overflow = await page.evaluate("() => { const r = document.querySelector('[data-variant-row]'); return r.scrollWidth - r.clientWidth; }")
            assert overflow <= 1, overflow
            await page.screenshot(path=str(SHOTS / "12_mobile.png"))
            print("check S ok: narrow screen shows compact rows (photo, name, price, stock, actions) that expand to all fields without sideways scrolling")
            if errors: raise AssertionError(errors)
        except Exception:
            print("FAILED at", page.url)
            print((await page.locator("body").aria_snapshot())[:6000])
            await page.screenshot(path=str(SHOTS / "failure.png"))
            raise
        finally:
            await browser.close()
asyncio.run(main())
