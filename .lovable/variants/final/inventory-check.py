import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';FIX=json.loads((ROOT/'fixtures.json').read_text());APP='http://localhost:8080';expect.set_options(timeout=15000)
async def overview(page,pid):
 return await page.evaluate('''async (productId) => {const {adminVariantOverview}=await import('/src/lib/variant-admin.functions.ts'); return adminVariantOverview({data:{productId}});}''',pid)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page();other=await context.new_page()
  try:
   for kind in ['simple','cushion']:
    f=FIX[kind]
    await page.goto(f"{APP}/admin/products?edit={f['id']}&tab=inventory",wait_until='domcontentloaded')
    await expect(page.get_by_role('heading',name='Stock by location',exact=True)).to_be_visible()
    await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
    if kind=='simple':
     await expect(page.get_by_label('Stock',exact=True)).to_have_attribute('readonly','')
    stale=await page.evaluate('''async (id) => {const {adminListProducts}=await import('/src/lib/admin-products.functions.ts'); const r=await adminListProducts({data:{}});return r.rows.find(p=>p.id===id);}''',f['id'])
    ov=await overview(page,f['id']);v=ov['variants'][0]
    await other.goto(f'{APP}/admin/products',wait_until='domcontentloaded')
    await expect(other.get_by_role('textbox',name='Search products',exact=True)).to_be_visible()
    await other.evaluate('''async (variantId) => {const {adminAdjustVariantStock}=await import('/src/lib/variant-admin.functions.ts');await adminAdjustVariantStock({data:{variantId,location:'STUDIO',quantity:0,note:'ZZ final isolated acceptance reset'}});await adminAdjustVariantStock({data:{variantId,location:'SHOP',quantity:3,note:'ZZ final isolated acceptance count'}});}''',v['id'])
    await page.get_by_role('button',name='Save',exact=True).click()
    await expect(page.get_by_text('Product saved',exact=True)).to_be_visible()
    # Save an old snapshot with a stale stock value. Database protection must ignore it.
    stale['stock']=9
    for row in stale['variants']: row.update({'stock':9,'original_sku':row['sku']})
    await page.evaluate('''async (data) => {const {adminSaveProduct}=await import('/src/lib/admin-products.functions.ts');return adminSaveProduct({data});}''',stale)
    current=await overview(other,f['id']);live=next(x for x in current['variants'] if x['id']==v['id'])
    assert live['onHand']==3,live
    assert live['sku']==v['sku']
    print(f'F {kind}: stale save proposing 9 ignored; authoritative stock stayed 3 with unchanged identity')
    await page.goto(f"{APP}/admin/products?edit={f['id']}&tab=inventory",wait_until='domcontentloaded')
    await expect(page.get_by_role('heading',name='Stock by location',exact=True)).to_be_visible()
    row=page.get_by_role('table',name='Product stock by location',exact=True).get_by_role('row').filter(has_text=' · '.join(x for x in [v['size'],v['colour']] if x) or v['sku'])
    await row.get_by_role('button',name='Correct / transfer stock',exact=True).click()
    dialog=page.get_by_role('dialog',name=re.compile('^Stock —'))
    await expect(dialog.get_by_role('combobox',name='Transfer direction',exact=True)).to_contain_text('Shop → Studio')
    await expect(dialog.get_by_text('Available to move: 3',exact=True)).to_be_visible()
    await dialog.get_by_label('Transfer quantity',exact=True).fill('1')
    await dialog.get_by_role('button',name='Transfer',exact=True).click()
    await expect(page.get_by_text('Stock transferred',exact=True)).to_be_visible()
    await expect(dialog.get_by_text('Available to move: 2',exact=True)).to_be_visible()
    await dialog.screenshot(path=str(SHOTS/f'6_{kind}_stock_direction.png'))
    moved=await overview(other,f['id']);live=next(x for x in moved['variants'] if x['id']==v['id'])
    assert live['onHand']==3
    assert next(l for l in live['levels'] if l['code']=='SHOP')['onHand']==2
    assert next(l for l in live['levels'] if l['code']=='STUDIO')['onHand']==1
    await page.evaluate('''async (data) => {const {adminSaveProduct}=await import('/src/lib/admin-products.functions.ts');return adminSaveProduct({data});}''',stale)
    final=await overview(other,f['id']);live2=next(x for x in final['variants'] if x['id']==v['id'])
    assert live2['levels']==live['levels'],(live2,live)
    print(f'G {kind}: suggested Shop source, actual transfer, total retained, stale save preserved split balances')
   (ROOT/'inventory-evidence.json').write_text(json.dumps({'simple':await overview(other,FIX['simple']['id']),'cushion':await overview(other,FIX['cushion']['id'])}))
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'inventory-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
