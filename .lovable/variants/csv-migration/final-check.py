import asyncio,json,csv,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';APP='http://localhost:8080';P=json.loads((ROOT/'fixture.json').read_text())['product'];expect.set_options(timeout=15000)
def write(name,row):
 path=ROOT/name
 with path.open('w',newline='') as f:w=csv.DictWriter(f,fieldnames=list(row));w.writeheader();w.writerow(row)
 return path
async def uploadcsv(page,path,msg):
 await page.goto(APP+'/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible()
 async with page.expect_file_chooser() as fc:await page.get_by_role('button',name='Choose CSV',exact=True).click()
 await (await fc.value).set_files(str(path));await page.get_by_role('button',name='Import 1 rows',exact=True).click();await expect(page.get_by_text(msg,exact=True)).to_be_visible()
async def load(page):
 return await page.evaluate('''async id=>{const {adminListProducts}=await import('/src/lib/admin-products.functions.ts');const x=await adminListProducts({data:{search:'ZZ Filename Migration Cushion',pageSize:100}});return x.rows.find(p=>p.id===id);}''',P['id'])
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page();errors=[]
  page.on('pageerror',lambda e: print('KNOWN HEADER MISMATCH') if '/src/components/site/Header.tsx:119:15' in str(e) and 'Taylored Living Clothing' in str(e) else errors.append(str(e)))
  try:
   for ref in ['Missing-Migration-Photo.webp','Ambiguous-Migration-Alias.webp']:
    path=write('reject.csv',{'sku':P['sku'],'images':ref});await uploadcsv(page,path,'Imported: 0 created, 0 updated, 1 rejected');assert (await load(page))['images']==P['images']
   print('13 actual missing and ambiguous filename imports rejected row; assignments unchanged')
   await uploadcsv(page,write('explicit-alt.csv',{'sku':P['sku'],'images':'Migration-Test-Cushion-60x40.webp','image_alts':P['image_alts'][0]}),'Imported: 0 created, 1 updated');assert (await load(page))['image_alts']==P['image_alts'];print('14 explicitly supplied contextual CSV text retained even when unchanged text accompanies new photo')
   await uploadcsv(page,ROOT/'filename-export.csv','Imported: 0 created, 1 updated');restored=await load(page);assert restored['images']==P['images'] and restored['variants']==P['variants'] and restored['image_alts']==P['image_alts']
   await page.goto(APP+f"/admin/products?edit={P['id']}&tab=variants",wait_until='domcontentloaded');await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible();await page.get_by_role('switch',name='Autosave',exact=True).uncheck();label=P['variants'][0]['size'];await page.get_by_label('Weight (kg) for '+label,exact=True).fill('0');await page.get_by_label('Weight (kg) for '+label,exact=True).press('Tab');await page.get_by_role('button',name=f'Inherited weight for {label}: 0.25 kg',exact=True).click();text=page.get_by_text('Shipping uses the product weight of 0.25 kg.',exact=False);await expect(text).to_be_visible();popover=page.get_by_role('dialog').filter(has=text);await expect(popover).to_have_css('opacity','1');await popover.screenshot(path=str(SHOTS/'03b_weight_explanation.png'),animations='disabled');editor=page.get_by_role('dialog',name=P['name']+' editor',exact=True);await editor.screenshot(path=str(SHOTS/'03_usd_inherited_weight.png'),animations='disabled');await page.keyboard.press('Escape');await page.get_by_role('button',name='Show details for '+label,exact=True).click();await expect(page.get_by_role('button',name='View full-size photograph for '+label,exact=True)).to_be_visible();await editor.screenshot(path=str(SHOTS/'04_expanded_photo.png'),animations='disabled');print('15 fresh sharp editor and weight detail captures complete')
   assert not errors,errors
  except Exception:print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());raise
  finally:await browser.close()
asyncio.run(main())
