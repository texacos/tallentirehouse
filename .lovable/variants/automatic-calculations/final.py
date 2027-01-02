import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';APP='http://localhost:8080';F=json.loads((ROOT/'fixture.json').read_text());I=json.loads((ROOT/'identity-fixture.json').read_text());expect.set_options(timeout=15000)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800},accept_downloads=True);page=await context.new_page()
  try:
   await page.goto(APP+'/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible();await page.evaluate('''async f=>{const {adminSaveProduct}=await import('/src/lib/admin-products.functions.ts');const {adminVariantOverview,adminAdjustVariantStock}=await import('/src/lib/variant-admin.functions.ts');const o=await adminVariantOverview({data:{productId:f.id}});for(const v of o.variants)for(const l of v.levels)await adminAdjustVariantStock({data:{variantId:v.id,location:l.code,quantity:0,note:'ZZ isolated all unavailable acceptance'}});return adminSaveProduct({data:{...f,status:'published',sell_online:true,variants:f.variants.map(v=>({...v,original_sku:v.sku}))}});}''',I)
   await page.goto(APP+'/product/'+I['slug'],wait_until='domcontentloaded');await expect(page.get_by_role('heading',name=I['name'],exact=True)).to_be_visible();await expect(page.get_by_text('Out of stock',exact=True).filter(visible=True)).to_be_visible();await expect(page.get_by_text(re.compile('^fromUSD 39$')).filter(visible=True)).to_be_visible();await expect(page.get_by_role('button',name='Add to basket — USD 39',exact=True)).to_have_count(0);await page.screenshot(path=str(SHOTS/'12_all_unavailable.png'));print('19 all unavailable retains validUSD39 and out-of-stock, no Add')
   await page.goto(APP+'/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible();await page.evaluate('''async f=>{const {adminSaveProduct}=await import('/src/lib/admin-products.functions.ts');return adminSaveProduct({data:{...f,status:'draft',sell_online:false,variants:f.variants.map(v=>({...v,original_sku:v.sku}))}});}''',I)
   # actual CSV preview discrepancies
   async with page.expect_file_chooser() as fc:await page.get_by_role('button',name='Choose CSV',exact=True).click()
   await (await fc.value).set_files(str(ROOT/'stale.csv'));await expect(page.get_by_role('list',name='Automatic calculation warnings',exact=True)).to_contain_text('999');await page.get_by_role('list',name='Automatic calculation warnings',exact=True).screenshot(path=str(SHOTS/'13_csv_discrepancies.png'));print('20 stale automatic CSV values visibly flagged in preview')
   # saved mode export after all fixture changes restored
   await page.goto(APP+'/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible();await page.get_by_role('textbox',name='Search products',exact=True).fill(F['sku']);await expect(page.get_by_text('1 product match',exact=True)).to_be_visible()
   async with page.expect_download() as d:await page.get_by_role('button',name='Export current filter',exact=True).click()
   await (await d.value).save_as(str(ROOT/'result-export.csv'))
   await page.goto(APP+f"/admin/products?edit={F['id']}&tab=pricing",wait_until='domcontentloaded');await expect(page.get_by_role('combobox',name='Pricing mode',exact=True)).to_be_visible();await page.set_viewport_size({'width':390,'height':844});await expect(page.get_by_label('Regular price (USD)',exact=True)).to_have_value('38');await page.screenshot(path=str(SHOTS/'14_mobile_calculations.png'));width=await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth');assert width;print('21 mobile calculation controls fit without page overflow')
  except Exception:
   print('FAILED',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'final-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
