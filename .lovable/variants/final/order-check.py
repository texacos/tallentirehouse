import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';FIX=json.loads((ROOT/'fixtures.json').read_text());C=FIX['cushion'];APP='http://localhost:8080';expect.set_options(timeout=15000)
async def snap(page):
 return await page.evaluate('''async (id) => {const {adminListProducts}=await import('/src/lib/admin-products.functions.ts');const {adminVariantOverview}=await import('/src/lib/variant-admin.functions.ts');const x=await adminListProducts({data:{search:'CP-ZA-N-1',pageSize:100}});const p=x.rows.find(p=>p.id===id);const o=await adminVariantOverview({data:{productId:id}});return {variants:p.variants,stock:o.variants.map(v=>({id:v.id,sku:v.sku,levels:v.levels,onHand:v.onHand}))};}''',C['id'])
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  try:
   await page.goto(f"{APP}/admin/products?edit={C['id']}&tab=variants",wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible()
   await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
   before=await snap(page)
   label=lambda v:' · '.join(x for x in [v['size'],v['colour'],v['material']] if x)
   rect=next(v for v in before['variants'] if v['sku'].endswith('60X40'));large=next(v for v in before['variants'] if v['sku'].endswith('60X60'))
   await page.get_by_role('button',name=f'Drag to reorder {label(rect)}',exact=True).drag_to(page.get_by_role('row',name=label(large),exact=True))
   await expect(page.locator('[data-variant-row]').nth(2)).to_have_attribute('id','variant-'+rect['sku'])
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(page.get_by_text('Product saved',exact=True)).to_be_visible()
   after=await snap(page)
   assert sorted(before['variants'],key=lambda v:v['sku'])==sorted(after['variants'],key=lambda v:v['sku'])
   assert sorted(before['stock'],key=lambda v:v['sku'])==sorted(after['stock'],key=lambda v:v['sku'])
   assert sum(v['onHand'] for v in after['stock'])==3
   await page.get_by_role('button',name='Preview',exact=True).click()
   preview=page.get_by_role('dialog',name='Product preview',exact=True)
   await expect(preview.get_by_role('button',name=re.compile('^50 x 50 cm'))).to_be_visible()
   sizes=await preview.get_by_role('button',name=re.compile('^(50|60) x (40|50|60) cm')).all_text_contents()
   assert sizes[0].startswith('50 x 50 cm') and sizes[2].startswith('60 x 40 cm'),sizes
   await preview.screenshot(path=str(SHOTS/'10_stocked_storefront_order.png'))
   await preview.get_by_role('button',name='Close',exact=True).click()
   # touch explanation and compact layout
   await page.set_viewport_size({'width':390,'height':844})
   await page.get_by_role('button',name=f"Show details for {label(large)}",exact=True).click()
   inherited=page.get_by_role('button',name=f"Inherited weight for {label(large)}: 0.25 kg",exact=True).filter(visible=True)
   await inherited.click()
   await expect(page.get_by_text('Shipping uses the product weight of 0.25 kg.',exact=False)).to_be_visible()
   await page.screenshot(path=str(SHOTS/'11_touch_weight.png'))
   (ROOT/'ordering-evidence.json').write_text(json.dumps({'before':before,'after':after,'storefront_sizes':sizes}))
   print('N: native reorder with split stock preserved all identities/barcodes, prices, weights, photos and balances; storefront preview matched')
   print('O: inherited weight explanation opens at phone width')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'order-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
