import { adaptAdminSmartContract, type AdminSmartContract, type ContractResult } from './smartPayoutAdmin';
import type { SmartPayout } from './smartPayout';
/** Worker-authored proposed additive fixtures. NOT Admin-approved, live data or an API. */
export const scenarios = ['instant','daily','weekly','bank','missing','checking','processing','review','failed','returned','held','manual','approval_pending','delayed','grace','combined','mixed','historical','stage-0','stage-1','stage-2','stage-3','stage-4','stage-9','stage-10','stage-11','contract-missing','contract-inactive','contract-expired','contract-incompatible','pagination'] as const;
export type Scenario = typeof scenarios[number];
const clocks = new Map<string,number>();
// Explicit server-fixture boundary answers, never used to choose a live worker's eligibility.
const boundary = {
 'stage-0':[0,'instant_upi',3,7], 'stage-1':[1,'instant_upi',2,7], 'stage-2':[2,'instant_upi',1,7],
 'stage-3':[3,'daily_upi',0,7], 'stage-4':[4,'daily_upi',0,6], 'stage-9':[9,'daily_upi',0,1],
 'stage-10':[10,'weekly_upi',0,0], 'stage-11':[11,'weekly_upi',0,0],
} as const;
export function buildAdminFixture(scenario:Scenario, account:string, elapsed=0):AdminSmartContract {
  const seed = boundary[scenario as keyof typeof boundary] ?? (scenario==='instant'?[1,'instant_upi',2,7]:scenario==='daily'?[5,'daily_upi',0,5]:[11,'weekly_upi',0,0]);
  const bank=scenario==='bank'||scenario==='grace'; const none=scenario==='missing';
  const server=Date.parse('2026-12-20T10:00:00+05:30')+elapsed;
  const daily='2026-12-20T20:00:00+05:30', weekly='2026-12-26T20:00:00+05:30';
  const plan:AdminSmartContract['current_payout_plan']=bank?'daily_bank':none?'payment_details_required':seed[1] as AdminSmartContract['current_payout_plan'];
  let status:AdminSmartContract['payment_status']=scenario==='manual'?'settled_offline':['processing','review','failed','held','approval_pending','delayed'].includes(scenario)?scenario as AdminSmartContract['payment_status']:scenario==='returned'?'reversed':none?'held':'queued';
  const scheduled = status==='queued';
  const currentDue=plan==='daily_bank'||plan==='daily_upi'?daily:plan==='weekly_upi'?weekly:null;
  const mixed=['mixed','weekly','historical','combined','checking','pagination'].includes(scenario);
  const obligations:AdminSmartContract['settlement_obligations']=scheduled&&!none ? [
    ...(mixed?[{id:'DEMO-DAILY',classification:'daily_upi' as const,amount_paise:24000,payout_status:'queued' as const,eligible:true,expected_processing_at:daily}]:[]),
    ...(currentDue?[{id:'DEMO-CURRENT',classification:plan,amount_paise:24000,payout_status:'queued' as const,eligible:true,expected_processing_at:currentDue}]:[]),
  ]:[];
  if(scenario==='combined') obligations.forEach(o=>o.expected_processing_at=weekly);
  for(const o of obligations) if(o.expected_processing_at&&server>=Date.parse(o.expected_processing_at)) {o.payout_status='processing';o.expected_processing_at=null;}
  if(obligations.length&&obligations.every(o=>o.payout_status==='processing')) status='processing';
  if (scenario==='combined') { status='paid'; obligations.forEach(o=>{o.payout_status='paid';o.eligible=false;o.expected_processing_at=null;}); }
  const next=obligations.filter(o=>o.eligible&&o.payout_status==='queued'&&o.expected_processing_at).map(o=>o.expected_processing_at!).sort((a,b)=>Date.parse(a)-Date.parse(b))[0]??null;
  const bookingPlan:AdminSmartContract['current_payout_plan']=plan==='payment_details_required'?'weekly_upi':plan;
  const bookings:AdminSmartContract['booking_earnings']=[{booking_id:'DEMO-101',ordinal:10,completed_at:'2026-12-19T17:10:00+05:30',amount_paise:24000,classification:'daily_upi',expected_processing_at:scheduled?daily:null,payout_status:status,hold_reason:null},{booking_id:'DEMO-102',ordinal:11,completed_at:'2026-12-19T18:30:00+05:30',amount_paise:24000,classification:bookingPlan,expected_processing_at:scheduled?currentDue:null,payout_status:status,hold_reason:null}];
  if(scenario==='stage-3') { bookings[0].ordinal=2;bookings[0].classification='instant_upi';bookings[1].ordinal=3;bookings[1].classification='instant_upi'; }
  if(scenario==='stage-10') {bookings[0].ordinal=9;bookings[1].ordinal=10;bookings[1].classification='daily_upi';}
  if(scenario==='historical') {bookings[0].completed_at='2025-11-10T17:10:00+05:30';bookings[0].classification='instant_upi';bookings[0].payout_status='failed';}
  if(scenario==='combined') {bookings[0].expected_processing_at=weekly;bookings[1].expected_processing_at=weekly;}
  if (!bank && !none && seed[0] < 3) {
    bookings[0].ordinal=1;bookings[0].classification='instant_upi';bookings[0].expected_processing_at=null;
    bookings[1].ordinal=2;bookings[1].classification='instant_upi';bookings[1].expected_processing_at=null;
    bookings.splice(seed[0]);
  } else if (plan==='daily_upi' && scenario!=='stage-3') {
    bookings[0].ordinal=seed[0]-1;bookings[1].ordinal=seed[0];bookings[1].classification='daily_upi';
  }
  const paymentStatus=scenario==='combined'?'paid':status==='queued'?'prepared':status;
  const payments:AdminSmartContract['payment_history']=bookings.length?[{id:'DEMO-PAY-1',amount_paise:bookings.length*24000,status:paymentStatus,method:scenario==='manual'?'manual':bank?'cashfree_neft':'upi',created_at:'2026-12-19T20:00:00+05:30',cycle_at:scenario==='combined'?weekly:daily,provider_reference:'DEMO-REFERENCE-NOT-A-TRANSFER',utr:null,included_bookings:bookings.map(b=>({booking_id:b.booking_id,amount_paise:b.amount_paise,classification:b.classification}))}]:[];
  // Failed historical attempts can share membership with a later successful transfer, not another active allocation.
  if(scenario==='returned') payments.push({...payments[0],id:'DEMO-PAY-RECOVERY',status:'paid'});
  const bankReady=bank;
  const notices=['advance','first','last','daily_entered','approaching_weekly','weekly_entered','soon','bank_activated','grace_reminder','approval_pending','processing','paid','failed','returned'] as const;
  return {
    policy_version:'smart_booking_v2',contract_version:'worker-smart-payout-v2.1',worker_id:account,revision:`${scenario}-snapshot-1`,server_timestamp:new Date(server).toISOString(),response_expires_at:new Date(server+300000).toISOString(),feature_active:true,upi_active:false,upi_collection_authorized:false,
    payment_method:bank?'bank':none?'none':'upi',current_payout_plan:plan,lifetime_eligible_booking_count:seed[0],history_certified:true,instant_booking_opportunities_used:3-seed[2],instant_booking_opportunities_remaining:seed[2],daily_stage_booking_opportunities_remaining:seed[3],actual_successful_payout_count:scenario==='historical'?0:1,pending_payment_count:paymentStatus==='prepared'?1:0,
    earnings_by_settlement_classification:{daily_upi:24000,weekly_upi:24000},financial_summary:{pending_paise:status==='queued'?48000:0,processing_paise:status==='processing'?48000:0,paid_paise:scenario==='combined'?48000:seed[0]===0?0:32000,held_paise:none||status==='held'||status==='review'?48000:0},payment_status:status,next_processing_timestamp:next,
    bank_status:{ocr_scanned:bankReady,format_validated:bankReady,document_submitted:scenario==='bank'||scenario==='checking',document_accepted:scenario==='bank',ownership_accepted:bankReady,beneficiary_registered:bankReady,bank_eligible:bankReady,review_pending:scenario==='checking',correction_required:false},upi_status:bank||none?'inactive':'accepted',worker_action_required:none?'submit_payment_details':scenario==='grace'?'submit_passbook':null,hold_reason:none?'payment_details_required':status==='held'?'under_review':null,message_key:'payout.smart_v2.preview_only',
    passbook_grace:{approved:scenario==='grace',deadline:scenario==='grace'?'2027-01-19T10:00:00+05:30':null},settlement_obligations:obligations,booking_earnings:bookings,payment_history:payments,pagination:{bookings:{next_cursor:null},payments:{next_cursor:null}},notification_events:notices.map((key,i)=>({event_id:`DEMO-NOTICE-${i}`,message_key:key,remaining:key==='last'?1:2,occurred_at:'2026-12-20T10:00:00+05:30'})),
  };
}
export async function readSmartContractFixture(scenario:Scenario,account:string,failure=false,monotonicNow=performance.now(),page=0):Promise<ContractResult> {
  await Promise.resolve(); if(failure) throw new Error('simulated_network_failure');
  const key=`${account}:${scenario}`;if(!clocks.has(key)) clocks.set(key,monotonicNow);
  const raw=buildAdminFixture(scenario,account,Math.max(0,monotonicNow-clocks.get(key)!));
  if(scenario==='contract-missing') return adaptAdminSmartContract(null,account);
  if(scenario==='contract-inactive') raw.feature_active=false;
  if(scenario==='contract-expired') raw.response_expires_at=raw.server_timestamp;
  if(scenario==='contract-incompatible') return adaptAdminSmartContract({...raw,contract_version:'unknown'},account);
  if(scenario==='pagination'&&page===0) {raw.booking_earnings=raw.booking_earnings.slice(0,1);raw.payment_history=[];raw.pagination={bookings:{next_cursor:'DEMO-PAGE-2'},payments:{next_cursor:'DEMO-PAGE-2'}};}
  return adaptAdminSmartContract(raw,account);
}
export async function readSmartFixture(scenario:Scenario,account:string,failure=false,monotonicNow=performance.now()):Promise<SmartPayout> {
  const result=await readSmartContractFixture(scenario,account,failure,monotonicNow);if(result.kind!=='ready') throw new Error(result.reason);return result.data;
}
