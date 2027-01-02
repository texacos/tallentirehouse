import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path('/tmp/browser/upload-step1')
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await browser.new_context(viewport={'width':1280,'height':1800});page=await context.new_page();errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  try:
   await page.goto('http://localhost:8080',wait_until='domcontentloaded');await page.evaluate("localStorage.setItem('th_cart_v2',JSON.stringify([{slug:'esme-dress-fine-check-charcoal',size:'S/M',qty:1}]))")
   await page.goto('http://localhost:8080/cart',wait_until='domcontentloaded');photo=page.get_by_role('main').get_by_role('img',name='Esme Dress, Fine Check - Charcoal',exact=True);await expect(photo).to_be_visible();await expect(photo).to_have_attribute('sizes','(min-width: 640px) 144px, 128px');await expect(page.get_by_role('main').get_by_text('Size: S/M',exact=True)).to_be_visible();await page.wait_for_function("Array.from(document.images).some(i=>i.alt==='Esme Dress, Fine Check - Charcoal'&&i.complete&&i.naturalWidth>0)")
   data=await photo.evaluate("async i=>({chosen:i.currentSrc,full:i.src,chosenBytes:(await (await fetch(i.currentSrc)).arrayBuffer()).byteLength,fullBytes:(await (await fetch(i.src)).arrayBuffer()).byteLength,sizes:i.sizes})")
   await page.screenshot(path=str(ROOT/'basket-desktop.png'));await page.set_viewport_size({'width':390,'height':844});await expect(photo).to_be_visible();await page.screenshot(path=str(ROOT/'basket-mobile.png'));print(json.dumps(data),flush=True);(ROOT/'basket.json').write_text(json.dumps({'data':data,'knownHydrationWarning':any('Clothing' in e for e in errors)},indent=2))
   if any(not ('Hydration failed' in e and 'Clothing' in e) for e in errors):raise AssertionError(errors)
  except Exception:print(await page.locator('body').aria_snapshot());raise
  finally:await browser.close()
asyncio.run(main())
