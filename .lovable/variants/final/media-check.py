import asyncio,json,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
from lovable_playwright_defaults import signed_in_context
ROOT=Path(__file__).parent;SHOTS=ROOT/'screenshots';FIX=json.loads((ROOT/'fixtures.json').read_text());C=FIX['cushion'];APP='http://localhost:8080'
LABELS=[v['size']+' · Cotton' for v in C['variants']];expect.set_options(timeout=15000)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True);context=await signed_in_context(browser,viewport={'width':1280,'height':1800});page=await context.new_page()
  try:
   await page.goto(f"{APP}/admin/products?edit={C['id']}&tab=images",wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Choose from Media Library',exact=True)).to_be_visible()
   await page.get_by_role('switch',name='Autosave',exact=True).uncheck()
   media=await page.evaluate('''async () => {const {adminMediaList}=await import('/src/lib/media-library.functions.ts');const {mediaUrl}=await import('/src/lib/media-library.ts');const x=await adminMediaList({data:{q:'Travel Purse',kind:'image',collection:'all',page:1,size:48}});const a=x.items.find(a=>a.kind==='image'&&a.versions?.some(v=>v.width===v.height&&v.width>=1200));if(!a)throw Error('No square reusable photograph');return {id:a.id,name:a.name,url:mediaUrl(a),original:a.versions.find(v=>v.width===v.height&&v.width>=1200)};}''')
   (ROOT/'chosen-media.json').write_text(json.dumps(media))
   page.on('dialog',lambda d:d.accept())
   await page.get_by_role('button',name='Remove image 1',exact=True).click()
   await page.get_by_role('button',name='Choose from Media Library',exact=True).click()
   dialog=page.get_by_role('dialog',name='Select shared photograph',exact=True)
   await dialog.get_by_role('tab',name='All Media',exact=True).click()
   await dialog.get_by_role('textbox',name='Search media',exact=True).fill('Travel Purse')
   asset=dialog.get_by_test_id(f"media-{media['id']}")
   await expect(asset).to_be_visible()
   await asset.get_by_role('button',name='Select image',exact=True).click()
   await expect(dialog).not_to_be_visible()
   await page.get_by_role('tab',name='Variants',exact=True).click()
   for label in LABELS[:2]:
    button=page.get_by_role('button',name=f'Photograph for {label} (using main product image)',exact=True)
    await expect(button.locator('img')).to_have_attribute('src',re.compile(re.escape(media['url']).replace('w1200','w[0-9]+')))
   rectangle=page.get_by_role('button',name=f'Photograph for {LABELS[2]}',exact=True)
   await expect(rectangle.locator('img')).to_have_attribute('src',re.compile('03ab9524-de91-4f7a-92f4-184b4dcc0df5'))
   await page.get_by_role('button',name='Save',exact=True).click()
   await expect(page.get_by_text('Product saved',exact=True)).to_be_visible()
   await page.goto(f"{APP}/admin/products?edit={C['id']}&tab=variants",wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Add Variant',exact=True)).to_be_visible()
   for label in LABELS[:2]: await expect(page.get_by_role('button',name=f'Photograph for {label} (using main product image)',exact=True).locator('img')).to_have_attribute('src',re.compile(re.escape(media['url']).replace('w1200','w[0-9]+')))
   await expect(page.get_by_role('button',name=f'Photograph for {LABELS[2]}',exact=True).locator('img')).to_have_attribute('src',re.compile('03ab9524-de91-4f7a-92f4-184b4dcc0df5'))
   await page.screenshot(path=str(SHOTS/'4_saved_image_inheritance.png'))
   print('D: changing shared main photograph updates both inherited squares immediately and after reopening; rectangle unchanged')
   await page.get_by_role('button',name='Preview',exact=True).click()
   preview=page.get_by_role('dialog',name='Product preview',exact=True)
   await expect(preview.get_by_role('button',name=re.compile('^60 x 40 cm'))).to_be_visible()
   sizes=await preview.get_by_role('button',name=re.compile('^(50|60) x (40|50|60) cm')).all_text_contents()
   assert sizes[0].startswith('60 x 40 cm'),sizes
   print('E: saved editor order reaches actual storefront Product preview:',sizes)
   await preview.screenshot(path=str(SHOTS/'5_storefront_order_preview.png'))
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(SHOTS/'media-failure.png'));raise
  finally:await browser.close()
asyncio.run(main())
