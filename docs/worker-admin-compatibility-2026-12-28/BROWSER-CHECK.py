import asyncio
from pathlib import Path
from playwright.async_api import async_playwright, expect
OUT=Path(__file__).parent
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1280,1800),(360,800)]:
   context=await browser.new_context(viewport={'width':width,'height':height})
   page=await context.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   try:
    await page.goto('http://localhost:8080/?bank-signup-review=1',wait_until='domcontentloaded')
    await expect(page.get_by_role('button',name='Verify Now',exact=True)).to_be_visible()
    await page.get_by_text('Review controls',exact=True).click()
    await page.get_by_role('combobox',name='Review scenario',exact=True).click()
    await page.get_by_role('option',name='disabled',exact=True).click()
    await page.get_by_role('button',name='Verify Now',exact=True).click()
    await expect(page.get_by_text('UPI bank verification is temporarily unavailable. Please add your bank account manually.',exact=True)).to_be_visible()
    await page.get_by_role('button',name='Choose another bank option',exact=True).click()
    await page.get_by_role('button',name='Add Bank Account Scan your passbook or enter bank details manually.',exact=True).click()
    async with page.expect_file_chooser() as fc:
     await page.get_by_role('button',name='Upload from Gallery',exact=True).click()
    await (await fc.value).set_files('/tmp/browser/upi-onboarding/sample.png')
    await expect(page.get_by_label('Bank account number',exact=True)).to_have_value('001234567890')
    await expect(page.get_by_label('Confirm account number',exact=True)).to_have_value('001234567890')
    await page.get_by_label('Bank account number',exact=True).fill('001234567891')
    await expect(page.get_by_text('Account numbers do not match.',exact=True)).to_be_visible()
    await expect(page.get_by_role('button',name='Save & Continue',exact=True)).to_be_disabled()
    await page.get_by_role('button',name='Copy from above',exact=True).click()
    await expect(page.get_by_role('button',name='Save & Continue',exact=True)).to_be_enabled()
    await page.screenshot(path=str(OUT/f'{width}-scanned-form.png'))
    await page.get_by_role('button',name='Save & Continue',exact=True).click()
    await expect(page.get_by_role('button',name='Complete registration',exact=True)).to_be_visible()
    await expect(page.get_by_text('Synthetic Worker · XXXX7891',exact=True)).to_be_visible()
    await page.screenshot(path=str(OUT/f'{width}-confirmed-candidate.png'))
    await page.get_by_role('button',name='Complete registration',exact=True).click()
    await expect(page.get_by_text('Simulated registration complete',exact=True)).to_be_visible()
    assert not errors,errors
    assert await page.evaluate('document.documentElement.scrollWidth <= window.innerWidth')
    print(f'PASS {width}: UPI unavailable → scan/manual correction → confirmed candidate → registration, no runtime errors')
   except Exception:
    print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(OUT/'failure.png'));raise
   await context.close()
  await browser.close()
asyncio.run(main())
