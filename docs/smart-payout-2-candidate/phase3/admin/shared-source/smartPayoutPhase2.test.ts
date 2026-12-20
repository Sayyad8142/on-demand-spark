import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { webcrypto } from 'node:crypto';
import { nextBookingPlan, originalBookingPlan, upiCapacity, validateFinancialContract } from './smartPayoutPhase2';
import { sendThroughCanonicalClaim } from '../../docs/smart-payout-phase2-20261220/service/canonicalSender';
import { handleWebhook } from '../../docs/smart-payout-phase2-20261220/service/verifiedWebhook';
import { submitPassbook } from '../../docs/smart-payout-phase2-20261220/service/privatePassbook';
const fx=()=>JSON.parse(readFileSync('docs/smart-payout-phase2-20261220/contract/fixtures.json','utf8'));
describe('approved boundaries and shared contract',()=>{
 for (const [n,p] of [[0,'upi_instant'],[2,'upi_instant'],[3,'upi_daily'],[9,'upi_daily'],[10,'upi_weekly'],[11,'upi_weekly']] as const) it(`next plan at exactly ${n}`,()=>expect(nextBookingPlan(n,false)).toBe(p));
 it('booking 3 itself remains instant',()=>expect(originalBookingPlan(3)).toBe('upi_instant'));
 it('booking 10 itself remains daily',()=>expect(originalBookingPlan(10)).toBe('upi_daily'));
 it('bank from first booking',()=>expect(nextBookingPlan(0,true)).toBe('bank_daily'));
 it('native SQL response matches shared Worker contract',()=>{const c=JSON.parse(readFileSync('docs/smart-payout-phase2-20261220/evidence/worker-contract-rehearsal.json','utf8'));expect(validateFinancialContract(c,c.account_key)).toEqual(c);});
 it('all state fixtures match contract and semantic rules',()=>{for(const c of Object.values(fx()) as any[])expect(validateFinancialContract(c,c.account_key)).toEqual(c);});
 it('old Worker exact-three inference rejected',()=>{const c=fx()['completed-3'];c.plan='upi_instant';expect(()=>validateFinancialContract(c,c.account_key)).toThrow('invalid_next_plan');});
 it('cross-session contract rejected',()=>{const c=fx()['completed-3'];expect(()=>validateFinancialContract(c,'another-account')).toThrow('account_mismatch');});
 it('Admin notes cannot leak',()=>{const c=fx()['completed-3'];c.admin_actions=[];expect(()=>validateFinancialContract(c,c.account_key)).toThrow();});
 it('unknown outcome has no countdown',()=>{const c=fx()['payment-unknown'];c.next_processing_at='2026-12-20T14:30:00Z';expect(()=>validateFinancialContract(c,c.account_key)).toThrow('unsafe_countdown');});
 it('OFF has no countdown',()=>{const c=fx().pending;c.next_processing_at='2026-12-20T14:30:00Z';expect(()=>validateFinancialContract(c,c.account_key)).toThrow('unauthorized_countdown');});
 it('summary is exclusive',()=>{const c=fx().held;c.summary.pending_paise=17900;expect(()=>validateFinancialContract(c,c.account_key)).toThrow('overlapping_summary');});
 it('exact membership even off page',()=>{const c=fx()['paginated-membership-off-booking-page'];c.payments[0].membership[0].amount_paise--;expect(()=>validateFinancialContract(c,c.account_key)).toThrow('payment_membership_mismatch');});
 it('history is never certified by raw count',()=>{const c=fx()['uncertified-history'];c.eligible_completed_bookings=3;expect(()=>validateFinancialContract(c,c.account_key)).toThrow('uncertified_progression');});
 for (const w of [50,100,250,500,1000]) it(`capacity accounts for all onboarding and five Saturdays: ${w}`,()=>{const c=upiCapacity(w);expect(c.daily_count).toBe(w+Math.ceil(w*.1)*10);expect(c.monthly_count).toBe(5*w+Math.ceil(w*.1)*10);expect(c.daily_amount_paise).toBe(w*250000+Math.ceil(w*.1)*10*17900);});
});
describe('canonical injected sender',()=>{
 const c={payout_id:'p',attempt_id:'a',idempotency_key:'key',amount_paise:17900,destination_version:1,beneficiary_ref:'bound-destination',method:'neft' as const};
 it('one atomic canonical claim is required',async()=>{let sends=0;const result=await sendThroughCanonicalClaim('p',{environment:'isolated',claimAndReserve:async()=>null,submit:async()=>{sends++;return {reference:'ref',status:'processing'};},persistOutcome:async()=>{}});expect(result).toBe('not_claimed');expect(sends).toBe(0);});
 it('timeout stays unknown and no retry',async()=>{let sends=0;let status='';expect(await sendThroughCanonicalClaim('p',{environment:'isolated',claimAndReserve:async()=>c,submit:async()=>{sends++;throw new Error('timeout');},persistOutcome:async(_,r)=>{status=r.status;}})).toBe('unknown');expect(sends).toBe(1);expect(status).toBe('unknown');});
 it('pending approval stays pending, not paid',async()=>expect(await sendThroughCanonicalClaim('p',{environment:'isolated',claimAndReserve:async()=>c,submit:async()=>({reference:'ref',status:'pending_approval'}),persistOutcome:async()=>{}})).toBe('pending_approval'));
 it('persist failure is not swallowed',async()=>expect(sendThroughCanonicalClaim('p',{environment:'isolated',claimAndReserve:async()=>c,submit:async()=>({reference:'ref',status:'processing'}),persistOutcome:async()=>{throw new Error('DB unavailable');}})).rejects.toThrow('DB unavailable'));
});
describe('signed webhook and private documents',()=>{
 const crypto=webcrypto as unknown as Crypto;
 const raw=new TextEncoder().encode('{"event":"payout.pending"}');
 async function signature(secret:string){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',k,raw))).map(b=>b.toString(16).padStart(2,'0')).join('');}
 it('wrong signature never writes',async()=>{let writes=0;expect(await handleWebhook(raw,'0'.repeat(64),'evt',['synthetic'],{environment:'isolated',applyOnce:async()=>{writes++;return {}; }},crypto)).toBe(401);expect(writes).toBe(0);});
 it('rotation supports old delivery secret',async()=>expect(await handleWebhook(raw,await signature('old'),'evt',['new','old'],{environment:'isolated',applyOnce:async()=>({})},crypto)).toBe(200));
 it('database error before ACK yields retryable response',async()=>expect(await handleWebhook(raw,await signature('old'),'evt',['old'],{environment:'isolated',applyOnce:async()=>({error:'db'})},crypto)).toBe(503));
 const port={environment:'isolated' as const,resolveWorker:async()=> 'own-worker',decodeAndNormalize:async()=>({bytes:new Uint8Array([1,2,3]),mime:'image/png' as const,width:100,height:100}),putPrivate:async()=>{},recordVersion:async()=>{},removePrivate:async()=>{}};
 it('no consent no storage',async()=>expect(submitPassbook(new Uint8Array([1]),false,'v1',port,crypto)).rejects.toThrow('consent_required'));
 it('submission never activates bank',async()=>expect(await submitPassbook(new Uint8Array([1]),true,'v1',port,crypto)).toEqual({status:'review_pending',ownership_accepted:false,bank_plan_activated:false}));
 it('metadata failure cleans up orphan',async()=>{let deleted=0;await expect(submitPassbook(new Uint8Array([1]),true,'v1',{...port,recordVersion:async()=>{throw new Error('db');},removePrivate:async()=>{deleted++;}},crypto)).rejects.toThrow('db');expect(deleted).toBe(1);});
 it('server decoded pixel bomb refused',async()=>expect(submitPassbook(new Uint8Array([1]),true,'v1',{...port,decodeAndNormalize:async()=>({bytes:new Uint8Array([1]),mime:'image/png',width:20000,height:20000})},crypto)).rejects.toThrow('decoded_image_limit'));
});
