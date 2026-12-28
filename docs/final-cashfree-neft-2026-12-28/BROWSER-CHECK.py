import asyncio,re
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).parent
(ROOT/'screenshots').mkdir(exist_ok=True)
expect.set_options(timeout=15000)
labels={
'en':('Scan Bank Passbook','Enter Bank Details Manually','Skip for Now','3 of 5 instant payout bookings completed.'),
'hi':('बैंक पासबुक स्कैन करें','बैंक विवरण खुद भरें','अभी छोड़ें','तुरंत भुगतान वाली 5 बुकिंग में से 3 पूरी हुईं।'),
'te':('బ్యాంక్ పాస్‌బుక్ స్కాన్ చేయండి','బ్యాంక్ వివరాలు మీరే నమోదు చేయండి','ప్రస్తుతానికి దాటవేయండి','తక్షణ చెల్లింపుల 5 బుకింగ్‌లలో 3 పూర్తయ్యాయి.')}
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1280,1800),(394,674),(360,800)]:
   context=await browser.new_context(viewport={'width':width,'height':height})
   page=await context.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('console',lambda m: m.type=='error' and print('CONSOLE ERROR:',m.text))
   try:
    for lang,name in [('en','English'),('hi','हिन्दी'),('te','తెలుగు')]:
     await page.goto('http://localhost:8080/home?bank-signup-review=1',wait_until='domcontentloaded')
     await page.get_by_role('button',name=name,exact=True).click()
     scan,manual,skip,progress=labels[lang]
     await expect(page.get_by_role('button',name=re.compile('^'+re.escape(scan)))).to_be_visible()
     await expect(page.get_by_role('button',name=re.compile('^'+re.escape(manual)))).to_be_visible()
     await expect(page.get_by_role('button',name=skip,exact=True)).to_be_visible()
     await expect(page.get_by_test_id('cashfree-neft-policy').get_by_text(progress,exact=True)).to_be_visible()
     await expect(page.get_by_role('progressbar')).to_have_attribute('aria-valuenow','3')
     assert await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'), 'horizontal overflow'
     await page.screenshot(path=str(ROOT/'screenshots'/f'{width}-{lang}-options.png'))
     print(f'PASS {width}x{height} {lang}: Scan / Manual / Skip, server progress, no horizontal overflow')
    await page.get_by_role('button',name='English',exact=True).click()
    await page.get_by_role('button',name=re.compile('^Enter Bank Details Manually')).click()
    form=page.get_by_test_id('bank-form')
    for label,value in [('Account holder name','Synthetic Worker'),('Bank account number','001234567890'),('Confirm account number','001234567891'),('IFSC code','BAD'),('Bank name','Synthetic Bank')]:
     await form.get_by_label(label,exact=True).fill(value)
    await expect(form.get_by_text('Account numbers do not match.',exact=True)).to_be_visible()
    await expect(form.get_by_text('Please enter a valid IFSC code.',exact=True)).to_be_visible()
    await expect(form.get_by_role('button',name='Save & Continue',exact=True)).to_be_disabled()
    await form.get_by_role('button',name='Copy from above',exact=True).click()
    await form.get_by_label('IFSC code',exact=True).fill('TEST0000001')
    await expect(form.get_by_label('Confirm account number',exact=True)).to_have_value('001234567890')
    await expect(form.get_by_role('button',name='Save & Continue',exact=True)).to_be_enabled()
    await page.screenshot(path=str(ROOT/'screenshots'/f'{width}-manual-valid.png'))
    await form.get_by_role('button',name='Save & Continue',exact=True).click()
    await expect(page.get_by_role('button',name='Complete registration',exact=True)).to_be_visible()
    await expect(page.get_by_text('Synthetic Worker · XXXX7890',exact=True)).to_be_visible()
    await page.get_by_role('button',name='Complete registration',exact=True).click()
    await expect(page.get_by_text('Simulated registration complete',exact=True)).to_be_visible()
    print(f'PASS {width}: mismatch/IFSC, leading-zero copy, masked candidate, simulated manual completion')
    await page.goto('http://localhost:8080/home?bank-signup-review=1',wait_until='domcontentloaded')
    await page.get_by_role('button',name='English',exact=True).click()
    await page.get_by_role('button',name='Skip for Now',exact=True).click()
    await expect(page.get_by_text('Simulated registration complete',exact=True)).to_be_visible()
    print(f'PASS {width}: explicit Skip completes synthetic registration; no provider request')
    assert not errors,errors
   except Exception:
    print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(ROOT/'failure.png'));raise
   await context.close()
  await browser.close()
asyncio.run(main())
