import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';FIX=json.loads((ROOT/'fixtures.json').read_text());C=FIX['cushion'];APP='http://localhost:8080';expect.set_options(timeout=15000)
async def snapshot(page):
 return await page.evaluate('''async (id) => {const {adminListProducts}=await import('/src/lib/admin-products.functions.ts');const {adminVariantOverview}=await import('/src/lib/variant-admin.functions.ts');const r=await adminListProducts({data:{search:'ZZ Final Cotton Cushion',pageSize:100}});const p=r.rows.find(p=>p.id===id);const o=await adminVariantOverview({data:{productId:id}});return {id:p.id,sku:p.sku,price:p.price,weight_kg:p.weight_kg,categories:p.categories,images:p.images,variants:p.variants,sell_online:p.sell_online,status:p.status,inventory:o.variants.map(v=>({id:v.id,sku:v.sku,levels:v.levels,onHand:v.onHand}))};}''',C['id'])
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800},accept_downloads=True);page=await context.new_page()
  try:
   await page.goto(f'{APP}/admin/products',wait_until='domcontentloaded')
   await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible()
   await page.evaluate('''async (f) => {const {adminListProducts,adminSaveProduct}=await import('/src/lib/admin-products.functions.ts');const x=await adminListProducts({data:{search:f.name,pageSize:100}});const saved=x.rows.find(p=>p.id===f.id);return adminSaveProduct({data:{...saved,categories:['cotton-cushions'],images:f.images,variants:saved.variants.map(v=>({...v,original_sku:v.sku,image:v.sku.endsWith('50X50')?'':v.image}))}});}''',C)
   before=await snapshot(page)
   assert len(before['inventory'])==3 and sum(v['onHand'] for v in before['inventory'])==3
   await page.get_by_role('textbox',name='Search products',exact=True).fill(C['sku'])
   await expect(page.get_by_text('1 product match',exact=True)).to_be_visible()
   async with page.expect_download() as d: await page.get_by_role('button',name='Export current filter',exact=True).click()
   await (await d.value).save_as(str(ROOT/'example-final.csv'))
   async with page.expect_file_chooser() as fc: await page.get_by_role('button',name='Choose CSV',exact=True).click()
   await (await fc.value).set_files(str(ROOT/'example-final.csv'))
   await expect(page.get_by_role('button',name='Import 1 rows',exact=True)).to_be_enabled()
   await page.get_by_role('button',name='Import 1 rows',exact=True).click()
   await expect(page.get_by_text('Imported: 0 created, 1 updated',exact=True)).to_be_visible()
   after=await snapshot(page)
   assert after==before,(before,after)
   (ROOT/'csv-evidence.json').write_text(json.dumps({'before':before,'after':after}))
   await page.screenshot(path=str(SHOTS/'9_final_csv_roundtrip.png'))
   print('M: full CSV round trip preserved product/variant IDs, SKUs, prices, ordered labels, explicit/inherited weights and photos, split stock and hidden publication')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'csv-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
