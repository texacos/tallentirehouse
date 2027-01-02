import asyncio,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  try:
   await page.goto('http://localhost:8080/admin/products?edit=2f50a33f-cda1-40e1-9076-c7ceedaaed80&tab=inventory',wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Correct / transfer stock',exact=True)).to_be_visible()
   await page.get_by_role('button',name='Correct / transfer stock',exact=True).click()
   dialog=page.get_by_role('dialog',name='Stock — CP-ZA-N-2',exact=True)
   await expect(dialog.get_by_role('combobox',name='Transfer direction',exact=True)).to_contain_text('Studio → Shop')
   await dialog.get_by_role('combobox',name='Transfer direction',exact=True).click()
   await page.get_by_role('option',name='Shop → Studio',exact=True).click()
   await expect(dialog.get_by_text('Available to move: 0',exact=True)).to_be_visible()
   await dialog.get_by_label('Transfer quantity',exact=True).fill('1')
   await expect(dialog.get_by_role('button',name='Transfer',exact=True)).to_be_disabled()
   error=await page.evaluate('''async () => {const {transferProductStock}=await import('/src/lib/product-inventory.functions.ts');try{await transferProductStock({data:{variantId:'8358a21b-8b3f-4bd2-9749-47ae4febcbe8',from:'SHOP',quantity:1}});return '';}catch(e){return e.message;}}''')
   assert error=='Not enough available stock at the source location.',error
   await dialog.screenshot(path=str(ROOT/'screenshots'/'14_reserved_damage.png'))
   print('R: reservations/damage removed Shop from transferable sources; disabled button and server rejected a forged transfer')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());raise
  finally:await browser.close()
asyncio.run(main())
