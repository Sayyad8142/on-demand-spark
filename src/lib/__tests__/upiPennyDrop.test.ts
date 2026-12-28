import {describe,it,expect,vi} from 'vitest';
vi.mock('@/integrations/supabase/client',()=>({supabase:{}}));
import {extractUpiId,normalizeUpiId,readQrImage} from '@/lib/upiQr';
import {UPD_PROVIDER,UPD_CONSENT_VERSION,UpiPennyDropFlow,parseUpdCapability,parseUpdReply,updNameMismatch,canConfirmUpd,makeUpiPennyDropTransport,type UpdAction,type UpdTransport} from '@/lib/upiPennyDrop';
import {makeUpiPennyDropReviewTransport} from '@/lib/bankVerificationReview';
import {upiPennyDropMessages} from '@/i18n/upiPennyDropMessages';
import {parseOnboardingReply} from '@/lib/workerBankOnboarding';
import {parseVerificationReply} from '@/lib/bankVerification';
const SID='55555555-5555-4555-8555-555555555555';
const marks={provider:UPD_PROVIDER,sandbox:true,sandbox_bank_not_registrable:true};
const valid={...marks,session_id:SID,state:'awaiting_confirmation',verification_status:'VALID',account_number_masked:'XXXX7890',ifsc:'TEST0000001',bank_name:'Synthetic Bank',account_holder_name:'Synthetic Worker',name_match_result:'MATCH',name_match_score:'95'};
const memory=()=>{const m=new Map<string,string>();return {getItem:(k:string)=>m.get(k)??null,setItem:(k:string,v:string)=>{m.set(k,v);},removeItem:(k:string)=>{m.delete(k);},m};};
describe('UPI ID from a personal QR code',()=>{
 it('reads only the payee address and never needs a payment',()=>{
  expect(extractUpiId('upi://pay?pa=Success@UPI&pn=Someone&am=500&cu=INR')).toEqual({ok:true,vpa:'success@upi'});
  expect(extractUpiId('UPI://pay?pa=worker.name-1@okbank')).toEqual({ok:true,vpa:'worker.name-1@okbank'});
 });
 it('refuses links, shop codes, duplicate or damaged addresses without guessing',()=>{
  for(const text of ['https://example.invalid/pay?pa=a@b','upi://mandate?pa=a@b','worker@bank','','upi://pay?pn=Name',null,'upi://pay?pa=a@b\nupi://pay?pa=c@d'])expect(extractUpiId(text)).toMatchObject({ok:false});
  expect(extractUpiId('upi://pay?pa=a@b&pa=c@d')).toEqual({ok:false,reason:'invalid_upi_id'});
  expect(extractUpiId('upi://pay?pa=worker bank')).toEqual({ok:false,reason:'invalid_upi_id'});
  expect(extractUpiId('upi://pay?pa=shop@bank&mc=5411')).toEqual({ok:false,reason:'merchant_qr'});
  expect(extractUpiId('upi://pay?pa=me@bank&mc=0000')).toEqual({ok:true,vpa:'me@bank'});
 });
 it('validates typed UPI IDs with the Admin pattern',()=>{
  expect(normalizeUpiId('  Name.1@OkBank ')).toBe('name.1@okbank');
  for(const bad of ['name','@bank','name@','na me@bank','name@@bank','name@bank!','a'.repeat(99)+'@b',42])expect(normalizeUpiId(bad)).toBeNull();
 });
 it('rejects non-image or oversized files before decoding',async()=>{
  expect(await readQrImage(new File(['x'],'a.txt',{type:'text/plain'}))).toEqual({text:null,error:'invalid_image'});
 });
});
describe('exact reply allowlist',()=>{
 it('accepts only the non-registrable sandbox provider',()=>{
  expect(parseUpdReply(valid).session).toMatchObject({id:SID,state:'awaiting_confirmation',masked:'XXXX7890',sandbox:true,notRegistrable:true});
  for(const patch of [{provider:'cashfree_upi_penny_drop'},{sandbox:false},{sandbox_bank_not_registrable:false},{provider:undefined},{state:'applied'},{session_id:'x'}])expect(parseUpdReply({...valid,...patch})).toEqual({session:null,error:'verification_unavailable'});
 });
 it('never exposes unmasked or contradictory bank evidence',()=>{
  expect(parseUpdReply({...valid,account_number_masked:'001234567890'}).session).toBeNull();
  expect(parseUpdReply({...valid,verification_status:'INVALID'}).session).toBeNull();
  const failed=parseUpdReply({...valid,state:'failed',verification_status:'INVALID'}).session!;
  expect([failed.holder,failed.bank,failed.masked,failed.ifsc]).toEqual([null,null,null,null]);
  const reply=parseUpdReply({...valid,vpa:'success@upi',utr:'123',bank_account:'001234567890',ciphertext:'x'});
  expect(JSON.stringify(reply)).not.toMatch(/001234567890|success@upi|ciphertext|utr/);
 });
 it('keeps exact error codes and treats unknown ones as unavailable',()=>{
  expect(parseUpdReply({error:{code:'sandbox_vpa_not_allowed'}}).error).toBe('sandbox_vpa_not_allowed');
  expect(parseUpdReply({error:{code:'private provider text'}}).error).toBe('verification_unavailable');
  expect(parseUpdReply(null).error).toBe('verification_unavailable');
 });
 it('readiness needs the explicit server signal and never comes from other services',()=>{
  expect(parseUpdCapability({...marks,verification_ready:true,session:null})).toEqual({ready:true,session:null,error:null});
  expect(parseUpdCapability({...marks,session:null}).ready).toBe(false);
  expect(parseUpdCapability({...marks,verification_ready:'true',session:null}).ready).toBe(false);
  expect(parseUpdCapability({session:null,verification_ready:true,verification_contract:'rpd-onboarding-ready-v1'})).toMatchObject({ready:false,error:'verification_unavailable'});
  expect(parseUpdCapability({provider:'cashfree_secure_id_sandbox',sandbox:true,sandbox_bank_not_registrable:true,verification_ready:true,session:null}).ready).toBe(false);
 });
 it('other onboarding parsers refuse a UPI ID session, so it cannot register',()=>{
  expect(parseOnboardingReply({...valid,worker_id:SID,onboarding_state:'completed',ok:true}).error).toBe('onboarding_unavailable');
  expect(parseVerificationReply({...valid,restricts_work:false,state:'confirmed'})).toMatchObject({session:null});
 });
 it('flags a name mismatch immediately and blocks confirmation',()=>{
  const ok=parseUpdReply(valid).session!;
  expect(updNameMismatch(ok,'synthetic  WORKER')).toBe(false);expect(canConfirmUpd(ok,'Synthetic Worker')).toBe(true);
  expect(updNameMismatch(ok,'Another Person')).toBe(true);expect(canConfirmUpd(ok,'Another Person')).toBe(false);
  const review=parseUpdReply({...valid,state:'review_required',name_match_result:'REVIEW_REQUIRED'}).session!;
  expect(updNameMismatch(review,'Synthetic Worker')).toBe(true);expect(canConfirmUpd(review,'Synthetic Worker')).toBe(false);
  expect(updNameMismatch(parseUpdReply({...valid,name_match_result:null,state:'review_required'}).session,'Synthetic Worker')).toBe(true);
 });
});
describe('verification flow',()=>{
 const ready=async(t:UpdTransport,store=memory(),now=()=>Date.parse('2026-12-28T10:00:00Z'))=>{const f=new UpiPennyDropFlow('a',t,store,50,now);await f.recover();return f;};
 const at=Date.parse('2026-12-28T09:59:30Z');
 it('does nothing without readiness, consent, a valid UPI ID or a real consent time',async()=>{
  const calls:UpdAction[]=[];const f=await ready(makeUpiPennyDropReviewTransport('upd_disabled',calls));
  await f.start('success@upi',true,at);expect(calls.map(c=>c.action)).toEqual(['current']);
  const calls2:UpdAction[]=[];const g=await ready(makeUpiPennyDropReviewTransport('upd_ready',calls2));
  await g.start('success@upi',false,at);await g.start('not a upi id',true,at);await g.start('success@upi',true,null);
  expect(calls2.map(c=>c.action)).toEqual(['current']);
 });
 it('sends the exact contract body with the real consent time',async()=>{
  const calls:UpdAction[]=[];const f=await ready(makeUpiPennyDropReviewTransport('upd_ready',calls));
  await f.start(' Success@UPI ',true,at);
  const body=calls[1] as Extract<UpdAction,{action:'create'}>;
  expect(Object.keys(body).sort()).toEqual(['action','consent','consent_version','consented_at','request_id','vpa']);
  expect(body).toMatchObject({action:'create',vpa:'success@upi',consent:true,consent_version:UPD_CONSENT_VERSION,consented_at:'2026-12-28T09:59:30.000Z'});
  expect(f.snapshot().session?.state).toBe('awaiting_confirmation');expect(f.snapshot().uncertain).toBe(false);
 });
 it('refuses stale or future consent locally',async()=>{
  const calls:UpdAction[]=[];const f=await ready(makeUpiPennyDropReviewTransport('upd_ready',calls));
  await f.start('success@upi',true,Date.parse('2026-12-28T09:54:00Z'));expect(f.snapshot().error).toBe('consent_expired');
  await f.start('success@upi',true,Date.parse('2026-12-28T10:00:01Z'));
  expect(calls.map(c=>c.action)).toEqual(['current']);
 });
 it('a genuine UPI ID is refused by the sandbox and nothing stays pending',async()=>{
  const store=memory();const f=await ready(makeUpiPennyDropReviewTransport('upd_ready'),store);
  await f.start('worker@okbank',true,at);
  expect(f.snapshot()).toMatchObject({error:'sandbox_vpa_not_allowed',uncertain:false,session:null});expect(store.m.size).toBe(0);
 });
 it('replays a lost reply with the same request ID and never a new one',async()=>{
  const ids:string[]=[];let lose=true;const inner=makeUpiPennyDropReviewTransport('upd_ready');let hidden=true;
  const t:UpdTransport={async invoke(b){if(b.action==='create'){ids.push(b.request_id);const r=await inner.invoke(b);if(lose){lose=false;throw new Error('lost');}return r;}
   if(b.action==='current'&&hidden)return {...marks,verification_ready:true,session:null};return inner.invoke(b);}};
  const store=memory();const f=await ready(t,store);
  await f.start('success@upi',true,at);
  expect(f.snapshot()).toMatchObject({uncertain:true,session:null,error:'verification_unavailable'});expect(store.m.size).toBe(1);
  await f.start('other@upi',true,at);expect(f.snapshot().error).toBe('request_conflict');expect(ids).toHaveLength(1);
  await f.start('success@upi',true,at);
  expect(ids).toHaveLength(2);expect(ids[0]).toBe(ids[1]);expect(f.snapshot()).toMatchObject({uncertain:false,error:null});expect(f.snapshot().session?.id).toBeTruthy();expect(store.m.size).toBe(0);
  hidden=false;
 });
 it('a reload keeps only the request ID and recovers the server record',async()=>{
  const store=memory();store.setItem('upi-penny-drop-request:a',SID);
  const f=new UpiPennyDropFlow('a',{invoke:async()=>({...marks,verification_ready:true,session:valid})},store,50);
  expect(f.snapshot().uncertain).toBe(true);await f.recover();
  expect(f.snapshot()).toMatchObject({uncertain:false});expect(f.snapshot().session?.id).toBe(SID);expect([...store.m.values()].join()).not.toContain('@');
 });
 it('review-required accounts are never sent for confirmation',async()=>{
  const calls:UpdAction[]=[];const f=await ready(makeUpiPennyDropReviewTransport('upd_mismatch',calls));
  await f.start('success@upi',true,at);await f.confirm(true,'Synthetic Worker');
  expect(f.snapshot().session?.state).toBe('review_required');expect(calls.some(c=>c.action==='confirm')).toBe(false);
 });
 it('rejects a status reply for another session',async()=>{
  const f=new UpiPennyDropFlow('a',{invoke:async b=>b.action==='current'?{...marks,verification_ready:true,session:valid}:{...valid,session_id:'66666666-6666-4666-8666-666666666666',state:'confirmed'}},memory(),50);
  await f.recover();await f.check();
  expect(f.snapshot().session?.state).toBe('awaiting_confirmation');expect(f.snapshot().error).toBe('verification_unavailable');
 });
 it('the real transport stays OFF without the separate sandbox opt-in',async()=>{
  expect(await makeUpiPennyDropTransport('a').invoke({action:'current'})).toEqual({error:{code:'feature_disabled'}});
 });
});
describe('languages',()=>{
 it('every new message exists in English, Hindi and Telugu',()=>{
  const keys=Object.keys(upiPennyDropMessages.en);expect(keys.length).toBeGreaterThan(30);
  for(const lang of ['hi','te'] as const){expect(Object.keys(upiPennyDropMessages[lang])).toEqual(keys);for(const k of keys){expect(upiPennyDropMessages[lang][k].trim().length).toBeGreaterThan(1);if(k!=='UPI_ID')expect(upiPennyDropMessages[lang][k]).not.toBe(upiPennyDropMessages.en[k]);}}
 });
});
