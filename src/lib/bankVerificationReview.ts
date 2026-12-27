import type { BankVerificationTransport, VerificationAction } from './bankVerification';
/** Synthetic Admin-compatible replies only. No real payment, bank registration, auth or device token. */
export const REVIEW_ACCOUNT = '00000000-0000-4000-8000-000000000001';
export const REVIEW_SESSION = '00000000-0000-4000-8000-000000000002';
export const reviewScenarios = ['pending','awaiting_confirmation','review_required','unknown','failed','retry_safe','applied','disabled','lost_response','ready'] as const;
export type ReviewScenario = typeof reviewScenarios[number];
export function syntheticBankSession(state = 'pending') {
 return { session_id: REVIEW_SESSION, worker_id: REVIEW_ACCOUNT, method:'razorpayx_reverse_penny_drop', state, restricts_work:false, account_number_masked: 'XXXX7890', account_holder_name:'Synthetic Worker', bank_name:'Synthetic Bank', ifsc:'TEST0000001', refund_status:'unknown', payment_status:'unknown', intent_expires_at:new Date(Date.now()+600000).toISOString(), intent_expired:false, upi_intent:null };
}
export function makeBankReviewTransport(scenario: ReviewScenario, audit: VerificationAction[] = []): BankVerificationTransport {
 let session: Record<string,unknown> | null = ['pending','disabled','lost_response'].includes(scenario) ? null : syntheticBankSession(scenario==='retry_safe' ? 'failed' : scenario==='ready' ? 'applied' : scenario);
 if (scenario==='retry_safe') session!.refund_status='confirmed_no_payment';
 return {
  async invoke(body) {
   audit.push(body);
   if(scenario==='disabled') return {error:{code:'feature_disabled'}};
   if(body.action==='current') return session ?? {session:null};
   if(body.action==='create' || body.action==='retry') {
    session=syntheticBankSession('pending');
    if(scenario==='lost_response') throw new Error('synthetic_lost_response');
    return session;
   }
   if(body.action==='status') { if(session?.state==='pending') session={...session,state:'awaiting_confirmation'};return session??{error:{code:'not_found'}}; }
   if(body.action==='confirm') {session={...session,state:session?.state==='review_required'?'review_required':'applied'};return session;}
   return {error:{code:'verification_unavailable'}};
  },
  async readiness() {return {ready:scenario==='ready', restricts_work:false, held_earnings_paise:123450, verification:scenario==='ready'?'verified':'pending',beneficiary_status:scenario==='ready'?'ready':'pending',hdfc_state:scenario==='ready'?'active':'approval_pending',reasons:scenario==='ready'?[]:['verification_pending','razorpayx_beneficiary_pending','hdfc_activation_pending','razorpayx_execution_disabled']};},
 };
}
