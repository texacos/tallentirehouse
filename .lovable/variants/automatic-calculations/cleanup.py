import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent
async def main():
 async with async_playwright() as p:
  b=await p.chromium.launch(headless=True);c=await signed_in_context(b,viewport={'width':1280,'height':1800});page=await c.new_page()
  try:
   await page.goto('http://localhost:8080/admin/products',wait_until='domcontentloaded');await expect(page.get_by_role('textbox',name='Search products',exact=True)).to_be_visible();r=await page.evaluate('''async()=>{const {adminListProducts}=await import('/src/lib/admin-products.functions.ts');const x=await adminListProducts({data:{search:'ZZ Automatic',pageSize:100}});return x.rows;}''');assert len(r)==0
   await page.get_by_role('textbox',name='Search products',exact=True).fill('WD-FC-C-1');await expect(page.get_by_text('1 product match',exact=True)).to_be_visible();esme=await page.evaluate('''async()=>{const {adminListProducts}=await import('/src/lib/admin-products.functions.ts');const x=await adminListProducts({data:{search:'WD-FC-C-1',pageSize:100}});return x.rows.find(p=>p.sku==='WD-FC-C-1');}''');assert esme['price']==120 and esme['weight_kg']==.5 and esme['price_mode']==esme['weight_mode']=='manual';print('Cleanup browser: no fixtures, Esme numerical/manual values unchanged')
  except Exception:print(await page.locator('body').aria_snapshot());raise
  finally:await b.close()
asyncio.run(main())
