import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';M=json.loads((ROOT/'chosen-media.json').read_text());expect.set_options(timeout=15000)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  try:
   await page.goto('http://localhost:8080/admin/media',wait_until='domcontentloaded')
   await page.get_by_role('textbox',name='Search media',exact=True).fill('Travel Purse')
   asset=page.get_by_test_id('media-'+M['id'])
   await expect(asset).to_be_visible()
   await asset.get_by_role('button',name='View ZZ Final Cotton Cushion (copy) – 01',exact=True).click()
   info=page.get_by_role('dialog',name='Photograph information',exact=True)
   await expect(info.get_by_role('button',name='Save Changes',exact=True)).to_be_visible()
   await expect(info.get_by_role('img')).to_have_attribute('src',M['url'])
   await info.screenshot(path=str(SHOTS/'12_shared_media_preview.png'))
   print('P: existing Media Library photograph preview uses the shared display without changing metadata')
   await page.goto('http://localhost:8080/till',wait_until='domcontentloaded')
   await expect(page.get_by_label('Till PIN',exact=True)).to_be_visible()
   await page.screenshot(path=str(SHOTS/'13_till_locked.png'))
   print('Q limitation: authorised till page opens, but a staff PIN is required; no staff account or financial transaction changed')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'final-ui-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
