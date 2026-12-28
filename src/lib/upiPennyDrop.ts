import { bankOnboardingEnabled, boundedBankRead, isVerificationId } from './bankVerification';
import { normalizeUpiId } from './upiQr';

/** Admin 454f887a `worker-upi-penny-drop` v1. Sandbox evidence only: it can never approve, apply or register a bank. */
export const UPD_PROVIDER = 'cashfree_upi_penny_drop_sandbox' as const;
export const UPD_CONSENT_VERSION = 'cashfree-upd-consent-v1' as const;
export const UPD_CONSENT_TEXT = 'I consent to Didi Now sharing my UPI ID, name and worker reference with Cashfree to verify my bank account for Didi Now worker onboarding using Cashfree UPI Penny Drop. Cashfree sends a ₹1 verification credit to this UPI ID and returns the linked bank details. In the sandbox this is simulated. This is not a payout, and a sandbox bank account cannot complete real registration.';
export type UpdAction =
  | { action: 'current' }
  | { action: 'create'; request_id: string; vpa: string; consent: true; consent_version: typeof UPD_CONSENT_VERSION; consented_at: string }
  | { action: 'status'; session_id: string }
  | { action: 'confirm'; session_id: string; confirm: true };
export type UpdTransport = { invoke(body: UpdAction): Promise<unknown> };
export const UPD_STATES = ['unknown', 'failed', 'review_required', 'awaiting_confirmation', 'confirmed'] as const;
export type UpdState = typeof UPD_STATES[number];
export type UpdSession = {
  id: string; state: UpdState; status: 'VALID' | 'INVALID' | 'ACCOUNT_BLOCKED' | null;
  holder: string | null; bank: string | null; masked: string | null; ifsc: string | null;
  nameMatch: 'MATCH' | 'REVIEW_REQUIRED' | null;
  /** Always true for this contract; kept explicit so no caller can treat it as a registrable bank. */
  sandbox: true; notRegistrable: true;
};
export const UPD_ERRORS = ['unauthorized', 'invalid_request', 'not_found', 'consent_expired', 'sandbox_vpa_not_allowed', 'single_creation_used', 'request_conflict', 'review_required', 'not_confirmable', 'signature_contract_required', 'feature_disabled', 'configuration_missing', 'verification_unavailable', 'method_not_allowed'] as const;
/** Refusals raised before the server claims a creation: nothing was sent to the provider. */
const NOTHING_CREATED = ['unauthorized', 'invalid_request', 'consent_expired', 'sandbox_vpa_not_allowed', 'signature_contract_required', 'feature_disabled', 'configuration_missing'];
const UNAVAILABLE = ['unauthorized', 'feature_disabled', 'configuration_missing', 'signature_contract_required', 'method_not_allowed'];
export const updUnavailable = (code: string | null) => !!code && UNAVAILABLE.includes(code);

const object = (v: unknown): Record<string, unknown> | null => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
const text = (v: unknown) => typeof v === 'string' && v.trim().length >= 2 && v.length <= 100 ? v.trim() : null;
const errorCode = (o: Record<string, unknown>) => {
  const code = object(o.error)?.code;
  return typeof code === 'string' ? ((UPD_ERRORS as readonly string[]).includes(code) ? code : 'verification_unavailable') : o.error !== undefined && o.error !== null ? 'verification_unavailable' : null;
};

