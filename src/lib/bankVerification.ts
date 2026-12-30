/** Admin 14726705 staging v1. No provider API, beneficiary or payout operations. */
import {captureStartupScope} from './startupSession';
export const BANK_CONSENT_VERSION = 'rpd-consent-v1' as const;
export const BANK_CONSENT_TEXT = 'I consent to Didi Now and RazorpayX retrieving and verifying bank details from the bank account I select in my UPI app. I will pay ₹1 for verification; Razorpay describes automatic refund, but Didi Now will not claim the refund is complete without evidence. This is bank verification, not a payout. My existing approved account remains unchanged until the replacement is verified, reviewed where required, and confirmed.';
export const CASHFREE_SANDBOX_PROVIDER = 'cashfree_secure_id_sandbox' as const;
export const CASHFREE_CONSENT_TEXT = 'I consent to Didi Now and Cashfree Secure ID retrieving and checking the bank details selected in my UPI app for this sandbox test. This is not live bank verification or a payout. A sandbox account cannot complete real registration. Payment and refund confirmation are shown only from server evidence.';
export type VerificationProvider = 'razorpayx' | typeof CASHFREE_SANDBOX_PROVIDER;
export type VerificationAction = ({ action: 'current' } | { action: 'create'; request_id: string; consent_version: typeof BANK_CONSENT_VERSION; consent: true } | { action: 'status'; session_id: string } | { action: 'confirm'; session_id: string; confirm: true } | { action: 'retry'; previous_session_id: string; request_id: string; consent_version: typeof BANK_CONSENT_VERSION; consent: true }) & {provider?:typeof CASHFREE_SANDBOX_PROVIDER};
export const VERIFICATION_STATES = ['reserved', 'creating', 'pending', 'unknown', 'review_required', 'awaiting_confirmation', 'confirmed', 'applied', 'failed', 'rejected', 'cancelled', 'expired'] as const;
export type VerificationState = typeof VERIFICATION_STATES[number];
export type VerificationSession = { id: string; state: VerificationState; holder: string | null; bank: string | null; masked: string | null; ifsc: string | null; refund: string; payment: string; intentExpired: boolean; expiresAt: string | null; links: Partial<Record<'intent_url' | 'phonepe_url' | 'gpay_url' | 'paytm_url' | 'bhim_url', string>>; qr: string | null; webUrl?:string|null; provider?:VerificationProvider; sandbox?:boolean; notRegistrable?:boolean; pendingRegistration?: boolean; nameMatch?:string|null; reviewedByAdmin?:boolean };
export type VerificationReply = { session: VerificationSession | null; error: string | null };
export type BankVerificationTransport = { invoke(body: VerificationAction): Promise<unknown>; readiness(): Promise<unknown> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isVerificationId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
const object = (v: unknown): Record<string, unknown> | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
const text = (v: unknown) => typeof v === 'string' && v.trim() && v.length <= 120 ? v : null;
export const VERIFICATION_ERRORS = ['unauthorized','invalid_request','not_found','feature_disabled','merchant_configuration_missing','intent_window_unapproved','verification_in_progress','retry_not_safe','bank_apply_disabled','bank_or_identity_changed','approval_required','replacement_review_required','not_confirmable','existing_transfer_needs_review','verification_unavailable','pilot_or_policy_not_approved','confirmation_required','consent_required','cashfree_sandbox_disabled','cashfree_configuration_missing','provider_binding_mismatch','sandbox_bank_not_registrable'] as const;
export function parseVerificationReply(raw: unknown): VerificationReply {
 const o = object(raw); if (!o) return { session: null, error: 'verification_unavailable' };
 if (o.simulated === true) return {session:null,error:'verification_unavailable'};
 const error = object(o.error)?.code;
 if (typeof error === 'string') return { session: null, error: (VERIFICATION_ERRORS as readonly string[]).includes(error) ? error : 'verification_unavailable' };
 if (o.session === null) return { session: null, error: null };
 if (o.provider !== undefined && !['razorpayx',CASHFREE_SANDBOX_PROVIDER].includes(String(o.provider))) return {session:null,error:'provider_binding_mismatch'};
 const provider:VerificationProvider = o.provider === CASHFREE_SANDBOX_PROVIDER ? CASHFREE_SANDBOX_PROVIDER : 'razorpayx';
 const sandbox = provider === CASHFREE_SANDBOX_PROVIDER || o.sandbox === true;
 if (!isVerificationId(o.session_id) || !(VERIFICATION_STATES as readonly unknown[]).includes(o.state) || o.restricts_work !== false) return { session: null, error: 'verification_unavailable' };
 const schemes = { intent_url: 'upi:', phonepe_url: 'phonepe:', gpay_url: 'tez:', paytm_url: 'paytmmp:', bhim_url: 'bhim:' };
 const links: VerificationSession['links'] = {}; const intents = object(o.upi_intent);
 // The server expiry verdict wins. A missing verdict is not permission to pay.
 const intentExpired = o.intent_expired !== false;
 if (o.state === 'pending' && !intentExpired && intents) for (const [key, scheme] of Object.entries(schemes)) {
  const v = intents[key]; if (typeof v !== 'string' || v.length >= 4096 || /[\r\n]/.test(v)) continue;
  try { if (new URL(v).protocol === scheme) links[key] = v; } catch { /* refuse untrusted links */ }
 }
 // Admin's hosted-success handoff permits line-wrapped provider Base64, not arbitrary data.
 const encoded = typeof intents?.encoded_qr_code === 'string' && intents.encoded_qr_code.length < 500000 ? intents.encoded_qr_code.replace(/\s/g,'') : null;
 // Only image bytes returned by the provider, never SVG/remote images or generated payee data.
 let qr: string | null = null;
 if (o.state === 'pending' && !intentExpired && typeof encoded === 'string' && encoded.length < 500000 && /^[A-Za-z0-9+/=]+$/.test(encoded)) {
  if (encoded.startsWith('iVBORw0KGgo')) qr = `data:image/png;base64,${encoded}`;
  else if (encoded.startsWith('/9j/')) qr = `data:image/jpeg;base64,${encoded}`;
 }
 let webUrl:string|null=null;
 if(provider===CASHFREE_SANDBOX_PROVIDER && o.state==='pending' && !intentExpired && typeof intents?.web_url==='string' && intents.web_url.length<4096 && !/[\r\n]/.test(intents.web_url))try{const u=new URL(intents.web_url);if(u.origin==='https://verification-test.cashfree.com' && !u.username && !u.password)webUrl=intents.web_url;}catch{/* no arbitrary payment pages */}
 return { error: null, session: { id: o.session_id, state: o.state as VerificationState, holder: text(o.account_holder_name), bank: text(o.bank_name), masked: typeof o.account_number_masked === 'string' && /^XXXX\d{4}$/.test(o.account_number_masked) ? o.account_number_masked : null, ifsc: typeof o.ifsc === 'string' && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(o.ifsc) ? o.ifsc : null, refund: ['unknown','confirmed_refunded','confirmed_no_payment'].includes(String(o.refund_status)) ? String(o.refund_status) : 'unknown', payment: o.payment_status === 'observed' ? 'observed' : 'unknown', intentExpired, expiresAt: typeof o.intent_expires_at === "string" && Number.isFinite(Date.parse(o.intent_expires_at)) ? o.intent_expires_at : null, links, qr, webUrl, provider, sandbox, notRegistrable:sandbox || o.sandbox_bank_not_registrable===true, pendingRegistration: !sandbox && o.onboarding_state === 'draft' && o.bank_application_pending_registration === true, nameMatch:['exact','mismatch','review_required'].includes(String(o.name_match))?String(o.name_match):null, reviewedByAdmin:o.reviewed_by_admin===true } };
}
/** Display-only warning; correction never overwrites provider bank evidence. Admin owns approval. */
export function verificationNameMismatch(s:VerificationSession|null,registeredName='') {
 if(!s?.holder)return false;
 const normalize=(name:string)=>name.normalize('NFKC').toLocaleLowerCase('en-IN').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
 return s.nameMatch==='mismatch' || s.nameMatch==='review_required' || (!!registeredName && normalize(registeredName)!==normalize(s.holder));
}
export const canConfirmVerification = (s: VerificationSession | null) => !!s && ['awaiting_confirmation','review_required','confirmed'].includes(s.state) && !!s.holder && !!s.bank && !!s.masked && !!s.ifsc;
/** v1 has no retry_allowed field. Only explicit server payment-resolution evidence exposes retry; retry handler remains authoritative. */
export const canRetryVerification = (s: VerificationSession | null) => !!s && s.provider!==CASHFREE_SANDBOX_PROVIDER && ['failed','rejected'].includes(s.state) && ['confirmed_refunded','confirmed_no_payment'].includes(s.refund);
export const unavailableVerification = (code: string | null) => !!code && ['feature_disabled','merchant_configuration_missing','intent_window_unapproved','pilot_or_policy_not_approved','unauthorized','cashfree_sandbox_disabled','cashfree_configuration_missing'].includes(code);
export type PayoutReadiness = { ready: boolean; heldPaise: number; reasons: string[]; verification: string; beneficiary: string; bankRegistration: string };
export function parsePayoutReadiness(raw: unknown): PayoutReadiness | null {
 const o = object(raw);
 if (!o || typeof o.ready !== 'boolean' || o.restricts_work !== false || !Number.isSafeInteger(o.held_earnings_paise) || Number(o.held_earnings_paise) < 0 || !Array.isArray(o.reasons) || !o.reasons.every(r => typeof r === 'string' && r.length <= 100) || !text(o.verification) || !text(o.beneficiary_status) || !text(o.hdfc_state)) return null;
 return { ready: o.ready, heldPaise: Number(o.held_earnings_paise), reasons: o.reasons, verification: String(o.verification), beneficiary: String(o.beneficiary_status), bankRegistration: String(o.hdfc_state) };
}
export const READINESS_REASON_TEXT: Record<string,string> = {
 missing_bank: 'Add your bank account', verification_pending: 'Bank verification pending', holder_review_required: 'Account holder review required', worker_or_bank_approval_required: 'Admin review required', razorpayx_beneficiary_pending: 'Beneficiary registration pending', bank_arrangement_unconfirmed: 'Bank registration pending', hdfc_activation_pending: 'Bank registration pending', reconciliation_hold: 'Previous payment is being checked', original_attempt_reconciliation_required: 'Previous payment is being checked', owner_settled_protection: 'Previous payment is being checked', razorpayx_execution_disabled: 'Payout service is not active yet', provider_configuration_not_ready: 'Payout service is not active yet',
};
export const readinessReasonText = (reason: string) => READINESS_REASON_TEXT[reason] ?? 'Didi Now is checking your payout readiness';
export const VERIFICATION_STATE_TEXT: Record<VerificationState,string> = { reserved: 'Preparing verification', creating: 'Preparing verification', pending: 'Verification pending', unknown: 'Payment outcome unknown. Check the same session; do not pay again.', review_required: 'Admin review required', awaiting_confirmation: 'Confirm your intended bank account', confirmed: 'Account confirmed. Bank update is pending.', applied: 'Bank account updated. Payout readiness is checked separately.', failed: 'Bank verification failed', rejected: 'Bank verification was not approved', cancelled: 'Bank verification cancelled', expired: 'Bank verification expired' };
export const verificationErrorText = (code: string | null) => code === 'bank_apply_disabled' ? 'Confirmation recorded. Your existing bank account is unchanged.' : code === 'unauthorized' ? 'Sign in to verify your bank account' : ['approval_required','replacement_review_required','not_confirmable','bank_or_identity_changed','existing_transfer_needs_review'].includes(code ?? '') ? 'Admin review required' : code === 'retry_not_safe' || code === 'verification_in_progress' ? 'Payment outcome unknown. Check the same session; do not pay again.' : unavailableVerification(code) ? 'UPI bank verification is temporarily unavailable. You can use the existing bank options.' : 'Could not check verification. Check status before making another payment.';
export function bankVerificationStagingEnabled() { return import.meta.env.VITE_BANK_VERIFICATION_STAGING === 'approved' && /^https:\/\//.test(import.meta.env.VITE_SUPABASE_URL ?? '') && !String(import.meta.env.VITE_SUPABASE_URL).includes('paywwbuqycovjopryele'); }
/** Phase 1 release opt-in targets only the existing backend; it is not server authorization. */
export function manualBankReleaseEnabled() {
 if(import.meta.env.VITE_MANUAL_BANK_ONBOARDING!=='approved')return false;
 try {const url=new URL(import.meta.env.VITE_SUPABASE_URL??'');return url.origin==='https://paywwbuqycovjopryele.supabase.co' && !url.username && !url.password && url.pathname==='/';}catch{return false;}
}
export function bankOnboardingEnabled(){return manualBankReleaseEnabled() || bankVerificationStagingEnabled();}
/** Separate local test opt-in. Neither this switch nor a sandbox capability permits real registration. */
export function cashfreeSandboxEnabled(){return import.meta.env.VITE_CASHFREE_RPD_SANDBOX==='approved_sandbox' && bankOnboardingEnabled();}
export async function boundedBankRead<T>(read: Promise<T>, ms = 12000): Promise<T | null> {
 let timer: ReturnType<typeof setTimeout>;
 try { return await Promise.race([read, new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), ms); })]); }
 catch { return null; } finally { clearTimeout(timer!); }
}
export function makeAuthenticatedBankTransport(accountId: string): BankVerificationTransport {
 let selected:VerificationProvider|null=null;
 const call = async (body?: VerificationAction) => {
  if (body ? (!cashfreeSandboxEnabled() && (manualBankReleaseEnabled() || !bankVerificationStagingEnabled())) : (manualBankReleaseEnabled() || !bankVerificationStagingEnabled())) return { error: { code: 'feature_disabled' } };
  const { supabase } = await import('@/integrations/supabase/client');
  const scope=captureStartupScope(accountId);
  const start = await supabase.auth.getSession();
  const session=start.data.session;
  if (!scope.current() || start.error || session?.user.id !== accountId || !session.access_token) return { error: { code: 'unauthorized' } };
  const stillSameSession=async()=>{const current=await supabase.auth.getSession();return scope.current() && !current.error && current.data.session?.user.id===accountId && current.data.session.access_token===session.access_token;};
  if(body && !selected){
   if(body.action!=='current')return {error:{code:'verification_unavailable'}};
   selected=cashfreeSandboxEnabled()?CASHFREE_SANDBOX_PROVIDER:'razorpayx';
  }
  if(body?.provider && (body.provider!==selected || !cashfreeSandboxEnabled()))return {error:{code:'provider_binding_mismatch'}};
  // Read-only discovery; never switch provider after creation, a session or an uncertain result.
  const requestBody=body && selected===CASHFREE_SANDBOX_PROVIDER?{...body,provider:CASHFREE_SANDBOX_PROVIDER}:body;
  let result = body ? await supabase.functions.invoke('worker-bank-verification', { body:requestBody, headers: { Authorization: `Bearer ${session.access_token}` } }) : await (supabase.rpc.bind(supabase) as unknown as (name:string)=>PromiseLike<{data:unknown;error:{context?:unknown}|null}>)('get_my_payout_readiness');
  const capability=object(result.data);
  if(body?.action==='current' && !body.provider && selected===CASHFREE_SANDBOX_PROVIDER && !result.error && capability?.session===null && capability?.provider===CASHFREE_SANDBOX_PROVIDER && capability?.verification_contract==='rpd-onboarding-ready-v1' && capability?.verification_ready===false && bankVerificationStagingEnabled() && !manualBankReleaseEnabled()){
   // Only a definitive empty/unavailable current permits read-only discovery of the other service.
   // No fallback on error, unknown creation or an existing provider-bound session.
   if(!await stillSameSession())return {error:{code:'unauthorized'}};
   selected='razorpayx';
   result=await supabase.functions.invoke('worker-bank-verification',{body:{action:'current'},headers:{Authorization:`Bearer ${start.data.session.access_token}`}});
  }
  if (!await stillSameSession()) return { error: { code: 'unauthorized' } };
  if (result.error) {
   // Supabase FunctionsHttpError holds the documented JSON error in its Response.
   const response = result.error.context;
   if (response instanceof Response) { try { return await response.clone().json(); } catch { /* sanitized below */ } }
   return { error: { code: 'verification_unavailable' } };
  }
  if(body && !object(result.data)?.error){
   const returned=object(result.data)?.provider??'razorpayx';
   if(returned!==selected)return {error:{code:'provider_binding_mismatch'}};
  }
  return result.data;
 };
 return { invoke: body => call(body), readiness: () => call() };
}
export type VerificationView = { session: VerificationSession | null; error: string | null; busy: boolean; recovered: boolean; uncertain: boolean; serviceReady: boolean; provider?:VerificationProvider; sandbox?:boolean };
export class BankVerificationFlow {
 private view: VerificationView; private listeners = new Set<() => void>(); private alive = true;
 private key: string;
 private attemptId: string | null = null;
 constructor(readonly accountId: string, private transport: BankVerificationTransport, private storage?: Pick<Storage,'getItem'|'setItem'|'removeItem'>, private timeoutMs = 12000, private requireOnboardingReadiness = false) {
  this.key = `bank-verification-attempt:${accountId}`;
  let pending = false; try { const saved=storage?.getItem(this.key); pending = isVerificationId(saved); if(pending)this.attemptId=saved!; } catch { /* memory-only fallback */ }
  this.view = { session: null, error: null, busy: false, recovered: false, uncertain: pending, serviceReady: !requireOnboardingReadiness };
 }
 subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
 snapshot = () => this.view;
 dispose = () => { this.alive = false; this.listeners.clear(); this.view = { session: null, error: null, busy: false, recovered: false, uncertain: false, serviceReady: false }; };
 private update(p: Partial<VerificationView>) { if (this.alive) { this.view = { ...this.view, ...p }; this.listeners.forEach(f => f()); } }
 private async request(body: VerificationAction): Promise<VerificationReply> {
  let timer: ReturnType<typeof setTimeout>;
   try {
    const bound=this.view.provider===CASHFREE_SANDBOX_PROVIDER?{...body,provider:CASHFREE_SANDBOX_PROVIDER}:body;
    const reply=parseVerificationReply(await Promise.race([this.transport.invoke(bound), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), this.timeoutMs); })]));
    if(reply.session && ((this.view.provider && reply.session.provider!==this.view.provider) || ((body.action==='status'||body.action==='confirm') && reply.session.id!==body.session_id)))return {session:null,error:'provider_binding_mismatch'};
    return reply;
   }
  catch { return { session: null, error: 'verification_unavailable' }; }
  finally { clearTimeout(timer!); }
 }
 private clearAttempt() { this.attemptId=null; try { this.storage?.removeItem(this.key); } catch { /* safe to retain marker */ } }
 async recover() {
  if (this.view.busy || !this.alive) return;
  this.update({ busy: true });
  const raw = await boundedBankRead(this.transport.invoke(this.view.provider===CASHFREE_SANDBOX_PROVIDER?{action:'current',provider:CASHFREE_SANDBOX_PROVIDER}:{action:'current'}),this.timeoutMs);
  const capability = object(raw);
  const provider=capability?.provider===CASHFREE_SANDBOX_PROVIDER?CASHFREE_SANDBOX_PROVIDER:'razorpayx';
  const sandbox=provider===CASHFREE_SANDBOX_PROVIDER || capability?.sandbox===true;
  const serviceReady = (!this.requireOnboardingReadiness && !sandbox) || (capability?.simulated!==true && capability?.verification_ready === true && capability?.verification_contract === 'rpd-onboarding-ready-v1' && (provider!=='razorpayx' || !sandbox));
  let reply = parseVerificationReply(raw);
  if(capability?.provider!==undefined && !['razorpayx',CASHFREE_SANDBOX_PROVIDER].includes(String(capability.provider)))reply={session:null,error:'provider_binding_mismatch'};
  if(this.view.provider && provider!==this.view.provider)reply={session:null,error:'provider_binding_mismatch'};
  if(!reply.error)this.update({provider,sandbox});
  if (reply.session) { const current = reply.session; const status = await this.request({ action: 'status', session_id: current.id }); reply = {session:status.session ?? current,error:status.error}; }
  if (reply.session) { this.clearAttempt(); this.update({ uncertain: false }); }
  this.update({ session: reply.session ?? this.view.session, error: reply.error, recovered: !reply.error, busy: false, serviceReady:!reply.error && serviceReady });
 }
 async check() {
  if (!this.view.session || this.view.uncertain) return this.recover();
  if (this.view.busy || !this.alive) return;
  this.update({ busy: true }); const reply = await this.request({ action: 'status', session_id: this.view.session.id });
  this.update({ session: reply.session ?? this.view.session, error: reply.error, busy: false });
 }
 async start(consent: boolean, retry = false) {
  if (!consent || this.view.busy || !this.view.recovered || this.view.uncertain || !this.alive || !!this.view.error || !this.view.serviceReady) return;
  if (retry ? !canRetryVerification(this.view.session) : !!this.view.session) return;
  const id = crypto.randomUUID(); this.attemptId=id; try { this.storage?.setItem(this.key, id); } catch { /* in-memory lock remains */ }
  const previous = this.view.session;
  this.update({ busy: true, uncertain: true, error: null });
  const reply = await this.request(retry ? { action: 'retry', previous_session_id: previous!.id, request_id: id, consent_version: BANK_CONSENT_VERSION, consent: true } : { action: 'create', request_id: id, consent_version: BANK_CONSENT_VERSION, consent: true });
  if (reply.session || (reply.error && ['feature_disabled','unauthorized','invalid_request','merchant_configuration_missing','intent_window_unapproved','pilot_or_policy_not_approved','consent_required','retry_not_safe'].includes(reply.error))) { this.clearAttempt(); this.update({ uncertain: false }); }
  this.update({ session: reply.session ?? previous, error: reply.error, busy: false });
 }
 async confirm(intended: boolean) {
  if (!intended || this.view.busy || !canConfirmVerification(this.view.session) || !this.alive) return;
  this.update({ busy: true }); const reply = await this.request({ action: 'confirm', session_id: this.view.session!.id, confirm: true });
  this.update({ session: reply.session ?? this.view.session, error: reply.error, busy: false });
 }
 /** Explicit retry of a lost Cashfree create, never a new charge or an automatic resume action. */
 async replayCreation(consent:boolean) {
  if(!consent || !this.alive || this.view.busy || !this.view.uncertain || !this.view.recovered || !this.view.serviceReady || this.view.session || this.view.error || this.view.provider!==CASHFREE_SANDBOX_PROVIDER || !this.attemptId)return;
  this.update({busy:true});
  const reply=await this.request({action:'create',request_id:this.attemptId,consent_version:BANK_CONSENT_VERSION,consent:true});
  if(reply.session){this.clearAttempt();this.update({uncertain:false});}
  this.update({session:reply.session,error:reply.error,busy:false});
 }
}
