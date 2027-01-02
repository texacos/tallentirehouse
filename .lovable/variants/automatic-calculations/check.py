import asyncio,json,csv
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';APP='http://localhost:8080';NAME='ZZ Automatic Pricing Cotton Cushion';expect.set_options(timeout=15000)
V=[{'size':'50 x 50 cm','price':39,'weight_kg':.17},{'size':'60 x 60 cm','price':45,'weight_kg':.25},{'size':'60 x 40 cm','price':38,'weight_kg':.19,'image':'Migration-Test-Cushion-60x40.webp'}]
row={'name':NAME,'brand':'ZZ Automatic Acceptance','colour':'Natural','categories':'cotton-cushions','price':'','weight_kg':'','price_mode':'automatic','weight_mode':'automatic','status':'draft','website_visibility':'false','images':'Migration-Test-Cushion-50x50.webp','variants':json.dumps(V)}
def write_csv(path,row):
 with path.open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=list(row));w.writeheader();w.writerow(row)
write_csv(ROOT/'filename-only-input.csv',row)
async def load(page):
 return await page.evaluate('''async name=>{const {adminListProducts}=await import('/src/lib/admin-products.functions.ts');const x=await adminListProducts({data:{search:name,pageSize:100}});const p=x.rows.find(p=>p.name===name);if(!p)throw Error('Fixture missing');return p;}''',NAME)
