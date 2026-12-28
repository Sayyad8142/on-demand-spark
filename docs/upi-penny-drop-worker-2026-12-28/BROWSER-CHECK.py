import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect
HERE=Path(__file__).parent;OUT=HERE/'screenshots';OUT.mkdir(exist_ok=True)
expect.set_options(timeout=15000)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  page=await browser.new_page(viewport={'width':1280,'height':1800});errors=[];requests=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  page.on('console',lambda m: m.type=='error' and errors.append(m.text))
  page.on('request',lambda r: not r.url.startswith('http://localhost') and ('supabase' in r.url or 'cashfree' in r.url or r.url.startswith('upi:')) and requests.append(r.url))
  async def scenario(value):
   await page.get_by_role('combobox',name='Review scenario',exact=True).click()
   await page.get_by_role('option',name=value,exact=True).click()
  async def upload(name):
   async with page.expect_file_chooser() as fc:
    await page.get_by_role('button',name='Gallery',exact=True).click()
   await (await fc.value).set_files(str(HERE/name))
  verify=lambda: page.get_by_role('button',name='Verify UPI ID',exact=True)
  try:
   await page.goto('http://localhost:8080/?bank-signup-review=1',wait_until='domcontentloaded')
   await page.get_by_text('Review controls',exact=True).click()
   await scenario('upd_ready')
   for t in ['bank-option-upi_qr','bank-option-upi_id','bank-option-manual']: await expect(page.get_by_test_id(t)).to_be_visible()
   await expect(page.get_by_text('Skip for now')).to_have_count(0)
   await page.screenshot(path=str(OUT/'01-desktop-three-options.png'))
   print('check 1 ok: three bank options, no skip')
   await page.get_by_test_id('bank-option-upi_qr').click()
   await expect(verify()).to_be_disabled()
   await upload('shop.png')
   await expect(page.get_by_text('This looks like a shop QR code. Scan your personal UPI QR code.',exact=True)).to_be_visible()
   await expect(page.get_by_label('UPI ID',exact=True)).to_have_value('')
   await upload('personal.png')
   await expect(page.get_by_text('UPI ID read from the QR code. Please check it.',exact=True)).to_be_visible()
   await expect(page.get_by_label('UPI ID',exact=True)).to_have_value('success@upi')
   await expect(verify()).to_be_disabled()
   await page.screenshot(path=str(OUT/'02-desktop-qr-read.png'))
   await page.get_by_role('checkbox').check()
   await expect(verify()).to_be_enabled()
   await verify().click()
   await expect(page.get_by_test_id('upi-penny-drop-bank')).to_contain_text('XXXX7890')
   await expect(page.get_by_text('Name matches your registration.',exact=True)).to_be_visible()
   await page.screenshot(path=str(OUT/'03-desktop-masked-bank.png'))
   await page.get_by_role('checkbox',name='I confirm this is the bank account I intend to use.',exact=True).check()
   await page.get_by_role('button',name='Confirm bank account',exact=True).click()
   await expect(page.get_by_text('Sandbox bank verified — not usable for registration or payouts',exact=True)).to_be_visible()
   await expect(page.get_by_role('button',name='Complete registration',exact=True)).to_have_count(0)
   await expect(page.get_by_text('Step 2 of 3',exact=True)).to_be_visible()
   await page.screenshot(path=str(OUT/'04-desktop-sandbox-not-registrable.png'))
   print('check 2 ok: real QR photo decoded locally, shop QR refused, consent gate, masked bank, sandbox cannot register')
   await scenario('upd_mismatch')
   await page.get_by_test_id('bank-option-upi_id').click()
   await page.get_by_label('UPI ID',exact=True).fill('worker')
   await expect(page.get_by_role('alert')).to_have_text('Please enter a valid UPI ID.')
   await page.get_by_label('UPI ID',exact=True).fill('success@upi')
   await page.get_by_role('checkbox').check();await verify().click()
   await expect(page.get_by_test_id('upi-name-mismatch')).to_be_visible()
   await expect(page.get_by_role('button',name='Confirm bank account',exact=True)).to_have_count(0)
   await page.screenshot(path=str(OUT/'05-desktop-name-mismatch.png'))
   print('check 3 ok: live UPI ID validation and immediate name mismatch flag')
   await page.set_viewport_size({'width':360,'height':800})
   for code,label,unavailable in [('hi','हिन्दी','UPI ID की जाँच अभी उपलब्ध नहीं है। कृपया अपना बैंक खाता स्वयं जोड़ें।'),('te','తెలుగు','UPI ID ధృవీకరణ ప్రస్తుతం అందుబాటులో లేదు. దయచేసి మీ బ్యాంక్ ఖాతాను మీరే జోడించండి.')]:
    await page.get_by_role('button',name='English',exact=True).click()
    await scenario('upd_ready')
    await scenario('upd_disabled')
    await page.get_by_role('button',name=label,exact=True).click()
    await expect(page.get_by_test_id('bank-option-upi_qr')).not_to_contain_text('Scan UPI QR Code')
    await page.screenshot(path=str(OUT/f'06-mobile-{code}-options.png'))
    await page.get_by_test_id('bank-option-upi_id').click()
    await expect(page.get_by_text(unavailable,exact=True)).to_be_visible()
    wide=await page.evaluate('document.documentElement.scrollWidth>document.documentElement.clientWidth')
    assert not wide, 'horizontal overflow at 360px'
    await page.screenshot(path=str(OUT/f'07-mobile-{code}-unavailable.png'))
    print(f'check 4 ok: {code} options and unavailable state at 360px without overflow')
   await page.get_by_role('button',name='English',exact=True).click()
   await expect(page.get_by_role('button',name='Verify UPI ID',exact=True)).to_be_disabled()
   await page.get_by_role('button',name='Add bank account manually',exact=True).click()
   for label,value in [('Account holder name','Synthetic Worker'),('Bank account number','001234567890'),('Confirm account number','001234567890'),('IFSC code','TEST0000001'),('Bank name','Synthetic Bank')]:
    await page.get_by_label(label,exact=True).fill(value)
   await page.get_by_role('button',name='Save & Continue',exact=True).click()
   await expect(page.get_by_text('Synthetic Worker · XXXX7890',exact=True)).to_be_visible()
   await page.get_by_role('button',name='Complete registration',exact=True).click()
   await expect(page.get_by_text('Simulated registration complete',exact=True)).to_be_visible()
   await page.screenshot(path=str(OUT/'08-mobile-manual-fallback-complete.png'))
   print('check 5 ok: UPI ID unavailable → valid manual details → simulated registration')
   bad=[e for e in errors if 'Offline bank review' not in e]
   assert not bad, bad
   assert not requests, requests
   print('check 6 ok: no runtime errors and no backend, provider or UPI link requests')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(HERE/'failure.png'));raise
  finally: await browser.close()
asyncio.run(main())
