import {afterEach,describe,it,expect,vi} from 'vitest';
import {BankVerificationFlow,CASHFREE_SANDBOX_PROVIDER as CF,parseVerificationReply,verificationNameMismatch,type BankVerificationTransport} from '../bankVerification';
import {syntheticBankSession,REVIEW_ACCOUNT as ACTOR,REVIEW_SESSION as SID} from '../bankVerificationReview';
const cap={session:null,provider:CF,sandbox:true,verification_ready:true,verification_contract:'rpd-onboarding-ready-v1'};
const raw=(state='pending',extra={})=>({...syntheticBankSession(state),provider:CF,sandbox:true,...extra});
afterEach(()=>sessionStorage.clear());
describe('Cashfree hosted-success handoff additions',()=>{
 it('line-wrapped provider QR retains the exact image bytes',()=>{const qr='iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';expect(parseVerificationReply(raw('pending',{upi_intent:{encoded_qr_code:qr.slice(0,16)+'\r\n '+qr.slice(16)}})).session?.qr).toBe('data:image/png;base64,'+qr);});
 it.each(['iVBORw0KGgo!','data:image/png;base64,iVBORw0KGgo','PHN2Zz4='])('invalid provider QR remains unavailable %s',qr=>{expect(parseVerificationReply(raw('pending',{upi_intent:{encoded_qr_code:qr}})).session?.qr).toBeNull();});
 it('lost Cashfree creation can be explicitly replayed with the same UUID after definitive empty current',async()=>{
  let creates=0;const calls:any[]=[];
  const api:BankVerificationTransport={readiness:async()=>null,invoke:async b=>{calls.push(b);if(b.action==='current')return cap;if(b.action==='create' && ++creates===1)throw new Error('offline');return raw();}};
  const f=new BankVerificationFlow(ACTOR,api,sessionStorage,12000,true);await f.recover();await f.start(true);await f.check();
  expect(calls.filter(b=>b.action==='create')).toHaveLength(1);await f.replayCreation(false);expect(creates).toBe(1);
  await f.replayCreation(true);const creation=calls.filter(b=>b.action==='create');expect(creation).toHaveLength(2);expect(creation[1]).toEqual(creation[0]);expect(f.snapshot()).toMatchObject({uncertain:false,session:{id:SID}});expect(sessionStorage.length).toBe(0);
 });
 it('reload recovers only the original attempt ID and never creates automatically',async()=>{
  sessionStorage.setItem(`bank-verification-attempt:${ACTOR}`,SID);const invoke=vi.fn(async b=>b.action==='current'?cap:raw());const f=new BankVerificationFlow(ACTOR,{invoke,readiness:async()=>null},sessionStorage,12000,true);
  await f.recover();expect(invoke).toHaveBeenCalledTimes(1);await f.replayCreation(true);expect(invoke.mock.calls[1][0]).toMatchObject({action:'create',request_id:SID,provider:CF});
 });
 it.each([false,undefined])('unready recovery %s cannot replay creation',async ready=>{sessionStorage.setItem(`bank-verification-attempt:${ACTOR}`,SID);const invoke=vi.fn(async()=>({...cap,verification_ready:ready}));const f=new BankVerificationFlow(ACTOR,{invoke,readiness:async()=>null},sessionStorage,12000,true);await f.recover();await f.replayCreation(true);expect(invoke).toHaveBeenCalledTimes(1);});
 it('a recovered unknown session is status-only, never replayed or newly charged',async()=>{sessionStorage.setItem(`bank-verification-attempt:${ACTOR}`,SID);const invoke=vi.fn(async(_body:any)=>raw('unknown'));const f=new BankVerificationFlow(ACTOR,{invoke,readiness:async()=>null},sessionStorage,12000,true);await f.recover();await f.replayCreation(true);await f.start(true);expect(invoke.mock.calls.every(([b])=>b.action==='current'||b.action==='status')).toBe(true);});
 it.each([['  Synthetic   Worker ','Synthetic Worker',false],['Different Person','Synthetic Worker',true],['సీత','సీత',false],['सीता','सीता',false]])('holder comparison %s / %s is conservative display evidence',(holder,name,mismatch)=>{expect(verificationNameMismatch(parseVerificationReply(raw('awaiting_confirmation',{account_holder_name:holder})).session,name)).toBe(mismatch);});
 it('server mismatch is shown even when local spelling matches; unauthorized review flags cannot bypass it',()=>{const s=parseVerificationReply(raw('review_required',{name_match:'mismatch',reviewed_by_admin:'true'})).session!;expect(verificationNameMismatch(s,'Synthetic Worker')).toBe(true);expect(s.reviewedByAdmin).toBe(false);});
});