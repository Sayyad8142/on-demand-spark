// @vitest-environment node
import {readFileSync} from 'node:fs';
import {transpileModule,ModuleKind,ScriptTarget} from 'typescript';
import {z} from 'zod-smart-payout';
import {beforeEach,describe,it,expect,vi} from 'vitest';
vi.mock('@/integrations/supabase/client',()=>({supabase:{}}));
import {UpiPennyDropFlow,UPD_PROVIDER,type UpdAction,type UpdTransport} from '@/lib/upiPennyDrop';
/** Runs the unchanged Admin 454f887a worker-upi-penny-drop sources against the Worker client. No network, no provider. */
const DIR='docs/upi-penny-drop-worker-2026-12-28/admin454-source/';
function compile(file:string){return transpileModule(readFileSync(DIR+file,'utf8').replace(/^import .*;\n/gm,'').replace(/export /g,'').replace(/if\(import.meta.main\)Deno.serve\(handler\);/g,''),{compilerOptions:{target:ScriptTarget.ES2022,module:ModuleKind.None}}).outputText;}
type Fn=(...args:unknown[])=>unknown;
const rpd=new Function(compile('_shared/rpd-domain.ts')+';return {encryptBank,decryptBank,bankFingerprint};')() as Record<string,Fn>;
const fixieProxy=new Function(compile('_shared/cashfree-rpd-provider.ts')+';return fixieProxy;')() as Fn;
const domain=new Function('z','encryptBank','bankFingerprint',compile('_shared/upi-penny-drop-domain.ts')+';return {inputSchema,result,encryptedEvidence,UPD_PROVIDER,PURPOSE,CONSENT_VERSION};')(z,rpd.encryptBank,rpd.bankFingerprint) as Record<string,unknown>;
const provider=new Function('PURPOSE','fixieProxy',compile('_shared/upi-penny-drop-provider.ts')+';return {createRequest,ProviderError};')(domain.PURPOSE,fixieProxy) as {createRequest:Fn;ProviderError:unknown};
const updHandler=new Function('inputSchema','result','encryptedEvidence','UPD_PROVIDER','createRequest','ProviderError','fixieProxy',compile('_shared/upi-penny-drop-handler.ts')+';return updHandler;')(domain.inputSchema,domain.result,domain.encryptedEvidence,domain.UPD_PROVIDER,provider.createRequest,provider.ProviderError,fixieProxy) as Fn;
const ACTOR='11111111-1111-4111-8111-111111111111',WORKER='22222222-2222-4222-8222-222222222222',SID='33333333-3333-4333-8333-333333333333',NAME='Synthetic Worker',ACCOUNT='001234567890';
type Row={id:string;request_id:string;vpa:string;state:string;provider_status:string|null;last4:string|null;ifsc:string|null;holder_name:string|null;bank_name:string|null;name_match_result:string|null;name_match_score:string|null;provider_error_code:string|null;provider_http_status:number|null;ciphertext?:string};
let settings:Record<string,string>,row:Row|null,authorized:boolean,posts:Request[]|unknown[],answer:()=>Response,forbidden:string[];
const simple=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'');
// Mirrors 001_staged_upd.sql: private row in, masked allowlist out.
const safe=(s:Row)=>({session_id:s.id,provider:'cashfree_upi_penny_drop_sandbox',sandbox:true,sandbox_bank_not_registrable:true,state:s.state,verification_status:s.provider_status,account_number_masked:s.last4?'XXXX'+s.last4:null,ifsc:s.ifsc,bank_name:s.bank_name,account_holder_name:s.holder_name,name_match_result:s.name_match_result==='MATCH'?'MATCH':s.name_match_result!==null?'REVIEW_REQUIRED':null,name_match_score:s.name_match_score,provider_error_code:s.provider_error_code,provider_http_status:s.provider_http_status});
const rpc=vi.fn(async(_db:unknown,name:string,p:Record<string,unknown>):Promise<unknown>=>{
 if(!name.startsWith('upd_')){forbidden.push(name);throw new Error('unexpected_rpc_'+name);}
 const own=p.p_actor===ACTOR;
 const get=()=>{if(!own||!row||(p.p_session!==undefined&&p.p_session!==row.id))throw new Error('not_found');return safe(row);};
 if(name==='upd_authorize')return own&&authorized;
 if(name==='upd_current')return {verification_ready:own&&authorized,provider:'cashfree_upi_penny_drop_sandbox',sandbox:true,sandbox_bank_not_registrable:true,session:own&&row?safe(row):null};
 if(name==='upd_get')return get();
 if(name==='upd_claim'){
  if(!own||!authorized)throw new Error('feature_disabled');
  if(p.p_vpa!=='success@upi'||p.p_consent!=='cashfree-upd-consent-v1')throw new Error('invalid_request');
  if(row){if(row.request_id!==p.p_request)throw new Error('single_creation_used');return {claimed:false,session_id:row.id};}
  row={id:SID,request_id:String(p.p_request),vpa:String(p.p_vpa),state:'unknown',provider_status:null,last4:null,ifsc:null,holder_name:null,bank_name:null,name_match_result:null,name_match_score:null,provider_error_code:null,provider_http_status:null};
  return {claimed:true,session_id:SID,worker_id:WORKER,worker_name:NAME,verification_id:'upd_'+SID.replace(/-/g,''),vpa:row.vpa,consented_at:p.p_consented_at};
 }
 if(name==='upd_record'){get();const e=p.p_evidence as Record<string,string|boolean|null>;if(row!.state!=='unknown'||row!.provider_status)return null;
  if(e.status==='VALID'){const review=e.review!==false||e.name_match_result!=='MATCH'||simple(NAME)!==simple(String(e.holder_name));row={...row!,state:review?'review_required':'awaiting_confirmation',last4:String(e.last4),ifsc:String(e.ifsc),holder_name:String(e.holder_name),bank_name:String(e.bank_name),ciphertext:String(e.ciphertext)};}
  else row={...row!,state:'failed'};
  row={...row!,provider_status:String(e.status),name_match_result:e.name_match_result as string|null,name_match_score:e.name_match_score as string|null};return null;}
 if(name==='upd_unknown'){get();const e=p.p_error as {code:string;http_status:number|null};if(row!.state==='unknown')row={...row!,provider_error_code:e.code,provider_http_status:e.http_status};return null;}
 if(name==='upd_confirm'){get();if(row!.state==='review_required')throw new Error('review_required');if(!['awaiting_confirmation','confirmed'].includes(row!.state))throw new Error('not_confirmable');row={...row!,state:'confirmed'};return safe(row);}
 throw new Error('unexpected_rpc_'+name);
});
const server=()=>({auth:{getUser:async(token:string)=>token==='synthetic'?{data:{user:{id:ACTOR}},error:null}:{data:{user:null},error:{}}}});
const env=(k:string)=>settings[k]??'';
// The exact Admin provider adapter with a synthetic in-memory transport instead of Deno's proxy client.
const createRequest=(c:unknown,b:unknown)=>provider.createRequest(c,b,()=>({request:async(url:string,init:RequestInit)=>{(posts as unknown[]).push({url,body:JSON.parse(String(init.body))});return answer();},close:()=>{}}));
const handler=new Function('corsHeaders','env','server','rpc','updHandler','createRequest',compile('worker-upi-penny-drop/index.ts')+';return handler;')({},env,server,rpc,updHandler,createRequest) as (req:Request)=>Promise<Response>;
const audit:UpdAction[]=[];
const transport=(token='synthetic'):UpdTransport=>({invoke:async body=>{audit.push(body);return (await handler(new Request('https://synthetic.invalid',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)}))).json();}});
const providerReply=(patch:Record<string,unknown>={})=>()=>{const sent=(posts as {body:Record<string,unknown>}[]).at(-1)!.body;return Response.json({verification_id:sent.verification_id,reference_id:12345,status:'VALID',vpa:sent.vpa,merchant_user_id:sent.merchant_user_id,bank_account:ACCOUNT,ifsc:'TEST0000001',name_at_bank:NAME,utr:'123456789012',name_match_result:'MATCH',name_match_score:'95',ifsc_details:{bank:'Synthetic Bank'},...patch});};
const flow=async(t=transport())=>{const f=new UpiPennyDropFlow(ACTOR,t,undefined,2000);await f.recover();return f;};
beforeEach(()=>{audit.length=0;rpc.mockClear();row=null;authorized=true;posts=[];forbidden=[];answer=providerReply();
 settings={CASHFREE_UPD_SANDBOX:'approved_sandbox',CASHFREE_UPD_SANDBOX_ACTOR_ID:ACTOR,CASHFREE_SECURE_ID_TEST_CLIENT_ID:'synthetic-id',CASHFREE_SECURE_ID_TEST_CLIENT_SECRET:'synthetic-secret',FIXIE_URL:'https://synthetic:synthetic@synthetic.usefixie.com/',CASHFREE_UPD_PUBLIC_KEY_AUTH:'disabled_confirmed',RPD_BANK_ENCRYPTION_KEY_V1:btoa('k'.repeat(32)),RPD_BANK_FINGERPRINT_KEY:'synthetic-fingerprint'};});
