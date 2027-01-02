import asyncio,json,base64,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';FIX=json.loads((ROOT/'fixtures.json').read_text());C=FIX['cushion'];APP='http://localhost:8080';expect.set_options(timeout=15000)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  try:
   await page.goto(f"{APP}/admin/products?edit={C['id']}&tab=variants",wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible()
   await page.evaluate("""async (id) => { const {adminListProducts,adminSaveProduct}=await import('/src/lib/admin-products.functions.ts');const r=await adminListProducts({data:{search:'CP-ZA-N-1',pageSize:100}});const p=r.rows.find(x=>x.id===id);return adminSaveProduct({data:{...p,variants:p.variants.map(v=>({...v,original_sku:v.sku,image:v.sku.endsWith('50X50')?'':v.image}))}}); }""",C['id'])
   await page.goto(f"{APP}/admin/products?edit={C['id']}&tab=variants",wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible()
   await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
   v=next(v for v in C['variants'] if v['sku'].endswith('50X50'));label=v['size']+' · Cotton'
   target=page.get_by_role('button',name=f'Photograph for {label} (using main product image)',exact=True)
   data=base64.b64encode((ROOT/'step1-repeat-0.jpg').read_bytes()).decode()
   transfer=await page.evaluate_handle("""(base64) => { const b=Uint8Array.from(atob(base64),c=>c.charCodeAt(0)); const dt=new DataTransfer();dt.items.add(new File([b],'step1-repeat-0.jpg',{type:'image/jpeg'}));return dt; }""",data)
   await target.dispatch_event('drop',{'dataTransfer':transfer})
   updated=page.get_by_role('button',name=f'Photograph for {label}',exact=True)
   await expect(updated.locator('img')).to_have_attribute('src',re.compile('be392003-a859-42d4-96e3-276f5d7bdbb7'))
   await expect(page.get_by_role('status',name=f'Uploading photograph for {label}',exact=True)).not_to_be_visible()
   await updated.dispatch_event('drop',{'dataTransfer':transfer})
   await expect(updated.locator('img')).to_have_attribute('src',re.compile('be392003-a859-42d4-96e3-276f5d7bdbb7'))
   await expect(page.get_by_role('status',name=f'Uploading photograph for {label}',exact=True)).not_to_be_visible()
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(page.get_by_text('Product saved',exact=True)).to_be_visible()
   await page.screenshot(path=str(SHOTS/'8_native_photograph_drop.png'))
   print('L: browser File/DataTransfer drop onto variant thumbnail assigned the shared complete asset; repeated drop reused it')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'drop-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
