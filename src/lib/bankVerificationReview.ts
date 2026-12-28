import type { BankVerificationTransport, VerificationAction } from './bankVerification';
import {validateRequiredSignupBank} from './bankValidation';
import type {OnboardingTransport,OnboardingAction} from './workerBankOnboarding';
/** Synthetic Admin-compatible replies only. No real payment, bank registration, auth or device token. */
export const REVIEW_ACCOUNT = '00000000-0000-4000-8000-000000000001';
export const REVIEW_SESSION = '00000000-0000-4000-8000-000000000002';
export const reviewScenarios = ['pending','awaiting_confirmation','review_required','unknown','failed','retry_safe','applied','disabled','lost_response','ready','validation_failed','submission_failed'] as const;
export type ReviewScenario = typeof reviewScenarios[number];
export function syntheticBankSession(state = 'pending') {
 return { session_id: REVIEW_SESSION, worker_id: REVIEW_ACCOUNT, method:'razorpayx_reverse_penny_drop', state, restricts_work:false, account_number_masked: 'XXXX7890', account_holder_name:'Synthetic Worker', bank_name:'Synthetic Bank', ifsc:'TEST0000001', refund_status:'unknown', payment_status:'unknown', intent_expires_at:new Date(Date.now()+600000).toISOString(), intent_expired:false, upi_intent:null };
}
export function makeBankReviewTransport(scenario: ReviewScenario, audit: VerificationAction[] = [], onboarding = false): BankVerificationTransport {
 let session: Record<string,unknown> | null = ['pending','disabled','lost_response','validation_failed','submission_failed'].includes(scenario) ? null : syntheticBankSession(scenario==='retry_safe' ? 'failed' : scenario==='ready' ? 'applied' : scenario);
 if (scenario==='retry_safe') session!.refund_status='confirmed_no_payment';
 return {
  async invoke(body) {
   audit.push(body);
   if(scenario==='disabled') return {error:{code:'feature_disabled'}};
   if(body.action==='current') return {...(session ?? {session:null}),verification_ready:true,verification_contract:'rpd-onboarding-ready-v1'};
   if(body.action==='create' || body.action==='retry') {
    session=syntheticBankSession('pending');
    if(scenario==='lost_response') throw new Error('synthetic_lost_response');
    return session;
   }
   if(body.action==='status') { if(session?.state==='pending') session={...session,state:'awaiting_confirmation'};return session??{error:{code:'not_found'}}; }
   if(body.action==='confirm') {session={...session,state:session?.state==='review_required'?'review_required':onboarding?'confirmed':'applied',...(onboarding?{onboarding_state:'draft',bank_application_pending_registration:true}:{})};return session;}
   return {error:{code:'verification_unavailable'}};
  },
  async readiness() {return {ready:scenario==='ready', restricts_work:false, held_earnings_paise:123450, verification:scenario==='ready'?'verified':'pending',beneficiary_status:scenario==='ready'?'ready':'pending',hdfc_state:scenario==='ready'?'active':'approval_pending',reasons:scenario==='ready'?[]:['verification_pending','razorpayx_beneficiary_pending','hdfc_activation_pending','razorpayx_execution_disabled']};},
 };
}
/** Only used by the network-disabled review entrypoint. Never injectable by URL into real signup. */
export function makeOnboardingReviewTransport(audit:OnboardingAction[]=[],scenario?:ReviewScenario):OnboardingTransport {
 let state='registered';
 return {async invoke(body){audit.push(body);if(body.action==='prepare'){if(state==='registered')state='draft';return {worker_id:REVIEW_ACCOUNT,onboarding_state:state,restricts_work:state==='draft'};}
 if(body.action==='validate_bank' && scenario==='validation_failed')throw new Error('synthetic_network_failure');
 if(body.action==='validate_bank')return validateRequiredSignupBank(body.bank_details)?{error:{code:'invalid_bank'}}:{ok:true,bank_details_valid:true,contract:'mandatory-bank-v1'};
 if(body.action==='complete'){if(scenario==='submission_failed')throw new Error('synthetic_network_failure');if((!body.session_id && validateRequiredSignupBank(body.bank_details)) || (body.session_id && body.bank_details))return {error:{code:'bank_details_required'}};state='completed';return {ok:true,worker_id:REVIEW_ACCOUNT,onboarding_state:state,approval_status:'pending_approval',bank_details_provided:!!body.session_id||!!body.bank_details};}
 return state==='registered'?{onboarding_state:state}:{worker_id:REVIEW_ACCOUNT,onboarding_state:state,restricts_work:state==='draft'};}};
}