async def import_file(page,path,msg):
 await page.goto(APP+'/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible()
 async with page.expect_file_chooser() as fc:await page.get_by_role('button',name='Choose CSV',exact=True).click()
 await (await fc.value).set_files(str(path));await expect(page.get_by_role('button',name='Import 1 rows',exact=True)).to_be_enabled();await page.get_by_role('button',name='Import 1 rows',exact=True).click();await expect(page.get_by_text(msg,exact=True)).to_be_visible()
async def main():
 errors=[]
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800},accept_downloads=True);page=await context.new_page()
  def error(e):
   if 'Hydration failed' in str(e):print('KNOWN HEADER HYDRATION MISMATCH')
   else:errors.append(str(e))
  page.on('pageerror',error);page.on('response',lambda r:errors.append(f'HTTP {r.status} {r.url}') if r.status>=400 and r.url.startswith(APP) and not(r.status==504 and '/node_modules/.vite/' in r.url) else None)
  try:
   if not (ROOT/'fixture.json').exists(): await import_file(page,ROOT/'filename-only-input.csv','Imported: 1 created, 0 updated')
   else:
    await page.goto(APP+'/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible()
   prod=await load(page);(ROOT/'fixture.json').write_text(json.dumps(prod));pid=prod['id'];assert prod['price']==38 and prod['weight_kg']==.25 and prod['price_mode']==prod['weight_mode']=='automatic';assert prod['sell_online']==False and all(v['stock']==0 for v in prod['variants']);print('1 filename-only CSV blank parent values => USD38 / 0.25kg, automatic modes and zero stock')
   await page.get_by_role('textbox',name='Search products',exact=True).fill(prod['sku']);await expect(page.get_by_text('1 product match',exact=True)).to_be_visible()
   async with page.expect_download() as d:await page.get_by_role('button',name='Export current filter',exact=True).click()
   await (await d.value).save_as(str(ROOT/'result-export.csv'));out=list(csv.DictReader((ROOT/'result-export.csv').open()))[0];assert out['price_mode']==out['weight_mode']=='automatic' and float(out['price'])==38 and out['image_filenames']=='Migration-Test-Cushion-50x50.webp';await page.screenshot(path=str(SHOTS/'01_filename_csv.png'))
   # stale export must not override fresh variant calculations
   out['price']='999';out['weight_kg']='999';write_csv(ROOT/'stale.csv',out);await import_file(page,ROOT/'stale.csv','Imported: 0 created, 1 updated');again=await load(page);assert again['price']==38 and again['weight_kg']==.25 and again['variants']==prod['variants'];print('2 export roundtrip and stale parent fields ignored; photos/order/SKUs preserved')
   await page.goto(APP+f'/admin/products?edit={pid}&tab=variants',wait_until='domcontentloaded');await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible();await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
   await page.get_by_label('Price (USD) for 60 x 40 cm',exact=True).fill('42');await page.get_by_label('Price (USD) for 60 x 40 cm',exact=True).press('Tab');await page.get_by_role('tab',name='Pricing',exact=True).click();await expect(page.get_by_label('Regular price (USD)',exact=True)).to_have_value('39');assert await page.get_by_label('Regular price (USD)',exact=True).get_attribute('readonly') is not None;await page.screenshot(path=str(SHOTS/'02_auto_price.png'));print('3 unsaved 38→42 recalculates parent to39 read-only')
   await page.get_by_role('tab',name='Variants',exact=True).click();await page.get_by_label('Weight (kg) for 60 x 60 cm',exact=True).fill('0.28');await page.get_by_label('Weight (kg) for 60 x 60 cm',exact=True).press('Tab');await page.get_by_role('tab',name='Shipping',exact=True).click();await expect(page.get_by_label('Weight (kg)',exact=True)).to_have_value('0.28');await page.screenshot(path=str(SHOTS/'03_auto_weight.png'));print('4 unsaved explicit max0.28 recalculates parent')
   await page.get_by_role('tab',name='Variants',exact=True).click();await page.get_by_label('Weight (kg) for 50 x 50 cm',exact=True).fill('0');await page.get_by_label('Weight (kg) for 50 x 50 cm',exact=True).press('Tab');await expect(page.get_by_role('button',name='Inherited weight for 50 x 50 cm: 0.28 kg',exact=True)).to_be_visible();await page.get_by_label('Price (USD) for 50 x 50 cm',exact=True).fill('');await page.get_by_label('Price (USD) for 50 x 50 cm',exact=True).press('Tab');await page.get_by_role('tab',name='Pricing',exact=True).click();await expect(page.get_by_role('alert')).to_contain_text('Complete missing prices');await expect(page.get_by_label('Regular price (USD)',exact=True)).to_have_value('42');print('5 blank price excluded, never substituted; blank weight inherits')
   await page.get_by_role('combobox',name='Pricing mode',exact=True).click();await page.get_by_role('option',name='Manual — Set product price',exact=True).click();await page.get_by_label('Regular price (USD)',exact=True).fill('99');await page.get_by_role('tab',name='Variants',exact=True).click();await page.get_by_label('Price (USD) for 50 x 50 cm',exact=True).fill('39');await page.get_by_label('Price (USD) for 50 x 50 cm',exact=True).press('Tab');await page.get_by_role('tab',name='Pricing',exact=True).click();await expect(page.get_by_label('Regular price (USD)',exact=True)).to_have_value('99');await page.get_by_role('combobox',name='Pricing mode',exact=True).click();await page.get_by_role('option',name='Automatic — Lowest variant price',exact=True).click();await expect(page.get_by_role('dialog',name='Review automatic pricing',exact=True)).to_be_visible();await page.get_by_role('button',name='Confirm automatic mode',exact=True).click();await expect(page.get_by_label('Regular price (USD)',exact=True)).to_have_value('39');print('6 manual price survives variant edits; reviewed automatic return recalculates')
   await page.get_by_role('tab',name='Shipping',exact=True).click();await page.get_by_role('combobox',name='Shipping weight mode',exact=True).click();await page.get_by_role('option',name='Manual — Set product weight',exact=True).click();await page.get_by_label('Weight (kg)',exact=True).fill('0.8');await page.get_by_role('tab',name='Variants',exact=True).click();await page.get_by_label('Weight (kg) for 60 x 60 cm',exact=True).fill('0.3');await page.get_by_label('Weight (kg) for 60 x 60 cm',exact=True).press('Tab');await page.get_by_role('tab',name='Shipping',exact=True).click();await expect(page.get_by_label('Weight (kg)',exact=True)).to_have_value('0.8');await page.get_by_role('combobox',name='Shipping weight mode',exact=True).click();await page.get_by_role('option',name='Automatic — Heaviest variant weight',exact=True).click();await page.get_by_role('button',name='Confirm automatic mode',exact=True).click();await expect(page.get_by_label('Weight (kg)',exact=True)).to_have_value('0.3');print('7 independent manual weight survives; automatic return0.3')
   # no live source edits: discard only this unsaved fixture change by navigating away
   await page.goto(APP+'/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible();assert (await load(page))['price']==38
   if errors:raise AssertionError(errors)
  except Exception:
   print('FAILED',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
