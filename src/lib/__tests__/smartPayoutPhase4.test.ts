import { describe, it, expect } from 'vitest';
import {readFileSync} from 'node:fs';
import {activeAdminFixtures,adminFixtures,buildAdminFixture,readSmartContractFixture} from '../smartPayoutFixtures';
import {adaptAdminSmartContract,mergeAdminSmartPages,smartPayoutDisplay} from '../smartPayoutAdmin';
import {previewGrace,previewNotices,releaseSupports,smartReleaseConfigurations} from '../smartPayoutPreviewSupport';
import {validateFinancialContract} from '../smartPayoutPhase2';
import {mergeWorkerV2Pages} from '../smartPayoutContract/adapter';
const key=activeAdminFixtures.daily.account_key;
const sample=(n:string)=>buildAdminFixture('active:'+n);
describe('Admin Phase 3 exact inputs',()=>{
 it('retains 37 originals and 19 active synthetic fixtures',()=>{expect(Object.keys(adminFixtures)).toHaveLength(37);expect(Object.keys(activeAdminFixtures)).toHaveLength(19);});
 for(const [n,c] of Object.entries(activeAdminFixtures)){
  it(`${n}: exact individual source and shared semantics`,()=>{expect(validateFinancialContract(c,c.account_key)).toEqual(c);expect(JSON.parse(readFileSync(`docs/smart-payout-2-candidate/phase4/admin/active-synthetic/${n}.json`,'utf8'))).toEqual(c);});
  it(`${n}: shared adoption keeps authorization`,()=>{const r=adaptAdminSmartContract(c,key);expect(r.kind).toBe(c.history_certified&&c.account_key===key?'ready':'fallback');if(r.kind==='ready')expect(r.raw).toEqual(c);});
 }
 it('Cashfree does not depend on UPI authorization',()=>{const c=sample('cashfree_daily');expect(c.upi_collection_authorized).toBe(false);expect(c.upi_execution_authorized).toBe(false);expect(releaseSupports(smartPayoutDisplay(c),'cashfree')).toBe(true);});
 it('Cashfree skip preserves recorded earnings and onboarding without bank approval',()=>expect(releaseSupports(smartPayoutDisplay(buildAdminFixture('no-method')),'cashfree')).toBe(true));
 it('both release configurations are inactive',()=>expect(Object.values(smartReleaseConfigurations).every(r=>!r.productionEnabled)).toBe(true));
 it('bank-only config never interprets UPI as bank',()=>expect(releaseSupports(smartPayoutDisplay(sample('weekly')),'cashfree')).toBe(false));
 it('combined Saturday has exact two-member payment and original booking 10 daily',()=>{const c=sample('combined_saturday');expect(c.payments[0].membership).toHaveLength(2);expect(c.payments[0].amount_paise).toBe(35800);expect(c.bookings.map(b=>[b.ordinal,b.plan])).toEqual([[10,'upi_daily'],[11,'upi_weekly']]);});
 it('new bank upgrade still lacks a weekly original and timestamp; never fills either',()=>{const c=smartPayoutDisplay(sample('bank_upgrade'));expect(c.bookings[0].plan).toBe('upi_instant');expect(c.bookings[0].settlement_route).toBe('bank_daily');expect(c.next_processing_at).toBeNull();});
 it('provided continuation is empty, never manufactures booking rows',()=>{const c=mergeAdminSmartPages(sample('page_one'),sample('page_same_revision'),key);expect(c.bookings).toHaveLength(0);expect(c.booking_page.next_cursor).toBeNull();expect(c.booking_page.total_records).toBe(11);});
 it('revision mismatch rejects entire continuation',()=>{expect(()=>mergeAdminSmartPages(sample('page_one'),sample('page_changed_revision'),key)).toThrow('snapshot_changed');expect(mergeWorkerV2Pages(sample('page_one'),sample('page_changed_revision'),key).kind).toBe('fallback');});
 it('exact expired response context is fallback',async()=>expect(await readSmartContractFixture('active:expired_response','expiry-test',false,0)).toEqual({kind:'fallback',reason:'expired'}));
 it('exact switched account context is rejected',async()=>expect(await readSmartContractFixture('active:account_switched','account-test',false,0)).toEqual({kind:'fallback',reason:'account_mismatch'}));
 it('page merge keeps the earliest lease',()=>{const first=sample('page_one'),next=sample('page_same_revision');next.server_now='2026-12-20T08:01:00Z';next.valid_until='2026-12-20T08:03:00Z';const c=mergeAdminSmartPages(first,next,key,60000);expect(c.server_now).toBe(first.server_now);expect(c.valid_until).toBe(first.valid_until);});
 it('backwards server page timestamps are rejected',()=>{const first=sample('page_one'),next=sample('page_same_revision');next.server_now='2026-12-20T07:59:00Z';expect(()=>mergeAdminSmartPages(first,next,key)).toThrow('snapshot_changed');});
 it('refetch never resets lease',async()=>{await readSmartContractFixture('active:daily','lease-test',false,0);expect(await readSmartContractFixture('active:daily','lease-test',false,120000)).toEqual({kind:'fallback',reason:'expired'});});
 it('network failure never returns cached financial success',async()=>expect(readSmartContractFixture('active:daily','network-test',true,0)).rejects.toThrow('simulated_network_failure'));
 it('inactive originals are unchanged by active fixture reads',async()=>{const before=JSON.stringify(adminFixtures);await readSmartContractFixture('active:weekly','untouched',false,0);expect(JSON.stringify(adminFixtures)).toBe(before);expect(adaptAdminSmartContract(adminFixtures['completed-3'],key)).toEqual({kind:'fallback',reason:'inactive'});});
});
describe('optional sidecars stay nonfinancial',()=>{
 it('unapproved grace has no deadline',()=>expect(previewGrace('active:grace_unapproved_preview',sample('daily').server_now,0)).toEqual({kind:'unavailable'}));
 it('approved synthetic deadline is exactly Admin supplied',()=>expect(previewGrace('active:grace_approved_preview',sample('daily').server_now,0)).toEqual({kind:'remaining',deadline:'2027-01-19T08:00:00Z',days:30}));
 it('deadline expiry does not change eligibility',()=>{const c=sample('grace_approved_preview');const before=JSON.stringify(c);expect(previewGrace('active:grace_approved_preview',c.server_now,31*86400000).kind).toBe('due');expect(JSON.stringify(c)).toBe(before);});
 it('14 notices retain delivery OFF and unique event ids',()=>{const n=previewNotices(key,sample('daily').server_now,0);expect(n).toHaveLength(14);expect(new Set(n.map(x=>x.id)).size).toBe(14);expect(n.every(x=>!x.delivery_authorized)).toBe(true);});
 it('expired notices disappear',()=>expect(previewNotices(key,sample('daily').server_now,120000)).toEqual([]));
 it('other account sees no notices',()=>expect(previewNotices('different',sample('daily').server_now,0)).toEqual([]));
 it('unknown optional fields remain strict-schema errors',()=>expect(()=>validateFinancialContract({...sample('daily'),utr:'invented'},key)).toThrow());
 it('native harness is staged only, never a notification sender',()=>{const s=readFileSync('docs/smart-payout-2-candidate/phase4/native/SmartPayoutSyntheticAlertPlugin.java','utf8');expect(s).toContain('AUDIOFOCUS_GAIN_TRANSIENT');expect(s).toContain('app.didisnow.worker.smartpayoutcandidate');expect(s).not.toContain('NotificationManager');expect(s).not.toContain('FirebaseMessaging');expect(s).toContain('handleOnPause() { stop(); }');});
});
