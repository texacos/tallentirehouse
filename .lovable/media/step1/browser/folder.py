import asyncio
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True);c=await signed_in_context(b,viewport={'width':1280,'height':1800});page=await c.new_page()
  try:
   await page.goto('http://localhost:8080/admin/media?collection=all',wait_until='domcontentloaded');await expect(page.get_by_role('button',name='Upload',exact=True)).to_be_visible();await page.get_by_role('button',name='Upload',exact=True).click();d=page.get_by_role('dialog',name='Upload photographs',exact=True)
   await d.get_by_label('Media folder files',exact=True).set_input_files('/tmp/upload-step1/step1-folder-identity-check');await d.get_by_role('button',name='Start upload',exact=True).click();await expect(d.get_by_text('1 / 1 complete',exact=False)).to_be_visible(timeout=90000);await expect(d.get_by_text('Complete content reused; no image transfer.',exact=True)).to_be_visible();print('Existing textile reused into an idempotent virtual folder; no new image family',flush=True)
   async with page.expect_download() as dl:await d.get_by_role('button',name='Download upload report',exact=True).click()
   await (await dl.value).save_as('/tmp/browser/upload-step1/folder-identity.csv')
  except Exception:print(await page.locator('body').aria_snapshot());raise
  finally:await b.close()
asyncio.run(main())
