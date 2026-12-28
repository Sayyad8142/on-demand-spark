/** Admin 14726705 staging v1. No provider API, beneficiary or payout operations. */
export const BANK_CONSENT_VERSION = 'rpd-consent-v1' as const;
export const BANK_CONSENT_TEXT = 'I consent to Didi Now and RazorpayX retrieving and verifying bank details from the bank account I select in my UPI app. I will pay ₹1 for verification; Razorpay describes automatic refund, but Didi Now will not claim the refund is complete without evidence. This is bank verification, not a payout. My existing approved account remains unchanged until the replacement is verified, reviewed where required, and confirmed.';
export type VerificationAction = { action: 'current' } | { action: 'create'; request_id: string; consent_version: typeof BANK_CONSENT_VERSION; consent: true } | { action: 'status'; session_id: string } | { action: 'confirm'; session_id: string; confirm: true } | { action: 'retry'; previous_session_id: string; request_id: string; consent_version: typeof BANK_CONSENT_VERSION; consent: true };
export const VERIFICATION_STATES = ['reserved', 'creating', 'pending', 'unknown', 'review_required', 'awaiting_confirmation', 'confirmed', 'applied', 'failed', 'rejected', 'cancelled', 'expired'] as const;
export type VerificationState = typeof VERIFICATION_STATES[number];
export type VerificationSession = { id: string; state: VerificationState; holder: string | null; bank: string | null; masked: string | null; ifsc: string | null; refund: string; payment: string; intentExpired: boolean; expiresAt: string | null; links: Partial<Record<'intent_url' | 'phonepe_url' | 'gpay_url' | 'paytm_url' | 'bhim_url', string>>; qr: string | null; pendingRegistration?: boolean };
export type VerificationReply = { session: VerificationSession | null; error: string | null };
export type BankVerificationTransport = { invoke(body: VerificationAction): Promise<unknown>; readiness(): Promise<unknown> };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const isVerificationId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);
const object = (v: unknown): Record<string, unknown> | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
const text = (v: unknown) => typeof v === 'string' && v.trim() && v.length <= 120 ? v : null;
export const VERIFICATION_ERRORS = ['unauthorized','invalid_request','not_found','feature_disabled','merchant_configuration_missing','intent_window_unapproved','verification_in_progress','retry_not_safe','bank_apply_disabled','bank_or_identity_changed','approval_required','replacement_review_required','not_confirmable','existing_transfer_needs_review','verification_unavailable','pilot_or_policy_not_approved','confirmation_required','consent_required'] as const;
export function parseVerificationReply(raw: unknown): VerificationReply {
 const o = object(raw); if (!o) return { session: null, error: 'verification_unavailable' };
 if (o.simulated === true) return {session:null,error:'verification_unavailable'};
 const error = object(o.error)?.code;
 if (typeof error === 'string') return { session: null, error: (VERIFICATION_ERRORS as readonly string[]).includes(error) ? error : 'verification_unavailable' };
 if (o.session === null) return { session: null, error: null };
 if (!isVerificationId(o.session_id) || !(VERIFICATION_STATES as readonly unknown[]).includes(o.state) || o.restricts_work !== false) return { session: null, error: 'verification_unavailable' };
 const schemes = { intent_url: 'upi:', phonepe_url: 'phonepe:', gpay_url: 'tez:', paytm_url: 'paytmmp:', bhim_url: 'bhim:' };
 const links: VerificationSession['links'] = {}; const intents = object(o.upi_intent);
 // The server expiry verdict wins. A missing verdict is not permission to pay.
 const intentExpired = o.intent_expired !== false;
 if (o.state === 'pending' && !intentExpired && intents) for (const [key, scheme] of Object.entries(schemes)) {
  const v = intents[key]; if (typeof v !== 'string' || v.length >= 4096 || /[\r\n]/.test(v)) continue;
  try { if (new URL(v).protocol === scheme) links[key] = v; } catch { /* refuse untrusted links */ }
 }
 const encoded = intents?.encoded_qr_code;
 // Only image bytes returned by the provider, never SVG/remote images or generated payee data.
 let qr: string | null = null;
 if (o.state === 'pending' && !intentExpired && typeof encoded === 'string' && encoded.length < 500000 && /^[A-Za-z0-9+/=]+$/.test(encoded)) {
  if (encoded.startsWith('iVBORw0KGgo')) qr = `data:image/png;base64,${encoded}`;
  else if (encoded.startsWith('/9j/')) qr = `data:image/jpeg;base64,${encoded}`;
 }
 return { error: null, session: { id: o.session_id, state: o.state as VerificationState, holder: text(o.account_holder_name), bank: text(o.bank_name), masked: typeof o.account_number_masked === 'string' && /^XXXX\d{4}$/.test(o.account_number_masked) ? o.account_number_masked : null, ifsc: typeof o.ifsc === 'string' && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(o.ifsc) ? o.ifsc : null, refund: ['unknown','confirmed_refunded','confirmed_no_payment'].includes(String(o.refund_status)) ? String(o.refund_status) : 'unknown', payment: o.payment_status === 'observed' ? 'observed' : 'unknown', intentExpired, expiresAt: typeof o.intent_expires_at === "string" && Number.isFinite(Date.parse(o.intent_expires_at)) ? o.intent_expires_at : null, links, qr, pendingRegistration: o.onboarding_state === 'draft' && o.bank_application_pending_registration === true } };
}
export const canConfirmVerification = (s: VerificationSession | null) => !!s && ['awaiting_confirmation','review_required','confirmed'].includes(s.state) && !!s.holder && !!s.bank && !!s.masked && !!s.ifsc;
/** v1 has no retry_allowed field. Only explicit server payment-resolution evidence exposes retry; retry handler remains authoritative. */
export const canRetryVerification = (s: VerificationSession | null) => !!s && ['failed','rejected'].includes(s.state) && ['confirmed_refunded','confirmed_no_payment'].includes(s.refund);
export const unavailableVerification = (code: string | null) => !!code && ['feature_disabled','merchant_configuration_missing','intent_window_unapproved','pilot_or_policy_not_approved','unauthorized'].includes(code);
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
export async function boundedBankRead<T>(read: Promise<T>, ms = 12000): Promise<T | null> {
 let timer: ReturnType<typeof setTimeout>;
 try { return await Promise.race([read, new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), ms); })]); }
 catch { return null; } finally { clearTimeout(timer!); }
}
export function makeAuthenticatedBankTransport(accountId: string): BankVerificationTransport {
 const call = async (body?: VerificationAction) => {
  if (manualBankReleaseEnabled() || !bankVerificationStagingEnabled()) return { error: { code: 'feature_disabled' } };
  const { supabase } = await import('@/integrations/supabase/client');
  const start = await supabase.auth.getSession();
  if (start.data.session?.user.id !== accountId) return { error: { code: 'unauthorized' } };
  const result = body ? await supabase.functions.invoke('worker-bank-verification', { body, headers: { Authorization: `Bearer ${start.data.session.access_token}` } }) : await (supabase.rpc as unknown as (name:string)=>PromiseLike<{data:unknown;error:{context?:unknown}|null}>)('get_my_payout_readiness');
  if ((await supabase.auth.getSession()).data.session?.user.id !== accountId) return { error: { code: 'unauthorized' } };
  if (result.error) {
   // Supabase FunctionsHttpError holds the documented JSON error in its Response.
   const response = result.error.context;
   if (response instanceof Response) { try { return await response.clone().json(); } catch { /* sanitized below */ } }
   return { error: { code: 'verification_unavailable' } };
  }
  return result.data;
 };
 return { invoke: body => call(body), readiness: () => call() };
}
export type VerificationView = { session: VerificationSession | null; error: string | null; busy: boolean; recovered: boolean; uncertain: boolean; serviceReady: boolean };
export class BankVerificationFlow {
 private view: VerificationView; private listeners = new Set<() => void>(); private alive = true;
 private key: string;
 constructor(readonly accountId: string, private transport: BankVerificationTransport, private storage?: Pick<Storage,'getItem'|'setItem'|'removeItem'>, private timeoutMs = 12000, private requireOnboardingReadiness = false) {
  this.key = `bank-verification-attempt:${accountId}`;
  let pending = false; try { pending = isVerificationId(storage?.getItem(this.key)); } catch { /* memory-only fallback */ }
  this.view = { session: null, error: null, busy: false, recovered: false, uncertain: pending, serviceReady: !requireOnboardingReadiness };
 }
 subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
 snapshot = () => this.view;
 dispose = () => { this.alive = false; this.listeners.clear(); this.view = { session: null, error: null, busy: false, recovered: false, uncertain: false, serviceReady: false }; };
 private update(p: Partial<VerificationView>) { if (this.alive) { this.view = { ...this.view, ...p }; this.listeners.forEach(f => f()); } }
 private async request(body: VerificationAction): Promise<VerificationReply> {
  let timer: ReturnType<typeof setTimeout>;
  try { return parseVerificationReply(await Promise.race([this.transport.invoke(body), new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), this.timeoutMs); })])); }
  catch { return { session: null, error: 'verification_unavailable' }; }
  finally { clearTimeout(timer!); }
 }
 private clearAttempt() { try { this.storage?.removeItem(this.key); } catch { /* safe to retain marker */ } }
 async recover() {
  if (this.view.busy || !this.alive) return;
  this.update({ busy: true });
  const raw = await boundedBankRead(this.transport.invoke({action:'current'}),this.timeoutMs);
  const capability = object(raw);
  const serviceReady = !this.requireOnboardingReadiness || (capability?.verification_ready === true && capability?.verification_contract === 'rpd-onboarding-ready-v1');
  let reply = parseVerificationReply(raw);
  if (reply.session) { const current = reply.session; const status = await this.request({ action: 'status', session_id: current.id }); reply = {session:status.session ?? current,error:status.error}; }
  if (reply.session) { this.clearAttempt(); this.update({ uncertain: false }); }
  this.update({ session: reply.session ?? this.view.session, error: reply.error, recovered: !reply.error, busy: false, serviceReady });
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
  const id = crypto.randomUUID(); try { this.storage?.setItem(this.key, id); } catch { /* in-memory lock remains */ }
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
}
