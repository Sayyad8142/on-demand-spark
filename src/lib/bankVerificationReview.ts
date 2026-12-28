import type { BankVerificationTransport, VerificationAction } from './bankVerification';
import type {OnboardingTransport,OnboardingAction} from './workerBankOnboarding';
import type {UpdAction,UpdTransport} from './upiPennyDrop';
/** Synthetic Admin-compatible replies only. No real payment, bank registration, auth or device token. */
export const REVIEW_ACCOUNT = '00000000-0000-4000-8000-000000000001';
export const REVIEW_SESSION = '00000000-0000-4000-8000-000000000002';
export const reviewScenarios = ['pending','awaiting_confirmation','review_required','unknown','failed','retry_safe','applied','disabled','lost_response','ready','validation_failed','submission_failed','cashfree_pending','cashfree_confirmed','cashfree_expired','cashfree_failed','cashfree_refunded','cashfree_disabled','cashfree_mismatch','upd_ready','upd_mismatch','upd_invalid','upd_unknown','upd_disabled'] as const;
export type ReviewScenario = typeof reviewScenarios[number];
export function syntheticBankSession(state = 'pending') {
 return { session_id: REVIEW_SESSION, worker_id: REVIEW_ACCOUNT, method:'razorpayx_reverse_penny_drop', state, restricts_work:false, account_number_masked: 'XXXX7890', account_holder_name:'Synthetic Worker', bank_name:'Synthetic Bank', ifsc:'TEST0000001', refund_status:'unknown', payment_status:'unknown', intent_expires_at:new Date(Date.now()+600000).toISOString(), intent_expired:false, upi_intent:null };
}
export function makeBankReviewTransport(scenario: ReviewScenario, audit: VerificationAction[] = [], onboarding = false): BankVerificationTransport {
 if(scenario.startsWith('cashfree_')){
  let session:Record<string,unknown>|null=scenario==='cashfree_pending'||scenario==='cashfree_disabled'?null:{...syntheticBankSession(scenario==='cashfree_expired'?'expired':scenario==='cashfree_failed'?'failed':scenario==='cashfree_confirmed'?'confirmed':scenario==='cashfree_mismatch'?'review_required':'awaiting_confirmation'),...(scenario==='cashfree_mismatch'?{account_holder_name:'Different Person',name_match:'mismatch'}:{}),provider:'cashfree_secure_id_sandbox',sandbox:true,sandbox_bank_not_registrable:true,bank_name:'IFSC TEST',refund_status:scenario==='cashfree_refunded'?'confirmed_refunded':'unknown'};
  return {async invoke(body){audit.push(body);if(scenario==='cashfree_disabled')return {session:null,provider:'cashfree_secure_id_sandbox',sandbox:true,verification_ready:false,verification_contract:'rpd-onboarding-ready-v1'};
   if(body.action==='current')return {...(session??{session:null}),provider:'cashfree_secure_id_sandbox',sandbox:true,verification_ready:true,verification_contract:'rpd-onboarding-ready-v1'};
   if(body.action==='create'){session={...syntheticBankSession(),provider:'cashfree_secure_id_sandbox',sandbox:true,bank_name:'IFSC TEST',upi_intent:{phonepe_url:'phonepe://pay?synthetic=1',gpay_url:'tez://pay?synthetic=1',paytm_url:'paytmmp://pay?synthetic=1',bhim_url:'bhim://pay?synthetic=1',intent_url:'upi://pay?synthetic=1',encoded_qr_code:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII='}};return session;}
   if(body.action==='status'){if(session?.state==='pending')session={...session,state:'awaiting_confirmation',payment_status:'observed'};return session;}
   if(body.action==='confirm'){session={...session,state:'confirmed',bank_application_pending_registration:false,sandbox_bank_not_registrable:true};return session;}
   return {error:{code:'invalid_request'}};
  },readiness:async()=>null};
 }
 let session: Record<string,unknown> | null = scenario.startsWith('upd_') || ['pending','disabled','lost_response','validation_failed','submission_failed'].includes(scenario) ? null : syntheticBankSession(scenario==='retry_safe' ? 'failed' : scenario==='ready' ? 'applied' : scenario);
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
 let state='registered';let manual:Record<string,unknown>|null=null;
 return {async invoke(body){audit.push(body);if(body.action==='prepare'){if(state==='registered')state='draft';return {worker_id:REVIEW_ACCOUNT,onboarding_state:state,restricts_work:state==='draft'};}
 if(body.action==='save_manual'){
  if(scenario==='validation_failed')throw new Error('synthetic_network_failure');
  if(!/^\d{9,18}$/.test(body.account_number)||body.account_number!==body.confirm_account_number)return {error:{code:'invalid_bank_details'}};
  manual={candidate_id:body.request_id,method:body.source,account_number_masked:`XXXX${body.account_number.slice(-4)}`,ifsc:body.ifsc,account_holder_name:body.holder_name,bank_name:body.bank_name,confirmed:false,bank_verified:false,applied:false};return manual;
 }
 if(body.action==='confirm_manual'){if(manual?.candidate_id!==body.candidate_id)return {error:{code:'not_found'}};manual={...manual,confirmed:true};return manual;}
 if(body.action==='complete'){if(scenario==='submission_failed')throw new Error('synthetic_network_failure');if(!!body.session_id===!!body.manual_candidate_id || (body.manual_candidate_id && (manual?.candidate_id!==body.manual_candidate_id || manual?.confirmed!==true)))return {error:{code:'bank_details_required'}};state='completed';return {ok:true,worker_id:REVIEW_ACCOUNT,onboarding_state:state,approval_status:'pending_approval',bank_details_provided:true};}
 return state==='registered'?{onboarding_state:state}:{worker_id:REVIEW_ACCOUNT,onboarding_state:state,restricts_work:state==='draft',manual_bank:manual};}};
}

/** Synthetic replies in the exact Admin 454f887a worker-upi-penny-drop shape. Sandbox markers are always present. */
export function makeUpiPennyDropReviewTransport(scenario:ReviewScenario,audit:UpdAction[]=[]):UpdTransport {
 const marks={provider:'cashfree_upi_penny_drop_sandbox',sandbox:true,sandbox_bank_not_registrable:true};
 let session:Record<string,unknown>|null=null;let request:string|null=null;
 return {async invoke(body){audit.push(body);
  if(scenario==='upd_disabled')return body.action==='current'?{...marks,verification_ready:false,session:null}:{error:{code:'feature_disabled'}};
  if(body.action==='current')return {...marks,verification_ready:true,session};
  if(body.action==='create'){
   if(body.vpa!=='success@upi')return {error:{code:'sandbox_vpa_not_allowed'}};
   if(session && request!==body.request_id)return {error:{code:'single_creation_used'}};
   if(!session){request=body.request_id;const base={...marks,session_id:REVIEW_SESSION,verification_status:null,account_number_masked:null,ifsc:null,bank_name:null,account_holder_name:null,name_match_result:null,name_match_score:null,provider_error_code:null,provider_http_status:null};
    const bank={verification_status:'VALID',account_number_masked:'XXXX7890',ifsc:'TEST0000001',bank_name:'Synthetic Bank'};
    session=scenario==='upd_invalid'?{...base,state:'failed',verification_status:'INVALID'}:scenario==='upd_unknown'?{...base,state:'unknown',provider_error_code:'provider_outcome_unknown'}:scenario==='upd_mismatch'?{...base,...bank,state:'review_required',account_holder_name:'Different Person',name_match_result:'REVIEW_REQUIRED',name_match_score:'32'}:{...base,...bank,state:'awaiting_confirmation',account_holder_name:'Synthetic Worker',name_match_result:'MATCH',name_match_score:'95'};}
   return session;
  }
  if(!session || body.session_id!==session.session_id)return {error:{code:'not_found'}};
  if(body.action==='status')return session;
  if(session.state==='review_required')return {error:{code:'review_required'}};
  if(!['awaiting_confirmation','confirmed'].includes(String(session.state)))return {error:{code:'not_confirmable'}};
  session={...session,state:'confirmed'};return session;
 }};
}
