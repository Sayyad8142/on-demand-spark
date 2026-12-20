import active from '../../docs/smart-payout-2-candidate/phase4/admin/active-synthetic/fixtures.json';
import context from '../../docs/smart-payout-2-candidate/phase4/admin/active-synthetic/preview-context.json';
import { adaptAdminSmartContract, mergeAdminSmartPages } from './smartPayoutAdmin';
import fixtures from '../../docs/smart-payout-2-candidate/phase3/admin/phase2/contract/fixtures.json';
import { smartPayoutDisplay, SmartContractSession, type ContractResult, type AdminSmartContract } from './smartPayoutAdmin';
import type { SmartPayout } from './smartPayout';
/** Exact, unchanged Admin-authored inputs, including labelled future active specifications. */
export const adminFixtures=fixtures;
export const activeAdminFixtures=active;
export const adminPreviewContext=context;
export const scenarios=[...Object.keys(fixtures),...Object.keys(active).map(n=>'active:'+n),'contract-missing','contract-expired','contract-incompatible'] as string[];
export type Scenario=string;
const aliases:Record<string,string>={instant:'completed-1',daily:'completed-4',weekly:'completed-11',bank:'bank-first-booking',missing:'no-method',checking:'bank-review-upi-preserved',review:'held',manual:'manually_settled',failed:'payment-failed',approval_pending:'payment-pending_approval',pagination:'paginated-membership-off-booking-page'};
export function fixtureName(name:string){return aliases[name]??name.replace(/^stage-/,'completed-');}
export function buildAdminFixture(name:Scenario):AdminSmartContract {
 const f=name.startsWith('active:')?active[name.slice(7) as keyof typeof active]:fixtures[fixtureName(name) as keyof typeof fixtures];if(!f)throw new Error('missing_admin_fixture');return structuredClone(f) as AdminSmartContract;
}
export type PreviewResult=ContractResult|{kind:'preview';data:SmartPayout;raw:AdminSmartContract;fixtureElapsedMs:number};
const clocks=new Map<string,number>();
const sessions=new Map<string,SmartContractSession>();
export async function readSmartContractFixture(scenario:Scenario,session:string,failure=false,monotonicNow=performance.now(),page='first'):Promise<PreviewResult> {
 await Promise.resolve();if(failure)throw new Error('simulated_network_failure');
 if(scenario==='contract-missing')return {kind:'fallback',reason:'missing'};
 if(scenario==='contract-incompatible')return {kind:'fallback',reason:'incompatible'};
 if(scenario==='contract-expired')return {kind:'fallback',reason:'expired'};
 const key=`${session}:${scenario}`;if(!clocks.has(key))clocks.set(key,monotonicNow);
 try {
 let raw=buildAdminFixture(scenario);
 if(scenario==='active:page_one'&&page!=='first') raw=mergeAdminSmartPages(raw,buildAdminFixture(page==='changed'?'active:page_changed_revision':'active:page_same_revision'),raw.account_key,Math.max(0,monotonicNow-clocks.get(key)!));
 if(!sessions.has(session)){const boundary=new SmartContractSession();boundary.begin(session);sessions.set(session,boundary);}
 const elapsed=Math.max(0,monotonicNow-clocks.get(key)!)+(scenario==='active:expired_response'?context.expired_response.elapsed_ms:0);
  if(scenario==='active:account_switched')return {kind:'fallback',reason:'account_mismatch'};
  const a=sessions.get(session)!.read(raw,session,elapsed);
  if(scenario.startsWith('active:')) { const checked=adaptAdminSmartContract(a,a.account_key,elapsed);if(checked.kind==='fallback')return checked; }
  // Read-only visualization of unchanged OFF data is allowed only by the separate preview entrypoint.
  return {kind:'preview',data:smartPayoutDisplay(a),raw:a,fixtureElapsedMs:Math.max(0,monotonicNow-clocks.get(key)!)};
 }catch(e){return {kind:'fallback',reason:e instanceof Error&&e.message==='expired'?'expired':'incompatible'};}
}
export async function readSmartFixture(scenario:Scenario,session:string,failure=false,monotonicNow=performance.now()):Promise<SmartPayout>{const r=await readSmartContractFixture(scenario,session,failure,monotonicNow);if(r.kind==='fallback')throw new Error(r.reason);return r.data;}
