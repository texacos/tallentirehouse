import asyncio,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  try:
   await page.goto('http://localhost:8080/admin/products?edit=2f50a33f-cda1-40e1-9076-c7ceedaaed80&tab=inventory',wait_until='domcontentloaded')
   await expect(page.get_by_label('Stock',exact=True)).to_have_value('3')
   await expect(page.get_by_label('Stock',exact=True)).to_have_attribute('readonly','')
   await page.goto('http://localhost:8080/admin/products?edit=c5addd69-d2ea-4d7b-985f-2a99fb1226c9&tab=variants',wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible()
   await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
   label='60 x 40 cm / 24" x 16" · Cotton'
   price=page.get_by_label('Price (USD) for '+label,exact=True)
   await expect(price).to_have_value('0.00')
   await price.fill('');await price.press('Tab')
   await expect(price).to_have_value('')
   await expect(price).to_have_attribute('placeholder','Not specified')
   await page.get_by_role('button',name='Save',exact=True).click()
   review=page.get_by_role('dialog',name='Review variant prices before publishing',exact=True)
   await expect(review.get_by_role('button',name='Confirm intentionally zero-priced variants',exact=True)).to_be_disabled()
   await review.get_by_role('button',name='Review prices',exact=True).click()
   await price.fill('0');await price.press('Tab');await expect(price).to_have_value('0.00')
   await page.get_by_role('button',name='Show details for '+label,exact=True).click()
   await page.get_by_role('button',name='View full-size photograph for '+label,exact=True).click()
   await expect(page.get_by_role('dialog',name=label,exact=True).get_by_role('img',name=label,exact=True)).to_have_attribute('src',re.compile('03ab9524-de91-4f7a-92f4-184b4dcc0df5'))
   print('S: simple read-only total is authoritative; blank and explicit zero stay visibly distinct; shared full-size variant preview opens')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());raise
  finally:await browser.close()
asyncio.run(main())
