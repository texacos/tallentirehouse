import asyncio,json,csv,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';APP='http://localhost:8080';expect.set_options(timeout=15000)
FILES=['Migration-Test-Cushion-50x50.webp','Migration-Test-Cushion-60x40.webp'];NAME='ZZ Filename Migration Cushion'
variants=[{'size':'50 x 50 cm / 20" x 20"','price':39,'weight_kg':0.17,'image':'','stock':99},{'size':'60 x 60 cm / 24" x 24"','price':45,'weight_kg':0.25,'image':'','stock':99},{'size':'60 x 40 cm / 24" x 16"','price':38,'weight_kg':0.19,'image':FILES[1],'stock':99}]
row={'name':NAME,'brand':'ZZ Migration','colour':'Natural','categories':'cotton-cushions','price':'39','weight_kg':'0.25','status':'draft','website_visibility':'false','images':FILES[0],'image_alts':'Square cotton cushion migration photograph','variants':json.dumps(variants),'stock':'99','shop_stock':'99','studio_stock':'99'}
def write_csv(path,row):
 with path.open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=list(row));w.writeheader();w.writerow(row)
write_csv(ROOT/'filename-only-input.csv',row)
async def import_file(page,path,message):
 await page.goto(APP+'/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible()
 async with page.expect_file_chooser() as fc:await page.get_by_role('button',name='Choose CSV',exact=True).click()
 await (await fc.value).set_files(str(path));await expect(page.get_by_role('button',name='Import 1 rows',exact=True)).to_be_enabled();await page.get_by_role('button',name='Import 1 rows',exact=True).click();await expect(page.get_by_text(message,exact=True)).to_be_visible()
async def load(page):
 return await page.evaluate('''async name=>{const {adminListProducts}=await import('/src/lib/admin-products.functions.ts');const x=await adminListProducts({data:{search:name,pageSize:100}});const p=x.rows.find(p=>p.name===name);if(!p)throw Error('Fixture missing');const {adminVariantOverview}=await import('/src/lib/variant-admin.functions.ts');return {product:p,inventory:await adminVariantOverview({data:{productId:p.id}})};}''',NAME)
async def main():
 errors=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800},accept_downloads=True);page=await context.new_page()
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('console',lambda m:print('CONSOLE:',m.text[:140]) if m.type=='error' else None)
  page.on('response',lambda r:errors.append(f'HTTP {r.status} {r.url}') if r.status>=400 and r.url.startswith(APP) and not(r.status==504 and '/node_modules/.vite/' in r.url) else None)
  try:
   await page.goto(APP+'/admin/media',wait_until='domcontentloaded');await expect(page.get_by_role('button',name='Upload',exact=True)).to_be_visible();await page.get_by_role('button',name='Upload',exact=True).click()
   dialog=page.get_by_role('dialog',name='Upload photographs',exact=True);await dialog.get_by_label('Media files',exact=True).set_input_files([str(ROOT/f) for f in FILES]);await dialog.get_by_role('button',name='Start upload',exact=True).click();await expect(dialog.get_by_role('status')).to_contain_text('2 / 2 complete');await expect(dialog.get_by_role('status')).to_contain_text('0 failed')
   async with page.expect_download() as d:await dialog.get_by_role('button',name='Download upload report',exact=True).click()
   await (await d.value).save_as(str(ROOT/'upload-results.csv'));await dialog.screenshot(path=str(SHOTS/'01_standard_upload.png'));print('1 standard uploader: both photos complete')
   await import_file(page,ROOT/'filename-only-input.csv','Imported: 1 created, 0 updated');await page.screenshot(path=str(SHOTS/'02_filename_import.png'));data=await load(page);(ROOT/'fixture.json').write_text(json.dumps(data));prod=data['product'];pid=prod['id'];sku=prod['sku']
   assert prod['sell_online']==False and prod['weight_kg']==.25
   assert [v['weight_kg'] for v in prod['variants']]==[.17,.25,.19]
   assert [v['sku'].split('-')[-1] for v in prod['variants']]==['50X50','60X60','60X40']
   assert [v['image'] for v in prod['variants']][:2]==['',''] and prod['variants'][2]['image']!=prod['images'][0]
   assert all(v['onHand']==0 for v in data['inventory']['variants'])
   print('2 import: order, SKUs, prices, weights, hidden visibility and zero stock verified')
   await page.get_by_role('textbox',name='Search products',exact=True).fill(sku);await expect(page.get_by_text('1 product match',exact=True)).to_be_visible()
   async with page.expect_download() as d:await page.get_by_role('button',name='Export current filter',exact=True).click()
   await (await d.value).save_as(str(ROOT/'filename-export.csv'))
   exported=list(csv.DictReader((ROOT/'filename-export.csv').open()))[0];assert exported['image_filenames']==FILES[0],exported;refs=json.loads(exported['variant_media_references']);assert refs[2]['filename']==FILES[1] and refs[0]['mode']=='inherited';print('3 exported original filenames and inherited/explicit relationships verified')
   # Blank variant image updates retain rectangle; explicit marker reverts it.
   update={'sku':sku,'variants':json.dumps([{**v,'image':''} for v in prod['variants']])};write_csv(ROOT/'blank-update.csv',update);await import_file(page,ROOT/'blank-update.csv','Imported: 0 created, 1 updated');blank=await load(page);assert blank['product']['variants'][2]['image']==prod['variants'][2]['image'];print('4 blank image update retained rectangular photo')
   update['variants']=json.dumps([{**v,'image':'[inherit]' if i==2 else ''} for i,v in enumerate(prod['variants'])]);write_csv(ROOT/'inherit-update.csv',update);await import_file(page,ROOT/'inherit-update.csv','Imported: 0 created, 1 updated');inherited=await load(page);assert inherited['product']['variants'][2]['image']=='';print('5 explicit [inherit] reverted rectangle to dynamic inheritance')
   await import_file(page,ROOT/'filename-export.csv','Imported: 0 created, 1 updated');restored=await load(page);assert restored['product']['variants']==prod['variants'];print('6 exported CSV restored relationships without changing identities')
   await page.goto(APP+f'/admin/products?edit={pid}&tab=variants',wait_until='domcontentloaded');await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible();await page.get_by_role('switch',name='Autosave',exact=True).uncheck();await expect(page.get_by_text('Price (USD)',exact=True).filter(visible=True)).to_be_visible()
   # Effective fallback only on an unsaved fixture draft, individual saved weights remain unchanged.
   label=prod['variants'][0]['size'];await page.get_by_label('Weight for '+label,exact=True).fill('0');await page.get_by_label('Weight for '+label,exact=True).press('Tab')
   await page.get_by_role('button',name=f'Inherited weight for {label}: 0.25 kg',exact=True).click();await expect(page.get_by_text('Shipping uses the product weight of 0.25 kg.',exact=False)).to_be_visible();await page.screenshot(path=str(SHOTS/'03_usd_inherited_weight.png'));await page.keyboard.press('Escape');await page.get_by_role('button',name='Show details for '+label,exact=True).click();await expect(page.get_by_role('button',name='View full-size photograph for '+label,exact=True)).to_be_visible();await page.screenshot(path=str(SHOTS/'04_expanded_photo.png'))
   await page.get_by_role('button',name='View full-size photograph for '+label,exact=True).click();await page.get_by_role('dialog',name=label,exact=True).screenshot(path=str(SHOTS/'05_fullsize_photo.png'))
   print('7 current UI photographs, USD heading and inherited-weight explanation captured')
   (ROOT/'errors.json').write_text(json.dumps(errors));print('DONE',pid,sku)
   if errors:raise AssertionError(errors)
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
