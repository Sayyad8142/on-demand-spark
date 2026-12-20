import active from '../../docs/smart-payout-2-candidate/phase4/admin/active-synthetic/fixtures.json';
import context from '../../docs/smart-payout-2-candidate/phase4/admin/active-synthetic/preview-context.json';
import closure from '../../docs/smart-payout-2-candidate/final/admin/contract/closure-fixtures/fixtures.json';
import closureContext from '../../docs/smart-payout-2-candidate/final/admin/contract/closure-fixtures/context.json';
import products from '../../docs/smart-payout-2-candidate/final/admin/contract/negotiated-product.fixtures.json';
import { capability, negotiatedFinancialSchema, validateNegotiatedFinancial, type ProductFields } from './smartPayoutContract/productCapabilities';
import { adaptAdminSmartContract, mergeAdminSmartPages, smartPayoutDisplay, SmartContractSession, type ContractResult, type AdminSmartContract } from './smartPayoutAdmin';
import fixtures from '../../docs/smart-payout-2-candidate/phase3/admin/phase2/contract/fixtures.json';
import type { SmartPayout } from './smartPayout';
/** Exact Admin-authored inputs: no flag, timestamp or membership rewriting. */
export const adminFixtures=fixtures;
export const activeAdminFixtures=active;
export const closureAdminFixtures=closure;
export const productAdminFixtures=products.fixtures;
export const adminPreviewContext=context;
export const adminClosureContext=closureContext;
export const scenarios=[...Object.keys(fixtures),...Object.keys(active).map(n=>'active:'+n),...Object.keys(closure).map(n=>'closure:'+n),...Object.keys(products.fixtures).map(n=>'product:'+n),'contract-missing','contract-expired','contract-incompatible'] as string[];
export type Scenario=string;
const aliases:Record<string,string>={instant:'completed-1',daily:'completed-4',weekly:'completed-11',bank:'bank-first-booking',missing:'no-method',checking:'bank-review-upi-preserved',review:'held',manual:'manually_settled',failed:'payment-failed',approval_pending:'payment-pending_approval',pagination:'paginated-membership-off-booking-page'};
export function fixtureName(name:string){return aliases[name]??name.replace(/^stage-/,'completed-');}
export function buildAdminFixture(name:Scenario):AdminSmartContract {
 const f=name.startsWith('active:')?active[name.slice(7) as keyof typeof active]:name.startsWith('closure:')?closure[name.slice(8) as keyof typeof closure]:fixtures[fixtureName(name) as keyof typeof fixtures];if(!f)throw new Error('missing_admin_fixture');return structuredClone(f) as AdminSmartContract;
}
export type PreviewResult=ContractResult|{kind:'preview';data:SmartPayout;raw:AdminSmartContract;fixtureElapsedMs:number;products?:ProductFields};
const clocks=new Map<string,number>();
const sessions=new Map<string,SmartContractSession>();
export const closureFirst='closure:paginated-membership-off-booking-page-page-1';
export async function readSmartContractFixture(scenario:Scenario,session:string,failure=false,monotonicNow=performance.now(),page='first'):Promise<PreviewResult> {
 await Promise.resolve();if(failure)throw new Error('simulated_network_failure');
 if(scenario==='contract-missing')return {kind:'fallback',reason:'missing'};
 if(scenario==='contract-incompatible')return {kind:'fallback',reason:'incompatible'};
 if(scenario==='contract-expired')return {kind:'fallback',reason:'expired'};
 const key=`${session}:${scenario}`;if(!clocks.has(key))clocks.set(key,monotonicNow);
 const fixtureElapsedMs=Math.max(0,monotonicNow-clocks.get(key)!);
 try {
 let raw:AdminSmartContract;let productFields:ProductFields|undefined;
 if(scenario.startsWith('product:')){
  const input=productAdminFixtures[scenario.slice(8) as keyof typeof productAdminFixtures];if(!input)throw new Error('missing_admin_fixture');
  const negotiated=negotiatedFinancialSchema.parse(validateNegotiatedFinancial(structuredClone(input),input.account_key,[capability]));
  const {capabilities:_,product_fields,...base}=negotiated;raw=base;productFields=product_fields;
 }else raw=buildAdminFixture(scenario);
 if(scenario==='active:page_one'&&page!=='first')raw=mergeAdminSmartPages(raw,buildAdminFixture(page==='changed'?'active:page_changed_revision':'active:page_same_revision'),raw.account_key,fixtureElapsedMs);
 if(scenario===closureFirst&&page!=='first'){
  // Both continuation aliases contain the same combined response. Choose exactly ONE.
  const name=page==='changed'?'changed-revision-pagination-rejection':page==='payments'?'paginated-membership-off-booking-page-payments-page-2':'paginated-membership-off-booking-page-bookings-page-2';
  raw=mergeAdminSmartPages(raw,buildAdminFixture('closure:'+name),raw.account_key,fixtureElapsedMs);
 }
 if(!sessions.has(session)){const boundary=new SmartContractSession();boundary.begin(session);sessions.set(session,boundary);}
 const expired=scenario==='active:expired_response'?context.expired_response.elapsed_ms:scenario==='closure:expired-response'?closureContext.expired_response_elapsed_ms:0;
 const elapsed=fixtureElapsedMs+expired;
 if(scenario==='active:account_switched'||scenario==='closure:account-switching')return {kind:'fallback',reason:'account_mismatch'};
 const a=sessions.get(session)!.read(raw,session,elapsed);
 if(scenario.startsWith('active:')) {const checked=adaptAdminSmartContract(a,a.account_key,elapsed);if(checked.kind==='fallback')return checked;}
 // OFF contracts remain OFF. Read-only OFF visualization exists only in this labelled isolated preview.
 const data=smartPayoutDisplay(a);
 if(productFields)for(const p of data.payments)p.reference=productFields.references.find(r=>r.payment_id===p.id)?.value??null;
 return {kind:'preview',data,raw:a,fixtureElapsedMs,products:productFields};
 }catch(e){return {kind:'fallback',reason:e instanceof Error&&e.message==='expired'?'expired':'incompatible'};}
}
export async function readSmartFixture(scenario:Scenario,session:string,failure=false,monotonicNow=performance.now()):Promise<SmartPayout>{const r=await readSmartContractFixture(scenario,session,failure,monotonicNow);if(r.kind==='fallback')throw new Error(r.reason);return r.data;}
