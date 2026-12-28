import {describe,it,expect} from 'vitest';
import {readFileSync} from 'node:fs';
import {parseCashfreeLifetimeOverview} from '../cashfreeLifetimeContract';
import {parseCashfreeNeftPolicy} from '../cashfreeNeftPolicy';
import {finalPolicyFixture} from './cashfreeNeftFixture';
const overview=(e:ReturnType<typeof finalPolicyFixture>)=>({...e,balances:e.worker.balances,historical:{owner_settled_protected:911,reconciliation_required:7681},cohorts:{new:1,grandfathered:0,without_bank:0,submitted_bank:1,first_five:1,daily:0},next_cycle_at:e.worker.next_cycle_at,cashfree_balance:null,workers:[e.worker],worker_count:1,offset:0,limit:50});
describe('Admin c9958e80 exact contract parity',()=>{
 it('preserves the byte-identical Admin validator',()=>{expect(readFileSync('src/lib/cashfreeLifetimeContract.ts','utf8')).toBe(readFileSync('docs/final-cashfree-neft-2026-12-28/ADMIN-CONTRACT-c9958e80.ts','utf8'));});
 it('Worker and Admin validate the same disjoint totals without mixing protected history',()=>{const e=finalPolicyFixture();const a=parseCashfreeLifetimeOverview(overview(e));const w=parseCashfreeNeftPolicy(e);expect(w?.balances_inr).toEqual(a?.workers[0].balances);expect(w?.balances_inr.total_unpaid).toBe(375);expect(a?.historical).toEqual({owner_settled_protected:911,reconciliation_required:7681});});
 it('both refuse inconsistent restricted balances',()=>{const e=finalPolicyFixture();e.worker.balances.restricted=100;expect(parseCashfreeLifetimeOverview(overview(e))).toBeNull();expect(parseCashfreeNeftPolicy(e)).toBeNull();});
 it('both preserve null grandfathered progression rather than grant five opportunities',()=>{const e=finalPolicyFixture({cohort:'existing'});expect(parseCashfreeLifetimeOverview(overview(e))?.workers[0].first_five_completed).toBeNull();expect(parseCashfreeNeftPolicy(e)?.cohort).toBe('existing');expect(parseCashfreeNeftPolicy(e)?.remaining_first_five_opportunities).toBe(0);});
});
