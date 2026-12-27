import asyncio
from pathlib import Path
from playwright.async_api import async_playwright,expect
OUT=Path(__file__).parent
HTML='<html><body><div id="root"></div><script>window.$RefreshSig$=()=>()=>{};window.$RefreshReg$=()=>{};</script><script type="module">import * as React from "/@oj-deps/react__oj_named.mjs?v=67884af0";import {createRoot} from "/@oj-deps/react-dom_client__oj_named.mjs?v=67884af0";import {WorkerUpdateScreen} from \'/src/components/WorkerUpdateScreen.tsx\';import i18n from \'/src/i18n/config.ts\';import \'/src/index.css?import\';const root=createRoot(document.getElementById(\'root\'));let serial=0;window.show=async lang=>{await i18n.changeLanguage(lang);root.render(React.createElement(WorkerUpdateScreen,{mandatory:true,key:++serial,onDismiss:()=>root.render(React.createElement(\'p\',null,\'Synthetic app remains usable\'))}));};await window.show(\'en\');</script></body></html>'
async def run():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800})
  async def route(r):
   if '/__phase2_update' in r.request.url:await r.fulfill(content_type='text/html',body=HTML)
   elif 'localhost:8080' in r.request.url:await r.continue_()
   else:await r.abort('blockedbyclient')
  await page.route('**/*',route)
  try:
   await page.goto('http://localhost:8080/__phase2_update',wait_until='domcontentloaded')
   for lang in ['en','hi','te']:
    await page.evaluate('(lang)=>window.show(lang)',lang)
    close=page.get_by_role('button').filter(has=page.locator('svg.lucide-x'))
    await expect(close).to_be_disabled()
    await expect(page.get_by_role('progressbar')).to_have_attribute('aria-valuemax','3')
    await expect(close).to_be_enabled()
    await expect(page.get_by_role('progressbar')).to_have_attribute('aria-valuenow','3')
    await page.screenshot(path=str(OUT/(lang+'-ready.png')))
    await close.click()
    await expect(page.get_by_text('Synthetic app remains usable',exact=True)).to_be_visible()
    print('PASS',lang,'3-second countdown and close')
   await page.evaluate('()=>window.show("en")')
   await expect(page.get_by_role('button').filter(has=page.locator('svg.lucide-x'))).to_be_disabled()
   print('PASS reopen fresh countdown')
  except Exception:
   print(await page.locator('body').aria_snapshot());raise
  await browser.close()
asyncio.run(run())