/** Strict allowlist. Anything not explicitly marked as the non-registrable sandbox provider is refused. */
export function parseUpdSession(raw: unknown): UpdSession | null {
  const o = object(raw);
  if (!o || o.provider !== UPD_PROVIDER || o.sandbox !== true || o.sandbox_bank_not_registrable !== true) return null;
  if (!isVerificationId(o.session_id) || !(UPD_STATES as readonly unknown[]).includes(o.state)) return null;
  const status = o.verification_status === 'VALID' || o.verification_status === 'INVALID' || o.verification_status === 'ACCOUNT_BLOCKED' ? o.verification_status : null;
  const state = o.state as UpdState;
  // Bank evidence is meaningful only for a VALID result; contradictory replies are refused, not repaired.
  if (['awaiting_confirmation', 'confirmed'].includes(state) && status !== 'VALID') return null;
  if (state === 'failed' && status === 'VALID') return null;
  const valid = status === 'VALID';
  const session: UpdSession = {
    id: o.session_id, state, status,
    holder: valid ? text(o.account_holder_name) : null, bank: valid ? text(o.bank_name) : null,
    masked: valid && typeof o.account_number_masked === 'string' && /^XXXX\d{4}$/.test(o.account_number_masked) ? o.account_number_masked : null,
    ifsc: valid && typeof o.ifsc === 'string' && /^[A-Z]{4}0[A-Z0-9]{6}$/.test(o.ifsc) ? o.ifsc : null,
    nameMatch: o.name_match_result === 'MATCH' ? 'MATCH' : o.name_match_result == null ? null : 'REVIEW_REQUIRED',
    sandbox: true, notRegistrable: true,
  };
  if (['awaiting_confirmation', 'confirmed'].includes(state) && !updBankComplete(session)) return null;
  return session;
}
export const updBankComplete = (s: UpdSession | null) => !!s && s.status === 'VALID' && !!s.holder && !!s.bank && !!s.masked && !!s.ifsc;
export type UpdReply = { session: UpdSession | null; error: string | null };
export function parseUpdReply(raw: unknown): UpdReply {
  const o = object(raw); if (!o) return { session: null, error: 'verification_unavailable' };
  const error = errorCode(o); if (error) return { session: null, error };
  const session = parseUpdSession(o);
  return session ? { session, error: null } : { session: null, error: 'verification_unavailable' };
}
export type UpdCapability = { ready: boolean; session: UpdSession | null; error: string | null };
export function parseUpdCapability(raw: unknown): UpdCapability {
  const o = object(raw); if (!o) return { ready: false, session: null, error: 'verification_unavailable' };
  const error = errorCode(o); if (error) return { ready: false, session: null, error };
  if (o.provider !== UPD_PROVIDER || o.sandbox !== true || o.sandbox_bank_not_registrable !== true || !('session' in o)) return { ready: false, session: null, error: 'verification_unavailable' };
  if (o.session === null) return { ready: o.verification_ready === true, session: null, error: null };
  const session = parseUpdSession(o.session);
  return session ? { ready: o.verification_ready === true, session, error: null } : { ready: false, session: null, error: 'verification_unavailable' };
}

const simple = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');
/** Display-only immediate flag. The server decides review; this can add a warning but never remove one. */
export function updNameMismatch(s: UpdSession | null, registeredName: string): boolean {
  if (!s || s.status !== 'VALID') return false;
  if (s.state === 'review_required' || s.nameMatch !== 'MATCH') return true;
  return !s.holder || !simple(registeredName) || simple(registeredName) !== simple(s.holder);
}
export const canConfirmUpd = (s: UpdSession | null, registeredName: string) => !!s && s.state === 'awaiting_confirmation' && updBankComplete(s) && !updNameMismatch(s, registeredName);

/** Separate local opt-in for the sandbox test. Neither this switch nor any reply permits real registration. */
export function cashfreeUpdSandboxEnabled() { return import.meta.env.VITE_CASHFREE_UPD_SANDBOX === 'approved_sandbox' && bankOnboardingEnabled(); }
export function makeUpiPennyDropTransport(accountId: string): UpdTransport {
  return { async invoke(body) {
    if (!cashfreeUpdSandboxEnabled()) return { error: { code: 'feature_disabled' } };
    const { supabase } = await import('@/integrations/supabase/client');
    const start = await supabase.auth.getSession();
    if (!accountId || start.data.session?.user.id !== accountId) return { error: { code: 'unauthorized' } };
    // Identity comes only from the login token: no worker ID, name, phone or provider detail is sent.
    const result = await supabase.functions.invoke('worker-upi-penny-drop', { body, headers: { Authorization: `Bearer ${start.data.session.access_token}` } });
    if ((await supabase.auth.getSession()).data.session?.user.id !== accountId) return { error: { code: 'unauthorized' } };
    if (result.error) {
      const response = result.error.context;
      if (response instanceof Response) { try { return await response.clone().json(); } catch { /* sanitized below */ } }
      return { error: { code: 'verification_unavailable' } };
    }
    return result.data;
  } };
}

