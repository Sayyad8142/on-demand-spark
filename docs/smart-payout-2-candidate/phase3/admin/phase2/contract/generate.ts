import { z } from 'zod';
import { sharedFinancialSchema, nextBookingPlan } from '../../../src/lib/smartPayoutPhase2';
import { writeFileSync } from 'node:fs';
const dir = new URL('./', import.meta.url);
const schema = z.toJSONSchema(sharedFinancialSchema, { target: 'draft-2020-12' });
writeFileSync(new URL('worker-v2.schema.json', dir), JSON.stringify(schema, null, 2));
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const base = (n: number, bank = false) => ({
 contract:'smart-payout-worker-v2',policy_version:'smart_booking_v2',account_key:'synthetic_session_bound_key_00000000',revision:'fixture-1',server_now:'2026-12-20T08:00:00Z',valid_until:'2026-12-20T08:02:00Z',
 feature_authorized:false,upi_collection_authorized:false,upi_execution_authorized:false,
 methods:[{method:bank?'bank':'upi',status:'accepted',masked_details:bank?'XXXX1234':'w***@bank'}],method:bank?'bank':'upi',plan:nextBookingPlan(n,bank),history_certified:true,
 eligible_completed_bookings:n,instant_opportunities_remaining:Math.max(0,3-n),bookings_before_weekly:Math.max(0,10-n),actual_successful_payout_count:0,
 bank_status:bank?'accepted':'not_added',passbook_status:bank?'accepted':'missing',bank_daily_eligible:bank,payment_status:'pending',
 summary:{pending_paise:0,processing_paise:0,paid_paise:0,held_paise:0,returned_paise:0,manually_settled_paise:0,reconciliation_pending_paise:0,recorded_total_paise:0},
 next_processing_at:null,approved_retry_at:null,action_code:'none',reason_code:'execution_not_authorized',bookings:[],payments:[],booking_page:{next_cursor:null,total_records:0},payment_page:{next_cursor:null,total_records:0},
});
const fixtures: Record<string, any> = {};
for (const n of [0,1,2,3,4,9,10,11,100]) fixtures[`completed-${n}`]=base(n);
fixtures['bank-first-booking']=base(0,true);
for (const status of ['pending','processing','paid','held','returned','manually_settled','reconciliation_pending']) {
 const c:any=base(3);c.payment_status=status;c.summary[`${status}_paise`]=17900;c.summary.recorded_total_paise=17900;
 c.bookings=[{id:uuid(1),obligation_id:uuid(2),ordinal:3,completed_at:'2026-12-19T10:00:00Z',earnings_paise:17900,plan:'upi_instant',settlement_route:'upi_instant',status,next_processing_at:null,approved_retry_at:null}];
 c.booking_page.total_records=1;fixtures[status]=c;
}
for (const status of ['prepared','pending_approval','processing','unknown','paid','failed','returned','manually_settled']) {
 const c:any=structuredClone(fixtures[status==='unknown'||status==='pending_approval'||status==='prepared'?'processing':status==='failed'?'held':status]);
 c.payments=[{id:uuid(3),amount_paise:17900,at:'2026-12-19T10:00:00Z',method:status==='manually_settled'?'manual':'upi',status,membership:[{booking_id:uuid(1),obligation_id:uuid(2),amount_paise:17900,active:true}],next_processing_at:null,approved_retry_at:null}];
 c.payment_page.total_records=1;if(status==='paid')c.actual_successful_payout_count=1;fixtures[`payment-${status}`]=c;
}
const unknown:any=base(0);unknown.history_certified=false;unknown.plan='unavailable';unknown.eligible_completed_bookings=null;unknown.instant_opportunities_remaining=null;unknown.bookings_before_weekly=null;unknown.method='none';unknown.reason_code='history_reconciliation';unknown.action_code='contact_support';fixtures['uncertified-history']=unknown;
const missing:any=base(3);missing.methods=[];missing.method='none';missing.plan='unavailable';missing.reason_code='payment_details_required';missing.action_code='add_payment_method';fixtures['no-method']=missing;
const review:any=base(3);review.methods.push({method:'bank',status:'checking',masked_details:'XXXX1234'});review.bank_status='checking';review.passbook_status='checking';fixtures['bank-review-upi-preserved']=review;
const hold:any=structuredClone(fixtures.held);hold.reason_code='owner_settled';hold.summary.held_paise=0;hold.summary.manually_settled_paise=91100;hold.summary.recorded_total_paise=91100;hold.payment_status='manually_settled';hold.bookings=[];hold.booking_page.total_records=0;fixtures['owner-protected-911']=hold;
fixtures['historical-unresolved-7681']={...structuredClone(fixtures['reconciliation_pending']),summary:{...base(0).summary,reconciliation_pending_paise:768100,recorded_total_paise:768100},bookings:[],booking_page:{next_cursor:null,total_records:0}};
const upgrade:any=structuredClone(fixtures.pending);upgrade.methods=base(3,true).methods;upgrade.method='bank';upgrade.plan='bank_daily';upgrade.bank_status='accepted';upgrade.passbook_status='accepted';upgrade.bank_daily_eligible=true;upgrade.bookings[0].settlement_route='bank_daily';fixtures['bank-upgrade-original-classification']=upgrade;
const paged:any=structuredClone(fixtures['payment-paid']);paged.bookings=[];paged.booking_page={next_cursor:'10',total_records:100};paged.payment_page={next_cursor:uuid(3),total_records:20};fixtures['paginated-membership-off-booking-page']=paged;
const cancelled:any=structuredClone(fixtures['payment-prepared']);cancelled.payments[0].status='cancelled_unsent';cancelled.payments[0].membership[0].active=false;fixtures['cancelled-unsent-original']=cancelled;
const collection:any=base(3);collection.feature_authorized=true;collection.upi_collection_authorized=true;fixtures['collection-authorized-execution-off']=collection;
const scheduled:any=structuredClone(fixtures.pending);scheduled.feature_authorized=true;scheduled.upi_collection_authorized=true;scheduled.upi_execution_authorized=true;scheduled.next_processing_at='2026-12-20T14:30:00Z';scheduled.bookings[0].next_processing_at=scheduled.next_processing_at;scheduled.reason_code='none';fixtures['future-approved-scheduled-spec-only']=scheduled;
const retry:any=structuredClone(fixtures.returned);retry.approved_retry_at='2026-12-20T14:30:00Z';retry.bookings[0].approved_retry_at=retry.approved_retry_at;fixtures['distinct-approved-retry-spec-only']=retry;
const correction:any=base(3);correction.methods.push({method:'bank',status:'correction',masked_details:'XXXX1234'});correction.bank_status='correction';correction.passbook_status='correction';fixtures['bank-correction-upi-preserved']=correction;
for (const [name,c] of Object.entries(fixtures)) {sharedFinancialSchema.parse(c);writeFileSync(new URL(`${name}.json`,dir),JSON.stringify(c,null,2));}
writeFileSync(new URL('fixtures.json',dir),JSON.stringify(fixtures,null,2));
console.log(`${Object.keys(fixtures).length} strict fixtures generated`);
