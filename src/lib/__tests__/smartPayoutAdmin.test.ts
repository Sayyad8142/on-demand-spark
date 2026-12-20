import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {validateFinancialContract} from '../smartPayoutPhase2';
import {adaptAdminSmartContract,SmartContractSession,mergeAdminSmartPages,smartPayoutDisplay,validateAdminSnapshot} from '../smartPayoutAdmin';
import {adminFixtures,buildAdminFixture} from '../smartPayoutFixtures';
const key=adminFixtures['completed-3'].account_key;
const sample=(name='completed-3')=>buildAdminFixture(name);
describe('verbatim Admin fixtures and semantic validator',()=>{
 for(const [name,fixture] of Object.entries(adminFixtures)) {
  it(`Admin fixture ${name} passes unchanged shared semantics`,()=>{expect(validateFinancialContract(fixture,key)).toEqual(fixture);expect(JSON.parse(readFileSync(`docs/smart-payout-2-candidate/phase3/admin/phase2/contract/${name}.json`,'utf8'))).toEqual(fixture);});
  it(`Admin authorization ${name} is preserved`,()=>expect(adaptAdminSmartContract(fixture,key).kind).toBe(fixture.feature_authorized?'ready':'fallback'));
 }
 it('has all 37 authoritative fixtures',()=>expect(Object.keys(adminFixtures)).toHaveLength(37));
 it.each([[0,'upi_instant',3,10],[1,'upi_instant',2,9],[2,'upi_instant',1,8],[3,'upi_daily',0,7],[4,'upi_daily',0,6],[9,'upi_daily',0,1],[10,'upi_weekly',0,0],[11,'upi_weekly',0,0],[100,'upi_weekly',0,0]] as const)('Admin next-booking boundary %i',(n,p,i,w)=>{const c=sample(`completed-${n}`);expect([c.plan,c.instant_opportunities_remaining,c.bookings_before_weekly]).toEqual([p,i,w]);});
 it('bank upgrade preserves original plan and changes settlement route',()=>{const c=smartPayoutDisplay(sample('bank-upgrade-original-classification'));expect(c.bookings[0].plan).toBe('upi_instant');expect(c.bookings[0].settlement_route).toBe('bank_daily');expect(c.bookings[0].next_processing_at).toBeNull();});
 it('bank review preserves UPI plan',()=>expect(sample('bank-review-upi-preserved').plan).toBe('upi_daily'));
 it('uncertified history remains null, never zero',()=>expect(smartPayoutDisplay(sample('uncertified-history')).eligible_completed_bookings).toBeNull());
 it('owner settlement remains separate from paid balance',()=>{const c=smartPayoutDisplay(sample('owner-protected-911'));expect(c.manually_settled_paise).toBe(91100);expect(c.paid_paise).toBe(0);});
 it('unresolved history is not spendable',()=>{const c=smartPayoutDisplay(sample('historical-unresolved-7681'));expect(c.reconciliation_pending_paise).toBe(768100);expect(c.pending_paise).toBe(0);});
 it('membership off booking page is independently complete',()=>{const c=smartPayoutDisplay(sample('paginated-membership-off-booking-page'));expect(c.bookings).toHaveLength(0);expect(c.payments[0].included_bookings).toHaveLength(1);expect(c.payments[0].included_bookings[0].plan).toBeNull();});
 it('inactive previous attempt membership remains visible',()=>expect(smartPayoutDisplay(sample('cancelled-unsent-original')).payments[0].included_bookings[0].active).toBe(false));
});
describe('negative safety and session expiry',()=>{
 it('missing keeps existing experience',()=>expect(adaptAdminSmartContract(null,key)).toEqual({kind:'fallback',reason:'missing'}));
 it('old Worker proposal is incompatible',()=>expect(adaptAdminSmartContract({contract_version:'worker-smart-payout-v2.1'},key)).toEqual({kind:'fallback',reason:'incompatible'}));
 it('cross-session key is rejected even when feature is OFF',()=>expect(adaptAdminSmartContract(sample(),'other')).toEqual({kind:'fallback',reason:'account_mismatch'}));
 it('expires at exact 2-minute lease boundary',()=>expect(adaptAdminSmartContract(sample(),key,120000)).toEqual({kind:'fallback',reason:'expired'}));
 it('unknown fields do not leak',()=>expect(()=>validateAdminSnapshot({...sample(),admin_notes:'private'},key)).toThrow());
 it('overlapping totals are rejected',()=>{const c=sample();c.summary.pending_paise=1;expect(()=>validateAdminSnapshot(c,key)).toThrow('overlapping_summary');});
 it('bank readiness cannot come from upload or scan',()=>{const c=sample('bank-first-booking');c.passbook_status='checking';expect(()=>validateAdminSnapshot(c,key)).toThrow('invalid_bank_readiness');});
 it('missing/incorrect payment membership rejected',()=>{const c=sample('payment-paid');c.payments[0].membership[0].amount_paise--;expect(()=>validateAdminSnapshot(c,key)).toThrow('payment_membership_mismatch');});
 it('duplicate active allocations rejected',()=>{const c=sample('payment-paid');c.payments.push({...c.payments[0],id:'00000000-0000-4000-8000-000000000004'});expect(()=>validateAdminSnapshot(c,key)).toThrow('duplicate_active_allocation');});
 it('inactive response cannot invent a processing time',()=>{const c=sample();c.next_processing_at='2026-12-20T14:30:00Z';expect(()=>validateAdminSnapshot(c,key)).toThrow('unauthorized_countdown');});
 it('collection authorization does not enable execution',()=>expect(sample('collection-authorized-execution-off').upi_execution_authorized).toBe(false));
});
describe('independent immutable pagination',()=>{
 it('can merge distinct same-revision pages without needing off-page membership',()=>{const first=sample('paginated-membership-off-booking-page');const next={...structuredClone(first),payments:[],payment_page:{...first.payment_page,next_cursor:null},bookings:[]};expect(mergeAdminSmartPages(first,next,key).payments).toHaveLength(1);});
 it('changed revision restarts snapshot',()=>{const a=sample();expect(()=>mergeAdminSmartPages(a,{...a,revision:'new'},key)).toThrow('snapshot_changed');});
 it('replayed payment page is rejected',()=>{const a=sample('paginated-membership-off-booking-page');expect(()=>mergeAdminSmartPages(a,a,key)).toThrow('duplicate_record');});
 it('changed balances restart snapshot',()=>{const a=sample();const b=structuredClone(a);b.summary.pending_paise=1;b.summary.recorded_total_paise=1;expect(()=>mergeAdminSmartPages(a,b,key)).toThrow('snapshot_changed');});
});

describe('session-bound first response',()=>{
 it('establishes opaque key once and refuses changed key in same session',()=>{const state=new SmartContractSession();state.begin('verified-session-a');state.read(sample(),'verified-session-a');expect(()=>state.read({...sample(),account_key:'other_synthetic_session_bound_key_0000'},'verified-session-a')).toThrow('account_mismatch');});
 it('account switch rejects in-flight previous session and establishes fresh key',()=>{const state=new SmartContractSession();state.begin('a');state.read(sample(),'a');state.begin('b');expect(()=>state.read(sample(),'a')).toThrow('stale_session');expect(state.read({...sample(),account_key:'other_synthetic_session_bound_key_0000'},'b').account_key).toContain('other');});
 it('logout clears account key and refuses response',()=>{const state=new SmartContractSession();state.begin('a');state.read(sample(),'a');state.clear();expect(()=>state.read(sample(),'a')).toThrow('stale_session');});
});
