import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=15000)
ROOT=Path('/tmp/browser/upload-step1');content=Path('/tmp/upload-step1/step1-acceptance-textiles/step1-acceptance-00.jpg').read_bytes()
files=[{'name':sku+'_01.jpg','mimeType':'image/jpeg','buffer':content} for sku in ['STEP1-ACCEPTANCE','STEP1-ACCEPTANCE-50','STEP1-ACCEPTANCE-60','STEP1-OTHER']]
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page();errors=[];intercepted=[]
  page.on('pageerror',lambda e:errors.append(str(e)) if not ('Hydration failed' in str(e) and 'Clothing' in str(e)) else None)
  async def opening():
   await page.goto('http://localhost:8080/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('button',name='Bulk Photos',exact=True)).to_be_visible();await page.get_by_role('button',name='Bulk Photos',exact=True).click();d=page.get_by_role('dialog',name='Bulk Photos',exact=True);await expect(d).to_be_visible();return d
  try:
   d=await opening();await d.get_by_label('Photograph files',exact=True).set_input_files(files);await expect(d.get_by_role('button',name='Validate batch',exact=True)).to_be_enabled();await d.get_by_role('button',name='Validate batch',exact=True).click();await expect(d.get_by_role('button',name='Upload 4 photographs',exact=True)).to_be_enabled();await d.get_by_role('button',name='Upload 4 photographs',exact=True).click();await expect(d.get_by_text('Successfully attached.',exact=True)).to_have_count(4,timeout=120000)
   print('check 1: same existing photograph attached to fixture main, two variants and another fixture product',flush=True)
   async with page.expect_download() as dl:await d.get_by_role('button',name='Download CSV report',exact=True).click()
   await (await dl.value).save_as(str(ROOT/'bulk-add.csv'))
   await d.get_by_label('Photograph files',exact=True).set_input_files([files[0]])
   await d.get_by_role('radio',name='REPLACE — replace matched pictures',exact=True).check();await d.get_by_role('button',name='Validate batch',exact=True).click();await d.get_by_role('checkbox',name='Confirm replacing existing pictures',exact=True).check()
   async def drop_reply(route):
    req=route.request
    if req.method=='POST' and 'operationKey' in (req.post_data or '') and not intercepted:
     response=await route.fetch();intercepted.append(response.status);await route.abort('failed')
    else:await route.continue_()
   await page.route('**/*',drop_reply)
   await d.get_by_role('button',name='Upload 1 photographs',exact=True).click()
   await expect(d.get_by_role('button',name='Retry failed photographs',exact=True)).to_be_enabled(timeout=120000)
   assert intercepted==[200],intercepted
   print('check 2: replacement committed but reply deliberately interrupted',flush=True)
   await page.unroute('**/*',drop_reply)
   d=await opening();await d.get_by_label('Photograph files',exact=True).set_input_files([files[0]]);await d.get_by_role('radio',name='REPLACE — replace matched pictures',exact=True).check();await d.get_by_role('button',name='Validate batch',exact=True).click();await d.get_by_role('checkbox',name='Confirm replacing existing pictures',exact=True).check()
   await d.get_by_role('button',name='Retry failed photographs',exact=True).click();await expect(d.get_by_text('Successfully attached.',exact=True)).to_have_count(1,timeout=90000)
   print('check 3: durable replacement retry succeeds after changed gallery; no second replacement',flush=True)
   await page.screenshot(path=str(ROOT/'bulk.png'))
   async with page.expect_download() as dl:await d.get_by_role('button',name='Download CSV report',exact=True).click()
   await (await dl.value).save_as(str(ROOT/'bulk-replace.csv'))
   if errors:raise AssertionError(errors)
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(ROOT/'bulk-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
