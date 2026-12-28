import {describe,it,expect,vi,afterEach} from 'vitest';
import {BankVerificationFlow,BANK_CONSENT_VERSION,parseVerificationReply,parsePayoutReadiness,canRetryVerification,canConfirmVerification,makeAuthenticatedBankTransport,readinessReasonText,type BankVerificationTransport} from '../bankVerification';
import {syntheticBankSession,REVIEW_ACCOUNT,REVIEW_SESSION,makeBankReviewTransport} from '../bankVerificationReview';
const session=(state='pending',extra={})=>({...syntheticBankSession(state),...extra});
const api=(invoke:BankVerificationTransport['invoke']):BankVerificationTransport=>({invoke,readiness:async()=>null});
afterEach(()=>{vi.unstubAllEnvs();vi.useRealTimers();sessionStorage.clear();});
describe('Admin bank verification contract',()=>{
 it.each([{}, {verification_ready:false,verification_contract:'rpd-onboarding-ready-v1'}, {verification_ready:'true',verification_contract:'rpd-onboarding-ready-v1'}, {verification_ready:true,verification_contract:'other'}])('onboarding missing or wrong readiness never creates payment %j',async capability=>{
  const invoke=vi.fn(async()=>({session:null,...capability}));const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(invoke),undefined,12000,true);
  await f.recover();await f.start(true);expect(f.snapshot().serviceReady).toBe(false);expect(invoke).toHaveBeenCalledTimes(1);
 });
 it('only authenticated explicit supported capability permits onboarding create after consent',async()=>{
  const invoke=vi.fn(async b=>b.action==='current'?{session:null,verification_ready:true,verification_contract:'rpd-onboarding-ready-v1'}:session());const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(invoke),undefined,12000,true);
  await f.recover();await f.start(false);expect(invoke).toHaveBeenCalledTimes(1);await f.start(true);expect(invoke).toHaveBeenCalledTimes(2);expect(invoke.mock.calls[1][0]).toMatchObject({action:'create',consent:true});
 });
 it('requires affirmative consent and recovered current before one create',async()=>{
  const calls:any[]=[];const f=new BankVerificationFlow(REVIEW_ACCOUNT,makeBankReviewTransport('pending',calls));
  await f.start(true);await f.recover();await f.start(false);expect(calls).toEqual([{action:'current'}]);
  await f.start(true);expect(calls[1]).toEqual({action:'create',request_id:expect.stringMatching(/^[a-f0-9-]{36}$/),consent_version:BANK_CONSENT_VERSION,consent:true});
  expect(Object.keys(calls[1]).sort()).toEqual(['action','consent','consent_version','request_id']);
 });
 it('repeated simultaneous taps send exactly one UUID and one payment request',async()=>{
  let complete!:(x:unknown)=>void;const invoke=vi.fn(async(body:any)=>body.action==='current'?{session:null}:new Promise(r=>{complete=r;}));const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(invoke));await f.recover();
  const a=f.start(true);const b=f.start(true);expect(invoke).toHaveBeenCalledTimes(2);complete(session());await Promise.all([a,b]);expect(f.snapshot().session?.id).toBe(REVIEW_SESSION);
 });
 it('lost creation response never creates another payment; current recovers the assigned session',async()=>{
  const calls:any[]=[];const f=new BankVerificationFlow(REVIEW_ACCOUNT,makeBankReviewTransport('lost_response',calls),sessionStorage);await f.recover();await f.start(true);expect(f.snapshot().uncertain).toBe(true);await f.start(true);expect(calls.filter(c=>c.action==='create')).toHaveLength(1);
  await f.check();expect(f.snapshot().session?.state).toBe('awaiting_confirmation');expect(f.snapshot().uncertain).toBe(false);expect(sessionStorage.length).toBe(0);
 });
 it('creation timeout is bounded and late responses cannot clear the uncertainty lock',async()=>{
  vi.useFakeTimers();const invoke=vi.fn(async(body:any)=>body.action==='current'?{session:null}:new Promise(()=>{}));const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(invoke),sessionStorage,100);await f.recover();const pending=f.start(true);await vi.advanceTimersByTimeAsync(101);await pending;expect(f.snapshot()).toMatchObject({uncertain:true,busy:false});await f.start(true);expect(invoke).toHaveBeenCalledTimes(2);
 });
 it('restart retains only the UUID marker and current cannot authorize a second payment when empty',async()=>{
  sessionStorage.setItem(`bank-verification-attempt:${REVIEW_ACCOUNT}`,REVIEW_SESSION);const invoke=vi.fn(async()=>({session:null}));const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(invoke),sessionStorage);await f.recover();await f.start(true);expect(invoke).toHaveBeenCalledTimes(1);expect(f.snapshot().uncertain).toBe(true);
 });
 it('session recovery retains current session when reconciliation temporarily fails',async()=>{
  const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(async b=>b.action==='current'?session():Promise.reject(new Error('offline'))));await f.recover();expect(f.snapshot().session?.id).toBe(REVIEW_SESSION);expect(f.snapshot().error).toBe('verification_unavailable');
 });
 it('manual status/resume never creates a payment or assumes callback success',async()=>{
  const calls:any[]=[];const f=new BankVerificationFlow(REVIEW_ACCOUNT,makeBankReviewTransport('pending',calls));await f.recover();await f.start(true);await f.check();expect(f.snapshot().session?.state).toBe('awaiting_confirmation');expect(calls.map(c=>c.action)).toEqual(['current','create','status']);
 });
 it('intended-account confirmation is explicit and uses only exact session id',async()=>{
  const calls:any[]=[];const f=new BankVerificationFlow(REVIEW_ACCOUNT,makeBankReviewTransport('awaiting_confirmation',calls));await f.recover();await f.confirm(false);expect(calls).toHaveLength(2);await f.confirm(true);expect(calls[2]).toEqual({action:'confirm',session_id:REVIEW_SESSION,confirm:true});expect(f.snapshot().session?.state).toBe('applied');
 });
 it('replacement or shared-account confirmation preserves review; never assumes applied',async()=>{
  const f=new BankVerificationFlow(REVIEW_ACCOUNT,makeBankReviewTransport('review_required'));await f.recover();await f.confirm(true);expect(f.snapshot().session?.state).toBe('review_required');
 });
 it('bank_apply_disabled keeps old session and no fake applied success',async()=>{
  const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(async b=>b.action==='confirm'?{error:{code:'bank_apply_disabled'}}:session('confirmed')));await f.recover();await f.confirm(true);expect(f.snapshot()).toMatchObject({error:'bank_apply_disabled',session:{state:'confirmed'}});
 });
 it.each(['pending','unknown','creating','reserved','confirmed','applied'])('no retry for %s even with resolved refund',state=>{expect(canRetryVerification(parseVerificationReply(session(state,{refund_status:'confirmed_refunded'})).session)).toBe(false);});
 it.each(['failed','rejected'])('terminal %s without server resolution never exposes retry',state=>{expect(canRetryVerification(parseVerificationReply(session(state)).session)).toBe(false);});
 it('safe server-resolved retry uses new UUID and prior session; backend refusal remains final',async()=>{
  const calls:any[]=[];const f=new BankVerificationFlow(REVIEW_ACCOUNT,makeBankReviewTransport('retry_safe',calls));await f.recover();await f.start(true,true);expect(calls[2]).toEqual({action:'retry',previous_session_id:REVIEW_SESSION,request_id:expect.any(String),consent_version:BANK_CONSENT_VERSION,consent:true});expect(calls[2].request_id).not.toBe(REVIEW_SESSION);
 });
 it('verification_in_progress never clears the uncertain attempt to permit another payment',async()=>{const invoke=vi.fn(async(body:any)=>body.action==='current'?{session:null}:{error:{code:'verification_in_progress'}});const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(invoke),sessionStorage);await f.recover();await f.start(true);await f.start(true);expect(f.snapshot().uncertain).toBe(true);expect(invoke).toHaveBeenCalledTimes(2);});
 it('disabled endpoints never initiate create',async()=>{const invoke=vi.fn(async()=>({error:{code:'feature_disabled'}}));const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(invoke));await f.recover();await f.start(true);expect(invoke).toHaveBeenCalledTimes(1);});
 it('disposing account drops details and ignores late result',async()=>{let resolve!:(v:any)=>void;const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(()=>new Promise(r=>{resolve=r;})));const p=f.recover();f.dispose();resolve({session:null});await p;expect(f.snapshot().session).toBeNull();expect(f.snapshot().recovered).toBe(false);});
});
describe('safe banking display',()=>{
 it.each(['cancelled','expired'])('reports server terminal %s without allowing payment, retry or confirmation',state=>{
  const reply=parseVerificationReply(session(state,{upi_intent:{intent_url:'upi://pay?synthetic=1'},refund_status:'unknown'}));
  expect(reply.session?.state).toBe(state);expect(reply.session?.links).toEqual({});expect(canRetryVerification(reply.session)).toBe(false);expect(canConfirmVerification(reply.session)).toBe(false);
 });
 it('generic current failure cannot authorize a payment after recovery',async()=>{
  let failure=false;const invoke=vi.fn(async()=>failure?{error:{code:'verification_unavailable'}}:{session:null});
  const f=new BankVerificationFlow(REVIEW_ACCOUNT,api(invoke));await f.recover();failure=true;await f.check();await f.start(true);
  expect(invoke).toHaveBeenCalledTimes(2);expect(f.snapshot().recovered).toBe(false);
 });
 it('drops raw account/provider fields even in malicious response',()=>{const r=parseVerificationReply(session('awaiting_confirmation',{account_number:'123456789012',ciphertext:'private',raw_response:'private',account_number_masked:'123456789012'}));expect(r.session?.masked).toBeNull();expect(JSON.stringify(r)).not.toMatch(/123456789012|private/);expect(canConfirmVerification(r.session)).toBe(false);});
 it.each(['intent_url','phonepe_url','gpay_url','paytm_url','bhim_url'])('keeps exact provider-returned %s without building payment data',key=>{
  const schemes:any={intent_url:'upi',phonepe_url:'phonepe',gpay_url:'tez',paytm_url:'paytmmp',bhim_url:'bhim'};const url=`${schemes[key]}://pay?synthetic=1`;expect(parseVerificationReply(session('pending',{upi_intent:{[key]:url}})).session?.links[key]).toBe(url);
 });
 it.each(['javascript:alert(1)','https://fake-pay.test','upi://pay\n'])('refuses unsafe links %s',url=>{expect(parseVerificationReply(session('pending',{upi_intent:{intent_url:url}})).session?.links).toEqual({});});
 it.each([true,undefined,null])('expired or unverifiable intent verdict %s hides payment links',expired=>{expect(parseVerificationReply(session('pending',{intent_expired:expired,upi_intent:{intent_url:'upi://pay?synthetic=1'}})).session?.links).toEqual({});});
 it('no pending links from another session state or remote/SVG QR',()=>{expect(parseVerificationReply(session('confirmed',{upi_intent:{intent_url:'upi://pay?synthetic=1',encoded_qr_code:btoa('<svg/>')}})).session).toMatchObject({links:{},qr:null});});
 it.each(['not_started','missing','unexpected'])('unknown worker state %s fails closed',state=>{expect(parseVerificationReply(session(state)).error).toBe('verification_unavailable');});
 it('provider image QR is kept without generating payment data',()=>{const png='iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';expect(parseVerificationReply(session('pending',{upi_intent:{encoded_qr_code:png}})).session?.qr).toBe(`data:image/png;base64,${png}`);});
 it('missing exact account/IFSC blocks confirmation rather than guessing',()=>{expect(canConfirmVerification(parseVerificationReply(session('awaiting_confirmation',{ifsc:'invalid'})).session)).toBe(false);});
 it('refund unknown is never mapped to completed',()=>{expect(parseVerificationReply(session('applied',{refund_status:'refunded_without_evidence'})).session?.refund).toBe('unknown');});
 it('renders exact server held paise and readiness without recalculating eligibility',()=>{const r=parsePayoutReadiness({ready:false,held_earnings_paise:123450,restricts_work:false,reasons:['hdfc_activation_pending'],verification:'verified',beneficiary_status:'ready',hdfc_state:'approval_pending'});expect(r).toMatchObject({ready:false,heldPaise:123450,bankRegistration:'approval_pending'});expect(readinessReasonText(r!.reasons[0])).toBe('Bank registration pending');});
 it.each([-1,1.5,'123450',NaN])('invalid held amount %s does not invent a balance',amount=>{expect(parsePayoutReadiness({ready:false,held_earnings_paise:amount,restricts_work:false,reasons:[],verification:'pending',beneficiary_status:'pending',hdfc_state:'pending'})).toBeNull();});
 it('unknown readiness reason is generic and no mandatory HDFC/IDFC instruction is invented',()=>{expect(readinessReasonText('private_provider_error')).toBe('Didi Now is checking your payout readiness');expect(readinessReasonText('hdfc_activation_pending')).not.toMatch(/HDFC|IDFC/);});
 it('normal build cannot contact production verification endpoints',async()=>{expect(await makeAuthenticatedBankTransport(REVIEW_ACCOUNT).invoke({action:'current'})).toEqual({error:{code:'feature_disabled'}});});
});