export type UpdView = { ready: boolean; recovered: boolean; busy: boolean; uncertain: boolean; error: string | null; session: UpdSession | null };
const CONSENT_WINDOW_MS = 5 * 60 * 1000;
/** One creation per applicant. An uncertain create is only ever replayed with the same request ID. */
export class UpiPennyDropFlow {
  private view: UpdView; private listeners = new Set<() => void>(); private alive = true;
  private pending: { id: string; vpa: string | null } | null = null; private key: string;
  constructor(readonly accountId: string, private transport: UpdTransport, private storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>, private timeoutMs = 15000, private now: () => number = () => Date.now()) {
    this.key = `upi-penny-drop-request:${accountId}`;
    // Only the random request ID is remembered; the UPI ID is never written to storage.
    let saved: string | null = null; try { saved = storage?.getItem(this.key) ?? null; } catch { /* memory only */ }
    if (isVerificationId(saved)) this.pending = { id: saved, vpa: null };
    this.view = { ready: false, recovered: false, busy: false, uncertain: !!this.pending, error: null, session: null };
  }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = () => this.view;
  dispose = () => { this.alive = false; this.listeners.clear(); };
  private update(p: Partial<UpdView>) { if (this.alive) { this.view = { ...this.view, ...p }; this.listeners.forEach(f => f()); } }
  private settle() { this.pending = null; try { this.storage?.removeItem(this.key); } catch { /* keeping the marker is safe */ } }
  private call(body: UpdAction) { return boundedBankRead(this.transport.invoke(body), this.timeoutMs); }
  async recover() {
    if (this.view.busy || !this.alive) return;
    this.update({ busy: true });
    const reply = parseUpdCapability(await this.call({ action: 'current' }));
    if (reply.session) this.settle();
    this.update({ busy: false, recovered: !reply.error, ready: !reply.error && reply.ready, error: reply.error, session: reply.session ?? (reply.error ? this.view.session : null), uncertain: !!this.pending });
  }
  async check() {
    const current = this.view.session;
    if (!current) return this.recover();
    if (this.view.busy || !this.alive) return;
    this.update({ busy: true });
    const reply = parseUpdReply(await this.call({ action: 'status', session_id: current.id }));
    const session = reply.session && reply.session.id === current.id ? reply.session : null;
    this.update({ busy: false, session: session ?? current, error: session ? null : reply.error ?? 'verification_unavailable' });
  }
  /** `consentedAt` is the moment the worker ticked the box; it is never invented here. */
  async start(input: string, consent: boolean, consentedAt: number | null) {
    const vpa = normalizeUpiId(input);
    if (!consent || !vpa || consentedAt === null || this.view.busy || !this.alive || !this.view.recovered || !this.view.ready || this.view.session) return;
    const now = this.now();
    if (!Number.isFinite(consentedAt) || consentedAt > now || now - consentedAt > CONSENT_WINDOW_MS) { this.update({ error: 'consent_expired' }); return; }
    if (this.pending?.vpa && this.pending.vpa !== vpa) { this.update({ error: 'request_conflict' }); return; }
    const id = this.pending?.id ?? crypto.randomUUID();
    this.pending = { id, vpa };
    try { this.storage?.setItem(this.key, id); } catch { /* in-memory request ID remains */ }
    this.update({ busy: true, uncertain: true, error: null });
    const reply = parseUpdReply(await this.call({ action: 'create', request_id: id, vpa, consent: true, consent_version: UPD_CONSENT_VERSION, consented_at: new Date(consentedAt).toISOString() }));
    if (reply.session) { this.settle(); this.update({ busy: false, uncertain: false, session: reply.session, error: null }); return; }
    if (reply.error && NOTHING_CREATED.includes(reply.error)) { this.settle(); this.update({ busy: false, uncertain: false, error: reply.error, ready: updUnavailable(reply.error) ? false : this.view.ready }); return; }
    // Timeout, lost reply or an existing creation: keep the same request ID and read the server's own record.
    this.update({ busy: false, error: reply.error ?? 'verification_unavailable' });
    if (reply.error === 'single_creation_used' || reply.error === 'request_conflict') { const error = reply.error; await this.recover(); if (!this.view.session) this.update({ error }); }
  }
  async confirm(intended: boolean, registeredName: string) {
    const current = this.view.session;
    if (!intended || this.view.busy || !this.alive || !canConfirmUpd(current, registeredName)) return;
    this.update({ busy: true });
    const reply = parseUpdReply(await this.call({ action: 'confirm', session_id: current!.id, confirm: true }));
    const session = reply.session && reply.session.id === current!.id ? reply.session : null;
    this.update({ busy: false, session: session ?? current, error: session ? null : reply.error ?? 'verification_unavailable' });
  }
}
