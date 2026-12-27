# Local-only synthetic fixture. Before running, save the actual served hook/main/active modules
# to the /tmp filenames referenced below. All external HTTP is intercepted.
import asyncio,json,re,base64,time
from datetime import datetime,timedelta,timezone
from pathlib import Path
from urllib.parse import urlparse,parse_qs
from playwright.async_api import async_playwright,expect
OUT=Path(__file__).parent
expect.set_options(timeout=15000)
UID='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'; W='11111111-1111-4111-8111-111111111111'; B='33333333-3333-4333-8333-333333333333'; R='44444444-4444-4444-8444-444444444444'
def token():
 enc=lambda x:base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip('=')
 return enc({'alg':'HS256','typ':'JWT'})+'.'+enc({'sub':UID,'exp':int(time.time())+3600,'role':'authenticated'})+'.'+base64.urlsafe_b64encode(bytes(32)).decode().rstrip('=')
react=re.search(r'from "([^"]+react__oj_named[^\"]+)"',Path('/tmp/acceptance-hook-served.js').read_text())[1]
root=re.search(r'from "([^"]+react-dom_client[^\"]+)"',Path('/tmp/acceptance-main-served.js').read_text())[1]
query=re.search(r'from "([^"]+tanstack_react-query[^\"]+)"',Path('/tmp/acceptance-active-served.js').read_text())[1]
html='''<!doctype html><html><head><meta charset="utf-8"><title>Isolated acceptance check</title></head><body><div id="root"></div><script>window.$RefreshSig$=()=>()=>{};window.$RefreshReg$=()=>{};</script><script type="module">
import {createElement as h,useState} from 'REACT';
import {createRoot} from 'ROOT';
import {QueryClient,QueryClientProvider} from 'QUERY';
import {useUnifiedBookingAlerts} from '/src/hooks/useUnifiedBookingAlerts.ts';
import {useActiveJob} from '/src/hooks/useActiveJob.ts';
import {processIncomingBooking} from '/src/services/bookingAlertCoordinator.ts?t=1798358468947';
import {supabase} from '/src/integrations/supabase/client.ts';
import {Toaster} from '/src/components/ui/toaster.tsx';
import i18n from '/src/i18n/config.ts';
import '/src/index.css?import';
await i18n.changeLanguage(new URL(location.href).searchParams.get('lang')||'en');
const setup=await supabase.auth.setSession({access_token:'TOKEN',refresh_token:'synthetic-refresh'});if(setup.error)throw new Error('Synthetic sign-in: '+setup.error.message);const held=await supabase.auth.getSession();if(!held.data.session)throw new Error('Synthetic session was not retained');
function Check(){const alert=useUnifiedBookingAlerts('UID',true,()=>true,'WORKER');const job=useActiveJob('UID');const [busy,setBusy]=useState(false);const [received,setReceived]=useState('Not checked');
const send=async()=>{setReceived('Checking');const result=await processIncomingBooking({bookingId:'BOOKING',bookingRequestId:'REQUEST',custName:'Synthetic customer',community:'test',serviceType:'maid',flatNo:'101',priceInr:100,source:'poll',requestStatus:'pending',timeoutAt:new Date(Date.now()+60000).toISOString()});setReceived(result?'Verified offer':'Rejected offer');};
return h('main',{className:'max-w-lg mx-auto p-6 space-y-4'},h('h1',{},'Isolated acceptance check — not a live booking'),h('button',{onClick:send},'Receive synthetic offer'),h('p',{'data-testid':'receive-status'},received),h('p',{'data-testid':'offer-state'},alert.pending?'Offer open':'No offer'),h('button',{disabled:busy||!alert.pending,onClick:async()=>{setBusy(true);try{await alert.accept();}finally{setBusy(false);}}},busy?'Accepting…':'Accept'),h('button',{disabled:busy||!alert.pending,onClick:alert.reject},'Reject'),h('p',{'data-testid':'active-booking'},job.activeJob?'Active booking: '+job.activeJob.id:'No active booking'),h('button',{onClick:()=>window.dispatchEvent(new CustomEvent('native:navigate',{detail:{screen:'home',bookingId:'BOOKING'}}))},'Simulate native resume'),h(Toaster));}
createRoot(document.getElementById('root')).render(h(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},h(Check)));
</script></body></html>'''
for k,v in [('REACT',react),('ROOT',root),('QUERY',query),('TOKEN',token()),('UID',UID),('WORKER',W),('BOOKING',B),('REQUEST',R)]:html=html.replace(k,v)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for lang in ['en','hi','te']:
   state={'assigned':False,'mode':'network','calls':0,'posts':[],'deadline':None}; response_gate=asyncio.Event()
   context=await browser.new_context(viewport={'width':1280,'height':1800});page=await context.new_page()
   page.on('pageerror',lambda e: print('PAGEERROR:',e));page.on('console',lambda m:m.type=='error' and print('CONSOLE ERROR:',m.text))
   async def route(rt):
    u=urlparse(rt.request.url)
    if u.netloc=='localhost:8080':
     if u.path=='/__acceptance_p0':await rt.fulfill(status=200,content_type='text/html',body=html)
     else:await rt.continue_()
     return
    print('MOCK PATH',u.path)
    if u.path.endswith('/auth/v1/user'):data={'id':UID,'phone':'919999999999','aud':'authenticated','role':'authenticated'}
    elif u.path.endswith('/rest/v1/workers'):data=[{'id':W}]
    elif u.path.endswith('/rest/v1/booking_requests'):data=[{'id':R,'booking_id':B,'status':'accepted' if state['assigned'] else 'pending','timeout_at':state['deadline'],'offer_generation':1,'bookings':{'id':B,'status':'assigned' if state['assigned'] else 'pending','worker_id':W if state['assigned'] else None,'booking_type':'instant','prealert_sent':False}}]
    elif u.path.endswith('/rest/v1/bookings'):
     q=parse_qs(u.query)
     b={'id':B,'worker_id':W if state['assigned'] else None,'status':'assigned' if state['assigned'] else 'pending','booking_type':'instant','scheduled_date':None,'scheduled_time':None,'prealert_sent':False}
     data=[b] if state['assigned'] or 'worker_id' not in q else []
    elif u.path.endswith('/rpc/get_my_active_booking'):await rt.fulfill(status=404,content_type='application/json',body=json.dumps({'code':'PGRST202','message':'missing reader'}));return
    elif u.path.endswith('/rpc/try_accept_booking_v2'):
     state['calls']+=1;state['posts'].append(json.loads(rt.request.post_data))
     if state['mode']=='network':await rt.abort('failed');return
     if state['mode']=='slow':await response_gate.wait()
     state['assigned']=True;data={'success':True,'accepted':True,'booking_id':B,'worker_id':W}
    elif u.path.endswith('/rpc/reject_booking_offer_v2'):data={'success':True,'confirmed':True}
    elif '/functions/v1/' in u.path:data={'success':True,'skipped':True}
    elif '/rest/v1/rpc/' in u.path:data={}
    else:await rt.abort('blockedbyclient');return
    await rt.fulfill(status=200,content_type='application/json',headers={'Date':datetime.now(timezone.utc).strftime('%a, %d %b %Y %H:%M:%S GMT'),'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Date'},body=json.dumps(data))
   await context.route('**/*',route)
   try:
    await page.goto('http://localhost:8080/__acceptance_p0?lang='+lang,wait_until='domcontentloaded')
    await expect(page.get_by_role('button',name='Receive synthetic offer',exact=True)).to_be_visible()
    state['deadline']=(datetime.now(timezone.utc)+timedelta(seconds=60)).isoformat()
    # A forged fresh-looking push cannot override the actual expired backend row.
    state['deadline']=(datetime.now(timezone.utc)-timedelta(minutes=28)).isoformat()
    await page.get_by_role('button',name='Receive synthetic offer',exact=True).click()
    await expect(page.get_by_test_id('receive-status')).to_have_text('Rejected offer')
    await expect(page.get_by_test_id('offer-state')).to_have_text('No offer')
    await expect(page.get_by_role('button',name='Accept',exact=True)).to_be_disabled()
    state['deadline']=(datetime.now(timezone.utc)+timedelta(seconds=60)).isoformat()
    await page.get_by_role('button',name='Receive synthetic offer',exact=True).click()
    await expect(page.get_by_test_id('receive-status')).to_have_text('Verified offer')
    await expect(page.get_by_test_id('offer-state')).to_have_text('Offer open')
    await page.get_by_role('button',name='Accept',exact=True).click()
    await expect(page.get_by_role('button',name='Accept',exact=True)).to_be_enabled()
    await expect(page.get_by_test_id('offer-state')).to_have_text('Offer open')
    assert state['calls']==1,state
    await page.screenshot(path=str(OUT/(lang+'-retry.png')))
    state['mode']='slow';await page.get_by_role('button',name='Accept',exact=True).click()
    await expect(page.get_by_role('button',name='Accepting…',exact=True)).to_be_disabled()
    await expect(page.get_by_test_id('offer-state')).to_have_text('Offer open')
    await expect(page.get_by_test_id('active-booking')).to_have_text('No active booking')
    response_gate.set()
    await expect(page.get_by_test_id('offer-state')).to_have_text('No offer')
    await expect(page.get_by_test_id('active-booking')).to_have_text('Active booking: '+B)
    assert state['calls']==2,state
    assert state['posts'][0]==state['posts'][1]=={'p_booking_id':B,'p_booking_request_id':R,'p_offer_generation':1},state
    await page.screenshot(path=str(OUT/(lang+'-accepted.png')))
    state['assigned']=False
    await page.get_by_role('button',name='Simulate native resume',exact=True).click()
    await expect(page.get_by_test_id('active-booking')).to_have_text('No active booking')
    state['assigned']=True
    await page.get_by_role('button',name='Simulate native resume',exact=True).click()
    await expect(page.get_by_test_id('active-booking')).to_have_text('Active booking: '+B)
    state['assigned']=False
    await page.reload(wait_until='domcontentloaded')
    await expect(page.get_by_role('button',name='Receive synthetic offer',exact=True)).to_be_visible()
    state['deadline']=(datetime.now(timezone.utc)+timedelta(seconds=60)).isoformat()
    await page.get_by_role('button',name='Receive synthetic offer',exact=True).click()
    await expect(page.get_by_test_id('offer-state')).to_have_text('Offer open')
    await page.get_by_role('button',name='Reject',exact=True).click()
    await expect(page.get_by_test_id('offer-state')).to_have_text('No offer')
    print('PASS:',lang,'network kept offer open, exact retry confirmed assignment, active booking refreshed, native resume and Reject checked')
   except Exception:
    print('FAILED at',page.url);print(await page.locator('body').aria_snapshot());await page.screenshot(path=str(OUT/'failure.png'));raise
   finally:await context.close()
  await browser.close()
asyncio.run(main())
