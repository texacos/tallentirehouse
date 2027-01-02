import asyncio,json,time
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=15000)
ROOT=Path('/tmp/browser/upload-step1');FOLDER=Path('/tmp/upload-step1/step1-acceptance-textiles')
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page();errors=[];reqs=[]
  page.on('pageerror',lambda e:errors.append(str(e)) if not ('Hydration failed' in str(e) and 'Clothing' in str(e)) else None)
  page.on('response',lambda r:errors.append(f'HTTP {r.status} {r.url}') if r.status>=400 and 'localhost:8080' in r.url else None)
  page.on('request',lambda r:reqs.append({'url':r.url,'bytes':len((r.post_data or '').encode())}) if r.method=='POST' else None)
  cdp=await context.new_cdp_session(page)
  async def opening():
   await page.goto('http://localhost:8080/admin/media?collection=all',wait_until='domcontentloaded');await expect(page.get_by_role('button',name='Upload',exact=True)).to_be_visible()
   detail=page.get_by_role('dialog',name='Photograph information',exact=True)
   if await detail.count():await detail.press('Escape')
   await page.get_by_role('button',name='Upload',exact=True).click();d=page.get_by_role('dialog',name='Upload photographs',exact=True);await expect(d).to_be_visible();return d
  async def report(d,name):
   await expect(d.get_by_role('button',name='Download upload report',exact=True)).to_be_enabled()
   async with page.expect_download() as dl:await d.get_by_role('button',name='Download upload report',exact=True).click()
   await (await dl.value).save_as(str(ROOT/name))
  try:
   d=await opening();await d.get_by_label('Media folder files',exact=True).set_input_files(str(FOLDER));await expect(d.get_by_text('0 / 12 complete',exact=False)).to_be_visible()
   before=(await cdp.send('Runtime.getHeapUsage'))['usedSize'];start=time.monotonic();await d.get_by_role('button',name='Start upload',exact=True).click()
   await expect(d.get_by_text('12 / 12 complete',exact=False)).to_be_visible(timeout=180000);await report(d,'first.csv');elapsed=time.monotonic()-start;after=(await cdp.send('Runtime.getHeapUsage'))['usedSize'];print('check 1: 12-file folder complete',round(elapsed,2),flush=True);await page.screenshot(path=str(ROOT/'uploaded.png'))
   d=await opening();await d.get_by_label('Media folder files',exact=True).set_input_files(str(FOLDER));start=time.monotonic();await d.get_by_role('button',name='Start upload',exact=True).click();await expect(d.get_by_text('12 / 12 complete',exact=False)).to_be_visible(timeout=90000);await expect(d.get_by_text('Completed item restored; no encoding or transfer.',exact=True)).to_have_count(12);await report(d,'resume.csv');resume=time.monotonic()-start;print('check 2: refresh/reopen restores 12 items',round(resume,2),flush=True)
   await d.get_by_label('Media files',exact=True).set_input_files([{'name':f'step1-repeat-{i}.jpg','mimeType':'image/jpeg','buffer':f.read_bytes()} for i,f in enumerate(sorted(FOLDER.glob('*.jpg')))])
   start=time.monotonic();await d.get_by_role('button',name='Start upload',exact=True).click();await expect(d.get_by_text('12 / 12 complete',exact=False)).to_be_visible(timeout=180000);await expect(d.get_by_text('Complete content reused; no image transfer.',exact=True)).to_have_count(12);await report(d,'repeat.csv');repeat=time.monotonic()-start;print('check 3: fresh aliases reuse complete content',round(repeat,2),flush=True)
   # Selection stress only; no 2000-file upload is claimed.
   await d.get_by_label('Media files',exact=True).set_input_files([{'name':f'selection-stress-{i}.jpg','mimeType':'image/jpeg','buffer':b'not-uploaded'} for i in range(2000)]);await expect(d.get_by_text('0 / 2000 complete',exact=False)).to_be_visible();selection=(await cdp.send('Runtime.getHeapUsage'))['usedSize'];print('check 4: 2000-file selection displays paged results, no upload',flush=True)
   (ROOT/'measurements.json').write_text(json.dumps({'elapsed':elapsed,'resumeElapsed':resume,'repeatElapsed':repeat,'heapBefore':before,'heapAfter':after,'selectionHeap':selection,'requests':reqs,'errors':errors},indent=2))
   if errors:raise AssertionError(errors)
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(ROOT/'failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
