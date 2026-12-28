import asyncio,json,base64,time
from pathlib import Path
from playwright.async_api import async_playwright,expect
OUT=Path(__file__).parent;expect.set_options(timeout=15000)
ACTOR='11111111-1111-4111-8111-111111111111'
def enc(o):return base64.urlsafe_b64encode(json.dumps(o).encode()).decode().rstrip('=')
TOKEN=enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':ACTOR,'role':'authenticated','aud':'authenticated','exp':int(time.time())+3600})+'.synthetic'
USER={'id':ACTOR,'aud':'authenticated','role':'authenticated','phone':'919876543210','phone_confirmed_at':'2026-12-28T00:00:00Z','app_metadata':{},'user_metadata':{},'created_at':'2026-12-28T00:00:00Z'}
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1280,1800),(360,800)]:
   context=await browser.new_context(viewport={'width':width,'height':height});page=await context.new_page();calls=[];errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   async def network(route):
    url=route.request.url;calls.append(url.split('?')[0]);body={};status=200
    if '/rest/v1/communities' in url:body=[{'name':'Synthetic Community','value':'synthetic'}]
    elif '/auth/v1/otp' in url:body={}
    elif '/auth/v1/verify' in url:body={'access_token':TOKEN,'refresh_token':'synthetic-refresh','expires_in':3600,'token_type':'bearer','user':USER}
    elif '/auth/v1/token' in url:body={'access_token':TOKEN,'refresh_token':'synthetic-refresh','expires_in':3600,'token_type':'bearer','user':USER}
    elif '/auth/v1/user' in url:body=USER
    elif '/functions/v1/worker-bank-onboarding' in url:body={'error':{'code':'onboarding_disabled'}};status=503
    elif '/rpc/get_worker_payout_onboarding_config' in url:body={'collect_worker_upi':False,'bank_required':False,'execution_enabled':False,'message':'RazorpayX service renewal pending'}
    elif '/rpc/get_my_login_eligibility' in url:body={'contract_version':1,'status':'not_registered'}
    elif '/rpc/register_worker_v2' in url:
     data=route.request.post_data_json
     assert data['p_account_number'] is None and data['p_upi_id'] is None
     body={'ok':True,'worker_id':ACTOR,'approval_status':'pending_approval','bank_details_provided':False,'payout_readiness':{'ready':False}}
    elif '/rest/v1/workers' in url:body=[]
    elif '/rest/v1/' in url:body=[]
    elif '/functions/' in url:body={'error':{'code':'feature_disabled'}}
    else:body={}
    await route.fulfill(status=status,body=json.dumps(body),content_type='application/json')
   await context.route('https://**/*',network)
   await context.add_init_script("localStorage.setItem('didi-worker-auth-draft-v1',JSON.stringify({activeTab:'signup',signUpFullName:'Synthetic Worker',signUpPhone:'9876543210',signUpCommunity:'synthetic',signUpServices:['maid']}));")
   try:
    await page.goto('http://localhost:8080/auth',wait_until='domcontentloaded')
    await expect(page.get_by_role('button',name='Verify phone & continue',exact=True)).to_be_enabled()
    await page.get_by_role('button',name='Verify phone & continue',exact=True).click()
    await expect(page.get_by_role('heading',name='Verify OTP',exact=True)).to_be_visible()
    await page.screenshot(path=str(OUT/f'{width}-otp.png'))
    assert sum('/auth/v1/otp' in u for u in calls)==1
    await page.get_by_role('textbox').fill('123456')
    await expect(page.get_by_role('button',name='Register without bank details',exact=True)).to_be_visible()
    await expect(page.get_by_text('You can register without bank details. Payouts remain unavailable until your bank account is approved.',exact=True)).to_be_visible()
    await page.screenshot(path=str(OUT/f'{width}-optional-registration.png'))
    await page.get_by_role('button',name='Register without bank details',exact=True).click()
    await expect(page).to_have_url('http://localhost:8080/availability?from=signup')
    assert sum('/rpc/register_worker_v2' in u for u in calls)==1
    assert not any('/functions/v1/worker-bank-verification' in u for u in calls)
    assert not errors,errors
    print(f'check {width} ok: actual signup → mocked OTP → provider-OFF bank-free registration; no payment requests')
   except Exception:
    print('FAILED at',page.url);print('request paths:',[u.split('/functions/v1/')[-1] if '/functions/v1/' in u else u.split('/rpc/')[-1] if '/rpc/' in u else u.split('/auth/v1/')[-1] if '/auth/v1/' in u else 'other' for u in calls]);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(OUT/'failure.png'));raise
   await context.close()
  await browser.close()
asyncio.run(main())
