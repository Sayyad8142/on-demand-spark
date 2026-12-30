import { duringCriticalOperation } from './criticalOperations';
import { boundedRead } from './requestTimeout';
import { supabase } from '@/integrations/supabase/client';

export const UPI_HOLD_MESSAGE = 'Your earnings are safe. UPI payouts are temporarily unavailable. Update your bank account details to receive eligible bank payouts.';
export const UPI_CONFIRMATION_FAILED = 'Registration completed, but UPI ID was not confirmed. Please try saving it again.';
export const UPI_COLLECTION_UNAVAILABLE = 'UPI registration is unavailable right now. You can use bank details or Skip for now.';
export const UPI_INVALID = 'Please enter a valid UPI ID.';
export type PayoutOnboardingConfig = { collect_worker_upi: boolean; bank_required: false; execution_enabled: false; message: string };
export type PayoutRpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;
export const payoutRpc: PayoutRpc = (name, args) => (supabase.rpc.bind(supabase) as unknown as PayoutRpc)(name, args);
export const normalizeUpi = (value: string) => value.trim().toLowerCase();
export const validOptionalUpi = (value: string) => !normalizeUpi(value) || /^[a-z0-9][a-z0-9._-]{1,127}@[a-z0-9][a-z0-9.-]{1,63}$/.test(normalizeUpi(value));
export function parsePayoutOnboardingConfig(raw: unknown): PayoutOnboardingConfig | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if (o.simulated === true || o.sandbox === true || o.sandbox_bank_not_registrable === true) return null;
  if (typeof o.collect_worker_upi !== 'boolean' || o.bank_required !== false || o.execution_enabled !== false || o.message !== 'RazorpayX service renewal pending') return null;
  return { collect_worker_upi: o.collect_worker_upi, bank_required: false, execution_enabled: false, message: o.message };
}
export async function readPayoutOnboardingConfig(call: PayoutRpc = payoutRpc) {
  try { const { data, error } = await boundedRead(() => call('get_worker_payout_onboarding_config')); return error ? null : parsePayoutOnboardingConfig(data); } catch { return null; }
}
/** Registration consumes only bank policy, never provider activation, execution or display messages. */
export async function readRegistrationBankPolicy(call:PayoutRpc=payoutRpc):Promise<{bankRequired:boolean}|null>{
 try {
  const {data,error}=await boundedRead(()=>call('get_worker_payout_onboarding_config'));
  const o=data && typeof data==='object'&&!Array.isArray(data)?data as Record<string,unknown>:null;
  return !error && o && o.simulated!==true && o.sandbox!==true && o.sandbox_bank_not_registrable!==true && typeof o.bank_required==='boolean'?{bankRequired:o.bank_required}:null;
 }catch{return null;}
}
export type SessionIdentity = { id: string; phone?: string } | null;
export type ReadSessionIdentity = () => Promise<SessionIdentity>;
export const readSessionIdentity: ReadSessionIdentity = async () => {
  const { data, error } = await supabase.auth.getSession();
  return error || !data.session ? null : { id: data.session.user.id, phone: data.session.user.phone };
};
export async function samePayoutSession(accountId: string, read: ReadSessionIdentity = readSessionIdentity) {
  try { return !!accountId && (await read())?.id === accountId; } catch { return false; }
}
export type UpiSaveResult = { confirmed: true; reason?: never } | { confirmed: false; reason: 'identity_changed' | 'invalid_upi_id' | 'upi_collection_disabled' | 'unavailable' | 'upi_destination_in_use' | 'worker_identity_not_unique' | 'not_a_worker' };
export function explicitUpiConfirmation(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const o = raw as Record<string, unknown>;
  return o.ok === true && o.upi_saved === true && o.execution_enabled === false;
}
/** Only the session-bound Admin writer. No table update, beneficiary or financial call. */
async function saveOwnPayoutUpiInternal(value: string, accountId: string, call: PayoutRpc = payoutRpc, read: ReadSessionIdentity = readSessionIdentity): Promise<UpiSaveResult> {
  const upi = normalizeUpi(value);
  if (!upi || !validOptionalUpi(upi)) return { confirmed: false, reason: 'invalid_upi_id' };
  if (!await samePayoutSession(accountId, read)) return { confirmed: false, reason: 'identity_changed' };
  const config = await readPayoutOnboardingConfig(call);
  if (!await samePayoutSession(accountId, read)) return { confirmed: false, reason: 'identity_changed' };
  if (!config?.collect_worker_upi) return { confirmed: false, reason: config ? 'upi_collection_disabled' : 'unavailable' };
  try {
    const { data, error } = await boundedRead(() => call('save_my_payout_upi', { p_upi_id: upi }));
    if (!await samePayoutSession(accountId, read)) return { confirmed: false, reason: 'identity_changed' };
    if (!error && explicitUpiConfirmation(data)) return { confirmed: true };
    const message = error?.message ?? '';
    const reason = (['upi_collection_disabled', 'invalid_upi_id', 'upi_destination_in_use', 'worker_identity_not_unique', 'not_a_worker'] as const).find(code => message.includes(code)) ?? 'unavailable';
    return { confirmed: false, reason };
  } catch { return { confirmed: false, reason: 'unavailable' }; }
}
export function saveOwnPayoutUpi(value: string, accountId: string, call: PayoutRpc = payoutRpc, read: ReadSessionIdentity = readSessionIdentity): Promise<UpiSaveResult> {
  return duringCriticalOperation(() => saveOwnPayoutUpiInternal(value, accountId, call, read));
}
// Signup payment input is memory-only and bound to the phone receiving its OTP.
let pendingUpi: { phone: string; value: string } | null = null;
const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10);
export function holdSignupUpi(value: string, phone: string) { pendingUpi = normalizeUpi(value) ? { phone: phoneKey(phone), value: normalizeUpi(value) } : null; }
export function peekSignupUpi(phone: string) { if (pendingUpi?.phone !== phoneKey(phone)) { pendingUpi = null; return ''; } return pendingUpi.value; }
export function clearSignupUpi() { pendingUpi = null; }
export function missingSignupPayoutInput(requested: { upiRequested?: boolean; bankRequested?: boolean }, hasUpi: boolean, hasBank: boolean): 'upi' | 'bank' | null {
  return requested.upiRequested && !hasUpi ? 'upi' : requested.bankRequested && !hasBank ? 'bank' : null;
}

/** A collection-only explanation, not a new financial status or proof of a saved UPI ID. */
export function showTemporaryUpiNotice(config: PayoutOnboardingConfig | null | undefined, status: { bankEligible: boolean; maskedBankAccount: string | null; payoutMode: string } | null | undefined) {
  return !!config && config.execution_enabled === false && !!status && !status.bankEligible && !status.maskedBankAccount && status.payoutMode === 'held';
}