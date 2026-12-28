import {z} from 'zod';
import {cashfreeLifetimeOverviewSchema,CASHFREE_LIFETIME_POLICY} from './cashfreeLifetimeContract';
/** Byte-identical Admin c9958e80 policy/worker schemas; only display projection below. */
export const CASHFREE_NEFT_POLICY=CASHFREE_LIFETIME_POLICY;
export const cashfreeNeftPolicySchema=z.object({
 contract_version:z.literal(1),generated_at:z.string().datetime({offset:true}),
 policy:cashfreeLifetimeOverviewSchema.shape.policy,
 worker:cashfreeLifetimeOverviewSchema.shape.workers.element,
 simulated:z.literal(false).optional(),sandbox:z.literal(false).optional(),
}).superRefine((v,ctx)=>{if(v.worker.execution_ready&&!v.policy.issuance_enabled)ctx.addIssue({code:'custom',message:'issuance_not_active'});});
export interface CashfreeNeftPolicy {
 policy_identifier:string;policy_version:number;active:boolean;cohort:'new'|'existing';activation_timestamp:string|null;
 active_provider:'cashfree';active_transfer_method:'NEFT';lifetime_eligible_completed_bookings:number;
 first_five_completed:number;remaining_first_five_opportunities:number;
 current_payout_classification:'immediate'|'daily'|'held'|'grandfathered'|null;
 next_booking_payout_classification:'immediate'|'daily'|'grandfathered';
 bank_submission_status:'not_added'|'submitted_unverified'|'invalid_details'|'payout_restricted';
 masked_account_number:string|null;execution_ready:boolean;restriction_reason:string|null;
 balances_inr:{on_hold:number;pending_immediate:number;pending_daily:number;processing:number;failed_unpaid:number;restricted:number;paid:number;total_unpaid:number};
 next_eligible_payout_cycle:string|null;
 last_confirmed_payout:{paid_at:string;provider_reference:string|null;utr:string|null}|null;
}
/** No client progression, cohort assignment, eligibility or financial writes. */
export function parseCashfreeNeftPolicy(raw:unknown):CashfreeNeftPolicy|null{
 const parsed=cashfreeNeftPolicySchema.safeParse(raw);if(!parsed.success)return null;
 const {policy:p,worker:w}=parsed.data;
 return {policy_identifier:p.identifier,policy_version:p.version,active:p.issuance_enabled,cohort:w.cohort==='new'?'new':'existing',activation_timestamp:p.activated_at,
 active_provider:p.provider,active_transfer_method:'NEFT',lifetime_eligible_completed_bookings:w.lifetime_completed_count,
 first_five_completed:w.first_five_completed??0,remaining_first_five_opportunities:w.remaining_first_five??0,
 current_payout_classification:w.current_classification,next_booking_payout_classification:w.next_booking_classification,
 bank_submission_status:w.bank_status==='invalid'?'invalid_details':w.bank_status==='restricted'?'payout_restricted':w.bank_status,
 masked_account_number:w.masked_account_number,execution_ready:w.execution_ready,restriction_reason:w.restriction_reason,
 balances_inr:{on_hold:w.balances.on_hold,pending_immediate:w.balances.pending_immediate,pending_daily:w.balances.pending_daily,processing:w.balances.processing,failed_unpaid:w.balances.failed_unpaid,restricted:w.balances.restricted,paid:w.balances.paid,total_unpaid:w.balances.total_unpaid},next_eligible_payout_cycle:w.next_cycle_at,
 last_confirmed_payout:w.last_confirmed_payout_at?{paid_at:w.last_confirmed_payout_at,provider_reference:w.provider_reference,utr:w.utr}:null};
}
