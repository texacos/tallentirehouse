import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';FIX=json.loads((ROOT/'fixtures.json').read_text());APP='http://localhost:8080';expect.set_options(timeout=15000)
async def state(page,search=''):
 return await page.evaluate('''async (search) => {const {adminListProducts}=await import('/src/lib/admin-products.functions.ts'); return adminListProducts({data:{search,pageSize:500}});}''',search)
async def openCopy(page,f,include):
 await page.goto(f'{APP}/admin/products',wait_until='domcontentloaded')
 await page.get_by_role('textbox',name='Search products',exact=True).fill(f['name'])
 await expect(page.get_by_text('1 product match',exact=True)).to_be_visible()
 await page.get_by_role('checkbox',name=f"Select {f['name']}",exact=True).check()
 await page.get_by_role('button',name='Duplicate',exact=True).click()
 dialog=page.get_by_role('dialog',name='Prepare product copies',exact=True)
 checkbox=dialog.get_by_role('checkbox')
 await checkbox.set_checked(include)
 await dialog.get_by_role('button',name='Review duplication drafts',exact=True).click()
 await expect(page.get_by_role('heading',name='New product',exact=True)).to_be_visible()
 await expect(page.get_by_label('Name',exact=True)).to_have_value(f"{f['name']} (copy)")
 return page.get_by_role('dialog',name='New product editor',exact=True)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  page.on('dialog',lambda d:d.accept())
  copies=[]
  try:
   await page.goto(f'{APP}/admin/products',wait_until='domcontentloaded')
   await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible()
   before=(await state(page))['total']
   f=FIX['cushion']; await openCopy(page,f,False)
   await page.get_by_role('tab',name='Images',exact=True).click()
   await expect(page.get_by_text(re.compile('0/30 used'))).to_be_visible()
   await page.get_by_role('button',name='Close editor',exact=True).click()
   await expect(page.get_by_role('dialog',name='New product editor',exact=True)).not_to_be_visible()
   assert (await state(page))['total']==before
   print('H: cancelling a no-photograph duplication draft created no product')
   for kind in ['simple','cushion']:
    f=FIX[kind];source=(await state(page,f['name']))['rows'][0]
    await openCopy(page,f,True)
    await page.get_by_role('tab',name='Inventory',exact=True).click()
    await expect(page.get_by_label('SKU',exact=True)).not_to_have_value(f['sku'])
    if kind=='simple': await expect(page.get_by_label('Stock',exact=True)).to_have_value('0')
    else:
     await page.get_by_role('tab',name='Variants',exact=True).click()
     for v in source['variants']:
      label=' · '.join(x for x in [v['size'],v['colour'],v['material']] if x)
      await expect(page.get_by_label(f'Opening stock for {label}',exact=True)).to_have_value('0')
      await expect(page.get_by_label(f'SKU for {label}',exact=True)).not_to_have_value(v['sku'])
    await page.get_by_role('tab',name='General',exact=True).click()
    slug=await page.get_by_label('Slug',exact=True).input_value()
    if kind=='simple':
     await page.get_by_label('Slug',exact=True).fill(f['slug'])
     await page.get_by_role('button',name='Save',exact=True).click()
     await expect(page.get_by_text('This web address is already used by another product. Choose a new address for the copy.',exact=True)).to_be_visible()
     assert (await state(page))['total']==before
     assert next(x for x in (await state(page,f['name']))['rows'] if x['id']==f['id'])['stock']==3
     await page.get_by_label('Slug',exact=True).fill(slug)
     print('I: duplicate slug collision rejected without altering the stocked source')
    await page.get_by_role('button',name='Save',exact=True).click()
    await expect(page.get_by_text('Product saved',exact=True)).to_be_visible()
    saved=next(x for x in (await state(page,f['name']))['rows'] if x['slug']==slug)
    copies.append(saved);(ROOT/'copies.json').write_text(json.dumps(copies))
    assert saved['id']!=f['id'] and saved['sku']!=source['sku'] and saved['stock']==0
    assert saved['status']=='draft' and saved['sell_online'] is False
    assert saved['images']==source['images']
    assert [v['image'] for v in saved['variants']]==[v['image'] for v in source['variants']]
    assert [v['weight_kg'] for v in saved['variants']]==[v['weight_kg'] for v in source['variants']]
    assert all(v['stock']==0 for v in saved['variants'])
    assert not set(v['sku'] for v in saved['variants']) & set(v['sku'] for v in source['variants'])
    before+=1
    print(f'J {kind}: actual duplicate saved with new identities/SKUs, zero stock, hidden draft and reused photos:',saved['id'])
   # Publication/missing/zero and combined SKU confirmation on isolated duplicated variant product.
   copy=copies[-1];v=copy['variants'][0];label=' · '.join(x for x in [v['size'],v['colour'],v['material']] if x)
   await page.goto(f"{APP}/admin/products?edit={copy['id']}&tab=variants",wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible()
   await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
   await page.get_by_label(f'Price (USD) for {label}',exact=True).fill('')
   await page.get_by_role('tab',name='General',exact=True).click()
   await page.get_by_label('Status',exact=True).select_option('published')
   await page.get_by_role('button',name='Save',exact=True).click()
   review=page.get_by_role('dialog',name='Review variant prices before publishing',exact=True)
   await expect(review.get_by_text(f"{v['size']}: price not specified",exact=True)).to_be_visible()
   await expect(review.get_by_role('button',name='Confirm intentionally zero-priced variants',exact=True)).to_be_disabled()
   await review.get_by_role('button',name='Review prices',exact=True).click()
   await page.get_by_label(f'Price (USD) for {label}',exact=True).fill('0')
   await page.get_by_role('button',name=f'Actions for {label}',exact=True).click()
   await page.get_by_role('menuitem',name='Change SKU…',exact=True).click()
   await page.get_by_label(f'SKU for {label}',exact=True).fill(v['sku']+'-TEST')
   await page.get_by_role('button',name='Save',exact=True).click()
   await page.get_by_role('button',name='Change 1 SKU and save',exact=True).click()
   await expect(review).to_be_visible()
   await review.get_by_role('button',name='Confirm intentionally zero-priced variants',exact=True).click()
   await expect(page.get_by_text('Product saved',exact=True)).to_be_visible()
   await page.screenshot(path=str(SHOTS/'7_zero_price_confirmed.png'))
   print('K: missing price blocked publication; explicit zero plus SKU rename saved after both confirmations')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'duplicate-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
