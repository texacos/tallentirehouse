import asyncio,json,re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';SHOTS.mkdir(exist_ok=True)
FIX=json.loads((ROOT/'fixtures.json').read_text()); C=FIX['cushion']; S=FIX['simple']; APP='http://localhost:8080'
LABELS=[v['size']+' · Cotton' for v in C['variants']]
expect.set_options(timeout=15000)
async def main():
 errors=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  context=await signed_in_context(browser,viewport={'width':1280,'height':1800},accept_downloads=True)
  page=await context.new_page()
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('response',lambda r:errors.append(f'HTTP {r.status} {r.url}') if r.status>=400 and urlsplit(r.url).netloc=='localhost:8080' and not(r.status==504 and '/node_modules/.vite/' in r.url) else None)
  try:
   await page.goto(f"{APP}/admin/products",wait_until='domcontentloaded')
   await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible()
   await page.evaluate("""async (fixture) => { const {adminSaveProduct}=await import('/src/lib/admin-products.functions.ts'); return adminSaveProduct({data:{...fixture,variants:fixture.variants.map(v=>({...v,original_sku:v.sku}))}}); }""",C)
   await page.goto(f"{APP}/admin/products?edit={C['id']}&tab=variants",wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible()
   await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
   await expect(page.get_by_text('Price (USD)',exact=True).filter(visible=True)).to_be_visible()
   await expect(page.get_by_text('Using product weight',exact=True)).to_have_count(0)
   await page.get_by_role('button',name=f'Inherited weight for {LABELS[1]}: 0.25 kg',exact=True).click()
   await expect(page.get_by_text('Shipping uses the product weight of 0.25 kg.',exact=False)).to_be_visible()
   await page.keyboard.press('Escape')
   await page.get_by_role('button',name=f'Show details for {LABELS[0]}',exact=True).click()
   await page.get_by_role('button',name=f'View full-size photograph for {LABELS[0]}',exact=True).click()
   await expect(page.get_by_role('dialog',name=LABELS[0],exact=True)).to_be_visible()
   await page.get_by_role('dialog',name=LABELS[0],exact=True).screenshot(path=str(SHOTS/'1_photo_preview.png'))
   await page.get_by_role('dialog',name=LABELS[0],exact=True).get_by_role('button',name='Close',exact=True).click()
   await page.get_by_role('button',name=f'Hide details for {LABELS[0]}',exact=True).click()
   print('A: compact USD heading, touch weight explanation and larger full-size photograph checked')
   # actual native row dragging, save
   await page.get_by_role('button',name=f'Drag to reorder {LABELS[2]}',exact=True).drag_to(page.get_by_role('row',name=LABELS[0],exact=True))
   order=await page.get_by_role('button',name=re.compile('^Drag to reorder ')).all_text_contents()
   rows=page.locator('[data-variant-row]')
   await expect(rows).to_have_count(3)
   await expect(rows.nth(0)).to_have_attribute('id',f"variant-{C['variants'][2]['sku']}")
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(page.get_by_text('Product saved',exact=True)).to_be_visible()
   await page.screenshot(path=str(SHOTS/'2_reordered_variants.png'))
   print('B: real drag-and-drop moved rectangular variant first and saved')
   # export filtered one product through actual export interface
   await page.goto(f'{APP}/admin/products',wait_until='domcontentloaded')
   await page.get_by_role('textbox',name='Search products',exact=True).fill(C['name'])
   await expect(page.get_by_role('button',name=f"Edit {C['name']}",exact=True)).to_be_visible()
   await expect(page.get_by_text("1 product match",exact=True)).to_be_visible()
   async with page.expect_download() as d:
    await page.get_by_role('button',name='Export current filter',exact=True).click()
   download=await d.value; await download.save_as(str(ROOT/'example.csv'))
   await expect(page.get_by_text('Exported 1 products',exact=True)).to_be_visible()
   async with page.expect_file_chooser() as fc: await page.get_by_role('button',name='Choose CSV',exact=True).click()
   await (await fc.value).set_files(str(ROOT/'example.csv'))
   await expect(page.get_by_role('button',name='Import 1 rows',exact=True)).to_be_enabled()
   await page.get_by_role('button',name='Import 1 rows',exact=True).click()
   await expect(page.get_by_text('Imported: 0 created, 1 updated',exact=True)).to_be_visible()
   await page.screenshot(path=str(SHOTS/'3_csv_roundtrip.png'))
   print('C: actual administrator CSV export/download and re-import completed')
   # change main photo via actual shared selector and verify inherited/explicit
   await page.get_by_role('button',name=f"Edit {C['name']}",exact=True).click()
   await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
   await page.get_by_role('tab',name='Images',exact=True).click()
   print('IMAGE SCREEN',await page.locator('body').aria_snapshot())
   (ROOT/'errors.json').write_text(json.dumps(errors))
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
