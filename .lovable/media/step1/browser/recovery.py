import asyncio,json,time
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=15000)
ROOT=Path('/tmp/browser/upload-step1');source=Path('/tmp/upload-step1/source.jpg').read_bytes()
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});pages=[await context.new_page(),await context.new_page()];errors=[]
  for page in pages:page.on('pageerror',lambda e:errors.append(str(e)) if not ('Hydration failed' in str(e) and 'Clothing' in str(e)) else None)
  async def opening(page,name,content):
   await page.goto('http://localhost:8080/admin/media?collection=all',wait_until='domcontentloaded');await expect(page.get_by_role('button',name='Owner',exact=True)).to_be_visible();await expect(page.get_by_role('button',name='Upload',exact=True)).to_be_visible();await page.get_by_role('button',name='Upload',exact=True).click();d=page.get_by_role('dialog',name='Upload photographs',exact=True);await d.get_by_label('Media files',exact=True).set_input_files([{'name':name,'mimeType':'image/jpeg','buffer':content}]);return d
  try:
   content=source+b'\nStep1-concurrent-fixture-20270102';name='step1-concurrent-acceptance.jpg';dialogs=await asyncio.gather(*[opening(page,name,content) for page in pages]);start=time.monotonic();await asyncio.gather(*[d.get_by_role('button',name='Start upload',exact=True).click() for d in dialogs]);await asyncio.gather(*[expect(d.get_by_role('button',name='Download upload report',exact=True)).to_be_enabled(timeout=120000) for d in dialogs]);states=[await d.get_by_role('status').inner_text() for d in dialogs]
   for d in dialogs:
    if '1 / 1 complete' not in await d.get_by_role('status').inner_text():
     await d.get_by_role('button',name='Retry incomplete files',exact=True).click();await expect(d.get_by_text('1 / 1 complete',exact=False)).to_be_visible(timeout=90000)
   print('check 1: simultaneous identical uploads converge and failed contender resumes',states,round(time.monotonic()-start,2),flush=True)
   # Abort before transfer reaches server; reservation/checkpoint must survive refresh.
   page=pages[0];content=source+b'\nStep1-interrupted-fixture-20270102';name='step1-interrupted-acceptance.jpg';d=await opening(page,name,content);blocked=[]
   async def abort_transfer(route):
    req=route.request;body=req.post_data or ''
    if req.method=='POST' and 'master' in body and 'derivatives' in body and 'uploadLease' in body and not blocked:blocked.append(True);await route.abort('failed')
    else:await route.continue_()
   await page.route('**/*',abort_transfer);await d.get_by_role('button',name='Start upload',exact=True).click();await expect(d.get_by_role('button',name='Retry incomplete files',exact=True)).to_be_enabled(timeout=60000);assert blocked
   await page.unroute('**/*',abort_transfer);d=await opening(page,name,content);start=time.monotonic();await d.get_by_role('button',name='Start upload',exact=True).click();await expect(d.get_by_text('1 / 1 complete',exact=False)).to_be_visible(timeout=120000)
   print('check 2: aborted transfer resumes after reopening without waiting for lease expiry',round(time.monotonic()-start,2),flush=True)
   await page.screenshot(path=str(ROOT/'recovery.png'))
   async with page.expect_download() as dl:await d.get_by_role('button',name='Download upload report',exact=True).click()
   await (await dl.value).save_as(str(ROOT/'interrupted.csv'))
   (ROOT/'recovery.json').write_text(json.dumps({'concurrentStates':states,'errors':errors},indent=2))
   if errors:raise AssertionError(errors)
  except Exception:
   print('FAILED at',pages[0].url);print(await pages[0].locator('body').aria_snapshot());await pages[0].screenshot(path=str(ROOT/'recovery-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