describe('Worker client against exact Admin 454f887a worker-upi-penny-drop',()=>{
 it('consented synthetic UPI ID returns masked bank details, confirms, and never registers',async()=>{
  const f=await flow();expect(f.snapshot()).toMatchObject({ready:true,session:null});
  await f.start('Success@UPI',true,Date.now()-1000);
  const s=f.snapshot().session!;expect(s).toMatchObject({state:'awaiting_confirmation',status:'VALID',masked:'XXXX7890',holder:NAME,bank:'Synthetic Bank',ifsc:'TEST0000001',nameMatch:'MATCH',sandbox:true,notRegistrable:true});
  expect(JSON.stringify(f.snapshot())).not.toContain(ACCOUNT);
  expect(posts).toHaveLength(1);const sent=(posts as {url:string;body:Record<string,unknown>}[])[0];
  expect(sent.url).toBe('https://sandbox.cashfree.com/verification/upi/penny-drop');
  expect(sent.body).toMatchObject({vpa:'success@upi',name:NAME,merchant_user_id:'worker_'+WORKER,user_consent:{obtained:true,type:'EXPLICIT'}});
  expect(await (rpd.decryptBank(row!.ciphertext,SID,WORKER,settings.RPD_BANK_ENCRYPTION_KEY_V1,'v1') as Promise<{account_number:string}>)).toMatchObject({account_number:ACCOUNT});
  await f.confirm(true,NAME);expect(f.snapshot().session?.state).toBe('confirmed');expect(f.snapshot().error).toBeNull();
  // Only upd_* storage was touched: no onboarding, bank apply, beneficiary, payout or registration bridge.
  expect(forbidden).toEqual([]);expect(rpc.mock.calls.every(c=>String(c[1]).startsWith('upd_'))).toBe(true);
  expect(audit.every(b=>!('worker_id' in b)&&!('name' in b)&&!('phone' in b))).toBe(true);
 });
 it('a genuine UPI ID is refused before any claim or provider call',async()=>{
  const f=await flow();await f.start('worker@okbank',true,Date.now()-1000);
  expect(f.snapshot()).toMatchObject({error:'sandbox_vpa_not_allowed',session:null,uncertain:false});expect(posts).toHaveLength(0);expect(row).toBeNull();
 });
 it('holder name different from the draft is flagged for review and cannot be confirmed',async()=>{
  answer=providerReply({name_at_bank:'Different Person'});const f=await flow();await f.start('success@upi',true,Date.now()-1000);
  expect(f.snapshot().session).toMatchObject({state:'review_required',holder:'Different Person'});
  await f.confirm(true,NAME);expect(audit.some(b=>b.action==='confirm')).toBe(false);
  expect((await (await handler(new Request('https://synthetic.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify({action:'confirm',session_id:SID,confirm:true})}))).json())).toEqual({error:{code:'review_required'}});
 });
 it('provider NO_MATCH needs review even when the names look equal',async()=>{
  answer=providerReply({name_match_result:'NO_MATCH'});const f=await flow();await f.start('success@upi',true,Date.now()-1000);
  expect(f.snapshot().session).toMatchObject({state:'review_required',nameMatch:'REVIEW_REQUIRED'});
 });
 it('INVALID and ACCOUNT_BLOCKED stay failed with no bank details',async()=>{
  for(const status of ['INVALID','ACCOUNT_BLOCKED']){row=null;posts=[];answer=providerReply({status,bank_account:null,ifsc:null,name_at_bank:null,ifsc_details:null});const f=await flow();await f.start('success@upi',true,Date.now()-1000);
   expect(f.snapshot().session).toMatchObject({state:'failed',status,masked:null,holder:null,bank:null,ifsc:null});}
 });
 it('an unknown provider outcome is burned: replay and recovery never send a second request',async()=>{
  answer=()=>{throw new Error('synthetic network failure');};const f=await flow();await f.start('success@upi',true,Date.now()-1000);
  expect(f.snapshot().session).toMatchObject({state:'unknown',status:null});expect(posts).toHaveLength(1);
  const again=await flow();expect(again.snapshot().session?.state).toBe('unknown');await again.start('success@upi',true,Date.now()-1000);await again.check();
  expect(posts).toHaveLength(1);expect(audit.filter(b=>b.action==='create')).toHaveLength(1);
 });
 it('a lost reply is recovered from the server record with the same request ID',async()=>{
  const real=transport();let lose=true;const ids:string[]=[];
  const lossy:UpdTransport={invoke:async b=>{const r=await real.invoke(b);if(b.action==='create'){ids.push(b.request_id);if(lose){lose=false;throw new Error('lost');}}return r;}};
  const f=await flow(lossy);await f.start('success@upi',true,Date.now()-1000);
  expect(f.snapshot()).toMatchObject({uncertain:true,session:null});
  await f.check();expect(f.snapshot()).toMatchObject({uncertain:false});expect(f.snapshot().session?.state).toBe('awaiting_confirmation');
  expect(posts).toHaveLength(1);expect(ids).toHaveLength(1);
 });
 it('either OFF switch, a wrong actor or required signing keeps Verify disabled',async()=>{
  for(const change of [()=>{settings.CASHFREE_UPD_SANDBOX='';},()=>{authorized=false;},()=>{settings.CASHFREE_UPD_SANDBOX_ACTOR_ID=WORKER;},()=>{settings.CASHFREE_UPD_PUBLIC_KEY_AUTH='';},()=>{settings.FIXIE_URL='http://synthetic.invalid';},()=>{settings.RPD_BANK_ENCRYPTION_KEY_V1='bad';}]){
   change();const f=await flow();expect(f.snapshot()).toMatchObject({ready:false,recovered:true,error:null});await f.start('success@upi',true,Date.now()-1000);
   settings={...settings,CASHFREE_UPD_SANDBOX:'approved_sandbox',CASHFREE_UPD_SANDBOX_ACTOR_ID:ACTOR,CASHFREE_UPD_PUBLIC_KEY_AUTH:'disabled_confirmed',FIXIE_URL:'https://synthetic:synthetic@synthetic.usefixie.com/',RPD_BANK_ENCRYPTION_KEY_V1:btoa('k'.repeat(32))};authorized=true;}
  expect(posts).toHaveLength(0);expect(audit.every(b=>b.action==='current')).toBe(true);
 });
 it('an expired login is unavailable, and server consent expiry is surfaced for a fresh tick',async()=>{
  const f=await flow(transport('expired'));expect(f.snapshot()).toMatchObject({ready:false,error:'unauthorized'});
  const body={action:'create',request_id:SID,vpa:'success@upi',consent:true,consent_version:'cashfree-upd-consent-v1',consented_at:new Date(Date.now()-600000).toISOString()};
  expect(await (await handler(new Request('https://synthetic.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify(body)}))).json()).toEqual({error:{code:'consent_expired'}});expect(posts).toHaveLength(0);
 });
 it('extra identity fields are rejected by the strict Admin schema',async()=>{
  const res=await handler(new Request('https://synthetic.invalid',{method:'POST',headers:{Authorization:'Bearer synthetic'},body:JSON.stringify({action:'current',worker_id:WORKER})}));
  expect(res.status).toBe(400);expect(UPD_PROVIDER).toBe(domain.UPD_PROVIDER);
 });
});
