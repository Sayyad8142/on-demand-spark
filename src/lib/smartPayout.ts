/** Display-only view model, never a response contract or financial authority. */
export const SMART_PAYOUT_CANDIDATE = import.meta.env.MODE === 'smart-payout-candidate';
export const plans = ['upi_instant', 'upi_daily', 'upi_weekly', 'bank_daily', 'unavailable'] as const;
export const statuses = ['scheduled', 'processing', 'paid', 'held', 'review', 'failed', 'returned', 'manually_settled', 'approval_pending', 'delayed', 'unknown', 'reconciliation_pending', 'cancelled_unsent'] as const;
export type SmartPlan = typeof plans[number];
export type SmartStatus = typeof statuses[number];
export type SmartPayout = {
 account_key:string; revision:string; server_now:string; valid_until:string;
 method:'upi'|'bank'|'none'; plan:SmartPlan; eligible_completed_bookings:number|null; instant_opportunities_remaining:number|null; bookings_before_weekly:number|null;
 bank_status:'not_added'|'checking'|'accepted'|'correction'; passbook_status:'missing'|'checking'|'accepted'|'correction'; bank_daily_eligible:boolean;
 upi_collection_authorized:boolean; upi_status:'inactive'|'checking'|'accepted'|'correction'; feature_authorized:boolean; upi_execution_authorized:boolean;
 payment_status:SmartStatus; pending_paise:number; processing_paise:number; paid_paise:number; held_paise:number;
 returned_paise:number; manually_settled_paise:number; reconciliation_pending_paise:number; recorded_total_paise:number;
 next_processing_at:string|null; approved_retry_at:string|null;
 bookings:{id:string;obligation_id:string;completed_at:string;earnings_paise:number;plan:SmartPlan;settlement_route:SmartPlan;status:SmartStatus;next_processing_at:string|null;approved_retry_at:string|null}[];
 payments:{id:string;amount_paise:number;at:string;method:'upi'|'cashfree_neft'|'manual';plan:SmartPlan;status:SmartStatus;reference:string|null;booking_ids:string[];included_bookings:{id:string;obligation_id:string;amount_paise:number;plan:SmartPlan|null;active:boolean}[]}[];
 obligations:{id:string;plan:SmartPlan;original_plan:SmartPlan;amount_paise:number;status:SmartStatus;eligible:boolean;next_processing_at:string|null}[];
 worker_action:string|null;hold_reason:string|null;
 reason_code:'none'|'not_enrolled'|'history_reconciliation'|'payment_details_required'|'bank_review'|'execution_not_authorized'|'original_outcome_unknown'|'limit_review'|'owner_settled'|'provider_approval_pending';
 pagination:{bookings_next:string|null;payments_next:string|null};
};
/** Monotonic elapsed time only, anchored to the response's server lease. */
export function processingRemaining(s:SmartPayout,elapsedMs:number):{kind:'status'|'refresh'|'countdown';ms?:number} {
 if(!Number.isFinite(elapsedMs)||elapsedMs<0) return {kind:'refresh'};
 const now=Date.parse(s.server_now)+elapsedMs;
 if(now>=Date.parse(s.valid_until)) return {kind:'refresh'};
 const next=earliestSettlement(s);if(!next) return {kind:'status'};
 const ms=Date.parse(next)-now;return ms<=0?{kind:'refresh'}:{kind:'countdown',ms};
}
/** Presentation only: explicit Admin collection-only state, never a payout/work gate. */
export function temporaryUpiUnavailable(s:SmartPayout):boolean {
 return s.feature_authorized && !s.upi_execution_authorized
  && s.method==='upi' && !s.bank_daily_eligible && s.upi_status==='accepted'
  && s.reason_code==='execution_not_authorized'
  && (s.payment_status==='scheduled'||s.payment_status==='held');
}
export function progressSegments(s:SmartPayout){return Array.from({length:10},(_,i)=>({stage:i<3?'instant':'daily',filled:s.eligible_completed_bookings!==null&&i<s.eligible_completed_bookings}));}
export function validUpiSyntax(value:string){return value.length<=128&&/^[a-zA-Z0-9][a-zA-Z0-9._-]{1,63}@[a-zA-Z][a-zA-Z0-9.-]{1,63}$/.test(value);}
/** Only actionable server-approved processing timestamps, never a calendar inference. */
export function earliestSettlement(s:SmartPayout):string|null {
 if(temporaryUpiUnavailable(s)) return null;
 const times=s.obligations.filter(o=>o.eligible&&o.status==='scheduled'&&o.next_processing_at).map(o=>o.next_processing_at!);
 if(s.payment_status==='scheduled'&&s.next_processing_at) times.push(s.next_processing_at);
 return times.sort((a,b)=>Date.parse(a)-Date.parse(b))[0]??null;
}
