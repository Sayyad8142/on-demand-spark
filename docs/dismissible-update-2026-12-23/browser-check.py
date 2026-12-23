# Reproduction harness: obtain current.js from the dev server and before.js from HEAD via Bun as described in AUDIT.md. Temporary inputs/screenshots remain under /tmp/browser/update-audit.
import asyncio,re,json,urllib.request
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path('/tmp/browser/update-audit')
source=(ROOT/'current.js').read_text()
urls=re.findall(r'from "([^"]+)"',source)
old=(ROOT/'before.js').read_text()
old_specs=re.findall(r'from "([^"]+)"',old)
for a,b in zip(old_specs,urls): old=old.replace('from "'+a+'"','from "'+b+'"')
jsx=re.search(r'import \{ jsxDEV as _jsxDEV \} from "([^"]+)"',source).group(1)
old='import {jsxDEV as jsxDEV_7x81h0kn} from '+json.dumps(jsx)+';\n'+old
react=urls[0]
main=urllib.request.urlopen('http://localhost:8080/src/main.tsx').read().decode()
dom=re.search(r'from "([^"]+)"',main).group(1)
html='''<html><head><script>window.$RefreshSig$=()=>x=>x; window.$RefreshReg$=()=>{};</script></head><body><div id="root"></div><script type="module">
import * as React from REACT;
import {createRoot} from DOM;
import '/src/index.css?import';
import i18n from '/src/i18n/config.ts';
import {WorkerUpdateScreen as After} from '/src/components/WorkerUpdateScreen.tsx';
import {WorkerUpdateScreen as Before} from '/__before.js';
const root=createRoot(document.getElementById('root')); let serial=0;
window.show=async (lang,before=false)=>{await i18n.changeLanguage(lang); root.render(React.createElement(before?Before:After,{mandatory:true,key:++serial,onDismiss:()=>root.render(React.createElement('p',null,'Synthetic app remains usable'))}));};
await window.show('en',new URL(location.href).searchParams.has('before'));
</script></body></html>'''.replace('REACT',json.dumps(react)).replace('DOM',json.dumps(dom))
async def main_run():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800},reduced_motion='reduce')
  page.on('pageerror',lambda e:print('PAGEERROR',e))
  await page.route('**/__update-check*',lambda r:r.fulfill(content_type='text/html',body=html))
  await page.route('**/__before.js',lambda r:r.fulfill(content_type='text/javascript',body=old))
  await page.route('**/rest/v1/**',lambda r:r.fulfill(status=200,body='[]'))
  try:
   await page.goto('http://localhost:8080/__update-check?before',wait_until='domcontentloaded')
   await expect(page.get_by_role('button',name='Update Now',exact=True)).to_be_visible()
   await expect(page.get_by_role('button',name='Close',exact=True)).to_have_count(0)
   await page.screenshot(path=str(ROOT/'before-en.png'))
   for lang in ['en','hi','te']:
    await page.evaluate('(lang)=>window.show(lang)',lang)
    close=page.get_by_role('button').filter(has=page.locator('svg.lucide-x'))
    await expect(close).to_be_disabled()
    await expect(page.get_by_role('progressbar')).to_have_attribute('aria-valuemax','3')
    await page.screenshot(path=str(ROOT/f'after-{lang}-locked.png'))
    await expect(close).to_be_enabled()
    await expect(page.get_by_role('progressbar')).to_have_attribute('aria-valuenow','3')
    await page.screenshot(path=str(ROOT/f'after-{lang}-ready.png'))
    await close.click()
    await expect(page.get_by_text('Synthetic app remains usable',exact=True)).to_be_visible()
    await expect(page.get_by_role('dialog')).to_have_count(0)
    print('PASS',lang,'countdown and X dismissal')
   await page.goto('http://localhost:8080/__update-check',wait_until='domcontentloaded')
   await expect(page.get_by_role('button').filter(has=page.locator('svg.lucide-x'))).to_be_disabled()
   print('PASS reload resets countdown')
   await page.set_viewport_size({'width':360,'height':800})
   await page.evaluate("()=>window.show('en')")
   await expect(page.get_by_role('button',name='Close',exact=True)).to_be_disabled()
   await page.screenshot(path=str(ROOT/'after-mobile-locked.png'))
   await expect(page.get_by_role('button',name='Close',exact=True)).to_be_enabled()
   await page.screenshot(path=str(ROOT/'after-mobile-ready.png'))
   print('PASS mobile 360px')
  except Exception:
   print(await page.locator('body').aria_snapshot()); await page.screenshot(path=str(ROOT/'failure.png'));raise
  await browser.close()
asyncio.run(main_run())
