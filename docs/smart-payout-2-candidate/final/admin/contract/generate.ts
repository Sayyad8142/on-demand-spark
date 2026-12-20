import { readFileSync, writeFileSync } from 'node:fs';
import { validateFinancialContract } from '../../../src/lib/smartPayoutPhase2';
const source=JSON.parse(readFileSync('docs/smart-payout-phase2-20261220/contract/fixtures.json','utf8'));
const dir=new URL('./closure-fixtures/',import.meta.url);
const uuid=(n:number)=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const base=(name:string)=>structuredClone(source[name]);
const book=(n:number,status='pending')=>({id:uuid(n*10),obligation_id:uuid(n*10+1),ordinal:n,completed_at:'2026-12-19T10:00:00Z',earnings_paise:17900,plan:n<=3?'upi_instant':n<=10?'upi_daily':'upi_weekly',settlement_route:n<=3?'upi_instant':n<=10?'upi_daily':'upi_weekly',status,next_processing_at:null,approved_retry_at:null});
const pay=(n:number,bs:any[],status='prepared',method='upi')=>({id:uuid(n),amount_paise:bs.reduce((s,b)=>s+b.earnings_paise,0),at:'2026-12-19T11:00:00Z',method,status,membership:bs.map(b=>({booking_id:b.id,obligation_id:b.obligation_id,amount_paise:b.earnings_paise,active:true})),next_processing_at:null,approved_retry_at:null});
const schedule='2026-12-26T14:30:00Z';
const fixtures:Record<string,any>={};
// Only newly labelled specifications are active. Existing 37 inputs are never mutated.
const combined=base('future-approved-scheduled-spec-only');Object.assign(combined,{revision:'closure-saturday-1',eligible_completed_bookings:11,instant_opportunities_remaining:0,bookings_before_weekly:0,plan:'upi_weekly',next_processing_at:schedule});
combined.bookings=[book(10),book(11)];combined.bookings.forEach(b=>b.next_processing_at=schedule);
combined.payments=[pay(900,combined.bookings)];combined.payments[0].next_processing_at=schedule;
combined.summary.pending_paise=35800;combined.summary.recorded_total_paise=35800;combined.booking_page={next_cursor:null,total_records:2};combined.payment_page={next_cursor:null,total_records:1};
fixtures['mixed-daily-weekly-saturday-payment']=combined;
const bankSchedule='2026-12-20T14:30:00Z';
const upgrade=base('bank-upgrade-original-classification');Object.assign(upgrade,{feature_authorized:true,revision:'closure-upgrade-1',eligible_completed_bookings:13,instant_opportunities_remaining:0,bookings_before_weekly:0,payment_status:'processing',next_processing_at:null,reason_code:'original_outcome_unknown'});
upgrade.bookings=[book(11),book(12,'processing'),book(13,'processing')];upgrade.bookings[0].settlement_route='bank_daily';upgrade.bookings[0].next_processing_at=bankSchedule;
upgrade.payments=[pay(910,[upgrade.bookings[0]],'prepared','cashfree_neft'),pay(909,[upgrade.bookings[1]],'processing'),pay(908,[upgrade.bookings[2]],'unknown')];upgrade.payments[0].next_processing_at=bankSchedule;
upgrade.summary.pending_paise=17900;upgrade.summary.processing_paise=35800;upgrade.summary.recorded_total_paise=53700;
upgrade.booking_page={next_cursor:null,total_records:3};upgrade.payment_page={next_cursor:null,total_records:3};
fixtures['bank-upgrade-weekly-original-daily-route-scheduled-spec-only']=upgrade;
// Coherent replacement pagination family. Original illustrative 100/20 sample remains unchanged.
const first=base('payment-paid');first.revision='closure-pagination-1';first.bookings=[book(3,'paid')];const all=[book(3,'paid'),book(2,'paid'),book(1,'paid')];
first.payments=[pay(800,[all[0]],'paid')];first.summary.paid_paise=53700;first.summary.recorded_total_paise=53700;first.actual_successful_payout_count=2;
first.booking_page={next_cursor:'3',total_records:3};first.payment_page={next_cursor:uuid(800),total_records:2};
fixtures['paginated-membership-off-booking-page-page-1']=first;
const bp=structuredClone(first);bp.bookings=all.slice(1);bp.payments=[pay(799,all.slice(1),'paid')];bp.booking_page.next_cursor=null;bp.payment_page.next_cursor=null;
fixtures['paginated-membership-off-booking-page-bookings-page-2']=bp;
const pp=structuredClone(first);pp.bookings=all.slice(1);pp.payments=[pay(799,all.slice(1),'paid')];pp.payment_page.next_cursor=null;pp.booking_page.next_cursor=null;
fixtures['paginated-membership-off-booking-page-payments-page-2']=pp;
const changed=structuredClone(bp);changed.revision='closure-pagination-2';fixtures['changed-revision-pagination-rejection']=changed;
const switched=structuredClone(first);switched.account_key='synthetic_other_session_key_00000000';fixtures['account-switching']=switched;
fixtures['expired-response']=structuredClone(first);
for(const [name,c] of Object.entries(fixtures)){validateFinancialContract(c,c.account_key);writeFileSync(new URL(name+'.json',dir),JSON.stringify(c,null,2)+'\n');}
writeFileSync(new URL('fixtures.json',dir),JSON.stringify(fixtures,null,2)+'\n');
writeFileSync(new URL('context.json',dir),JSON.stringify({synthetic_only:true,hosted_activation:false,expired_response_elapsed_ms:120000,expected_account_key:first.account_key,pagination:{first:'paginated-membership-off-booking-page-page-1',continuation_request:{p_booking_cursor:3,p_payment_cursor:uuid(800),p_revision:first.revision,p_limit:2},continuation_files_are_alternatives:true},consolidation_permission:'fictional specification only; owner approval still required',destinations:{[uuid(910)]:'synthetic-bank-version-1',[uuid(909)]:'synthetic-original-upi-version-1',[uuid(908)]:'synthetic-original-upi-version-1'},unknown_destination_rerouted:false},null,2)+'\n');
console.log(Object.keys(fixtures).length+' authoritative closure fixtures generated without hosted calls');
