import asyncio
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).parent
expect.set_options(timeout=15000)
labels={'en':('Verify Bank Account — ₹1','I agree to pay ₹1 for bank verification.','Confirm these bank details','I checked the account suffix and bank code against my own bank account.','Bank details saved after your confirmation.'),'hi':('बैंक खाते की जाँच — ₹1','मैं बैंक खाते की जाँच के लिए ₹1 देने को सहमत हूँ।','इन बैंक विवरणों की पुष्टि करें','मैंने अपने बैंक खाते से खाते के अंतिम अंक और बैंक कोड मिलाए हैं।','आपकी पुष्टि के बाद बैंक विवरण सहेजे गए।'),'te':('బ్యాంక్ ఖాతా తనిఖీ — ₹1','బ్యాంక్ ఖాతా తనిఖీ కోసం ₹1 చెల్లించడానికి అంగీకరిస్తున్నాను.','ఈ బ్యాంక్ వివరాలను నిర్ధారించండి','నా సొంత బ్యాంక్ ఖాతాతో చివరి అంకెలు మరియు బ్యాంక్ కోడ్ సరిపోల్చాను.','మీ నిర్ధారణ తర్వాత బ్యాంక్ వివరాలు సేవ్ అయ్యాయి.')}
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1280,1800),(360,800)]:
   for lang,language in [('en','English'),('hi','हिन्दी'),('te','తెలుగు')]:
    context=await browser.new_context(viewport={'width':width,'height':height});page=await context.new_page();errors=[];outbound=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('request',lambda r:outbound.append(r.url) if 'functions/v1' in r.url or 'bulkpe.in' in r.url else None)
    try:
     await page.goto('http://localhost:8080/home?bank-signup-review=1&bulkpe-review=1',wait_until='domcontentloaded')
     await page.get_by_role('button',name=language,exact=True).click()
     title,consent,confirm,checked,saved=labels[lang]
     button=page.get_by_role('button',name=title,exact=True)
     await expect(button).to_be_disabled()
     await expect(page.get_by_role('checkbox',name=consent,exact=True)).not_to_be_checked()
     await page.screenshot(path=str(ROOT/f'{width}-{lang}-consent.png'))
     await page.get_by_role('checkbox',name=consent,exact=True).check()
     await button.click()
     await expect(page.get_by_test_id('bulkpe-masked-bank')).to_be_visible()
     await expect(page.get_by_text('********0123',exact=True)).to_be_visible()
     await expect(page.get_by_role('button',name=confirm,exact=True)).to_be_disabled()
     assert await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth'),'horizontal overflow'
     await page.screenshot(path=str(ROOT/f'{width}-{lang}-masked.png'))
     await page.get_by_role('checkbox',name=checked,exact=True).check()
     await page.get_by_role('button',name=confirm,exact=True).click()
     await expect(page.get_by_text(saved,exact=True)).to_be_visible()
     assert not errors,errors
     assert not outbound,outbound
     print(f'PASS {width}x{height} {lang}: consent, masked candidate, explicit confirmation, no outbound financial requests or overflow')
    except Exception:
     print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(ROOT/'failure.png'));raise
    await context.close()
  context=await browser.new_context(viewport={'width':360,'height':800});page=await context.new_page()
  try:
   await page.goto('http://localhost:8080/home?bank-signup-review=1&bulkpe-review=1&bulkpe-state=disabled',wait_until='domcontentloaded')
   await page.get_by_role('button',name='English',exact=True).click()
   await expect(page.get_by_text('Bank verification is not available yet. Use manual entry or scan your passbook.',exact=True)).to_be_visible()
   await expect(page.get_by_role('checkbox')).to_have_count(0)
   await expect(page.get_by_role('button',name='Verify Bank Account — ₹1',exact=True)).to_have_count(0)
   print('PASS disabled backend: no consent/payment creation controls')
  except Exception:
   print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());raise
  await browser.close()
asyncio.run(main())
