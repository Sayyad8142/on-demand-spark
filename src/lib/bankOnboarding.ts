import { readMyPayoutV2Status, type PayoutV2Status } from "@/lib/payoutV2Status";
import { duringCriticalOperation } from "@/lib/criticalOperations";
import { captureStartupScope } from './startupSession';
import { boundedRead } from './requestTimeout';
import { supabase } from "@/integrations/supabase/client";
import { normalizeUpi, validOptionalUpi, readPayoutOnboardingConfig, readRegistrationBankPolicy, samePayoutSession, readSessionIdentity, type ReadSessionIdentity } from './upiOnboarding';

/**
 * Bank-first worker registration through the Admin-owned `register_worker_v2`
 * RPC (session-authenticated). The app never writes bank fields, readiness or
 * Cashfree beneficiaries into `workers`; Admin creates the beneficiary.
 */
export const SECURE_BANK_ONBOARDING_ENABLED = true;
/** Existing workers have no worker-facing bank update RPC yet (Admin dependency). */
export const BANK_UPDATE_AVAILABLE = false;
export const BANK_SERVICE_UNAVAILABLE = "Bank setup is temporarily unavailable. Please contact Didi Now.";
export const BANK_UPDATE_CONTACT = "To change bank details, please call Didi Now.";

export { bankErrorField, isBankInputEmpty, validateOptionalSignupBank, validateRequiredSignupBank, validateBankInput } from "./bankValidation";
export type { BankInput, BankField } from "./bankValidation";
import { isBankInputEmpty, validateRequiredSignupBank, type BankInput } from "./bankValidation";

type LooseRpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;
const rpc = (): LooseRpc => supabase.rpc.bind(supabase) as unknown as LooseRpc;

/** Fail closed: no bank update endpoint exists for already-registered workers. */
export async function submitSecureBankDetails(): Promise<never> {
  throw new Error(BANK_SERVICE_UNAVAILABLE);
}

// ---------- registration (register_worker_v2) ----------

/** In-memory only: bank details never touch localStorage/sessionStorage/navigation state. */
let pendingBank: (BankInput & { bankName: string }) | null = null;
let pendingBankPhone: string | null = null;
export function holdSignupBank(bank: (BankInput & { bankName: string }) | null, phone?: string) { pendingBank = bank ? { ...bank } : null; pendingBankPhone = phone?.replace(/\D/g, '').slice(-10) ?? null; }
export function takeSignupBank(): (BankInput & { bankName: string }) | null { const b = pendingBank; pendingBank = null; pendingBankPhone = null; return b; }
export function peekSignupBank(phone?: string) { if (phone && pendingBankPhone && pendingBankPhone !== phone.replace(/\D/g, '').slice(-10)) { takeSignupBank(); return null; } return pendingBank; }

export const REGISTRATION_ERRORS = [
  "not_signed_in", "verified_phone_mismatch", "name_required", "invalid_phone", "account_holder_required",
  "invalid_account", "account_mismatch", "invalid_ifsc", "bank_name_required", "service_required",
  "community_required", "phone_already_registered", "login_already_linked", "invalid_upi_id", "upi_collection_disabled", "upi_permission_unavailable", "reauthentication_required", "worker_reregistration_restricted", "fresh_otp_required",
] as const;
export type RegistrationError = (typeof REGISTRATION_ERRORS)[number] | "bank_details_missing" | "unknown";

/** Worker-friendly English source text (translated via displayText). */
export const REGISTRATION_ERROR_TEXT: Record<RegistrationError, string> = {
  not_signed_in: "Please verify your phone number again.",
  reauthentication_required: "Please verify your phone number again.",
  fresh_otp_required: "Please verify your phone number again.",
  worker_reregistration_restricted: "Registration with this number is temporarily restricted. Please contact your Didi Now manager.",
  verified_phone_mismatch: "This phone number does not match the verified number. Please try again.",
  name_required: "Please enter your full name.",
  invalid_phone: "Please enter a valid 10-digit mobile number.",
  account_holder_required: "Account holder name is required",
  invalid_account: "Account number must be 9–18 digits",
  account_mismatch: "Account numbers do not match",
  invalid_ifsc: "Invalid IFSC code (e.g., HDFC0001234)",
  bank_name_required: "Bank name is required",
  service_required: "Select at least one service type",
  community_required: "Please select your community.",
  phone_already_registered: "This number is already registered. Please sign in.",
  login_already_linked: "This number is already registered. Please sign in.",
  bank_details_missing: "Please enter your bank details again.",
  invalid_upi_id: "Please enter a valid UPI ID.",
  upi_collection_disabled: "UPI registration is unavailable right now. You can use bank details or Skip for now.",
  upi_permission_unavailable: "UPI registration is unavailable right now. You can use bank details or Skip for now.",
  unknown: BANK_SERVICE_UNAVAILABLE,
};

export interface RegistrationInput {
  fullName: string; phone: string; services: string[]; community: string;
  /** null or all-empty = worker skipped bank details (sent as nulls). */
  bank: (BankInput & { bankName: string }) | null;
  upiId?: string;
  /** Verified OTP account, required when requesting UPI collection. */
  accountId?: string;
}
export type RegistrationResult =
  | { ok: true; workerId: string; approvalStatus: string; bankDetailsProvided: boolean; payoutReadiness: unknown }
  | { ok: false; error: RegistrationError };

/** +91XXXXXXXXXX from any 10-digit / 91-prefixed input. */
export function toE164India(phone: string): string {
  const d = phone.replace(/\D/g, "");
  return `+91${d.length >= 10 ? d.slice(-10) : d}`;
}

export function parseRegistrationResponse(data: unknown): RegistrationResult {
  if (!data || typeof data !== "object" || Array.isArray(data)) return { ok: false, error: "unknown" };
  const o = data as Record<string, unknown>;
  if (o.simulated === true || o.sandbox === true || o.sandbox_bank_not_registrable === true) return { ok: false, error: 'unknown' };
  if (o.ok === true && typeof o.worker_id === "string" && o.worker_id) {
    return { ok: true, workerId: o.worker_id, approvalStatus: typeof o.approval_status === "string" ? o.approval_status : "pending_approval", bankDetailsProvided: o.bank_details_provided === true, payoutReadiness: o.payout_readiness ?? null };
  }
  const code = typeof o.error === "string" ? o.error : "";
  return { ok: false, error: (REGISTRATION_ERRORS as readonly string[]).includes(code) ? (code as RegistrationError) : "unknown" };
}

async function registerWorkerV2Internal(input: RegistrationInput, call: LooseRpc = rpc(), read: ReadSessionIdentity = readSessionIdentity, bankOptional = false): Promise<RegistrationResult> {
  if (!(bankOptional && input.bank === null) && validateRequiredSignupBank(input.bank)) return { ok: false, error: "bank_details_missing" };
  // Obsolete clients must not collect UPI payout IDs under the final policy.
  if(input.upiId?.trim())return {ok:false,error:'upi_collection_disabled'};
  const bank = isBankInputEmpty(input.bank) ? null : input.bank;
  const field = (v: string | undefined) => (bank && v !== undefined ? v.trim() : null);
  try {
    const { data, error } = await call("register_worker_v2", {
      p_full_name: input.fullName.trim(),
      p_phone: toE164India(input.phone),
      p_account_holder: field(bank?.holder),
      p_account_number: field(bank?.account),
      p_confirm_account_number: field(bank?.confirmation),
      p_ifsc: bank ? bank.ifsc.trim().toUpperCase() : null,
      p_bank_name: field(bank?.bankName),
      p_service_types: input.services,
      p_community: input.community,
      p_upi_id: null,
    });
    if (error) {
      const m = `${error.message ?? ""} ${error.code ?? ""}`;
      return { ok: false, error: REGISTRATION_ERRORS.find(code => m.includes(code)) ?? (m.includes("28000") ? "not_signed_in" : "unknown") };
    }
    return parseRegistrationResponse(data);
  } catch { return { ok: false, error: "unknown" }; }
}

/** Outcome of `create-cashfree-beneficiary`; only the outcome is kept (the response holds private bank/contact data). */
export type BeneficiaryOutcome = "created" | "reused" | "repaired" | "simulated" | "signed_out" | "forbidden" | "not_found" | "incomplete" | "provider_failed" | "unavailable";

type InvokeFn = (name: string, opts: { body: Record<string, unknown> }) => Promise<{ data: unknown; error: unknown }>;

export function classifyBeneficiaryResponse(data: unknown, status: number | null): BeneficiaryOutcome {
  if (status === null) {
    const o = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
    if (o.success !== true) return "unavailable";
    if (o.simulated === true) return "simulated"; // never production readiness
    return o.outcome === "created" || o.outcome === "reused" || o.outcome === "repaired" ? o.outcome : "unavailable";
  }
  if (status === 401) return "signed_out";
  if (status === 403) return "forbidden";
  if (status === 404) return "not_found";
  if (status === 422) return "incomplete";
  if (status === 502) return "provider_failed";
  return "unavailable";
}

/**
 * Ask Admin's server to register (or reuse) the signed-in worker's OWN bank
 * beneficiary. Moves no money; readiness is always re-read from the server
 * afterwards. Never logs or stores the response body.
 */
export async function requestOwnBeneficiary(workerId: string, invoke: InvokeFn = (n, o) => supabase.functions.invoke(n, o), readStatus: () => Promise<PayoutV2Status | null> = readMyPayoutV2Status): Promise<BeneficiaryOutcome> {
  // Retired compatibility export: beneficiary work belongs solely to the
  // Admin payout orchestrator when an eligible earning needs execution.
  void workerId; void invoke; void readStatus;
  return "unavailable";
}

export function registerWorkerV2(input: RegistrationInput, call: LooseRpc = rpc(), read: ReadSessionIdentity = readSessionIdentity): Promise<RegistrationResult> {
  return duringCriticalOperation(() => registerWorkerV2Internal(input, call, read));
}

/** Explicit bank-free registration only under the existing server policy. No financial calls. */
export function registerWorkerWithoutBank(input: Omit<RegistrationInput,'bank'|'upiId'> & {accountId:string}, call: LooseRpc = rpc(), read: ReadSessionIdentity = readSessionIdentity): Promise<RegistrationResult> {
  return duringCriticalOperation(async()=>{
    const identity=await read();
    if (!identity || identity.id!==input.accountId) return {ok:false,error:'not_signed_in'};
    if (toE164India(identity.phone??'')!==toE164India(input.phone)) return {ok:false,error:'verified_phone_mismatch'};
    const policy=await readRegistrationBankPolicy(call);
    if (!policy || policy.bankRequired || !await samePayoutSession(input.accountId,read)) return {ok:false,error:'unknown'};
    const eligibility=await call('get_my_login_eligibility');
    if (eligibility.error || (eligibility.data as {contract_version?:unknown}|null)?.contract_version!==1 || (eligibility.data as {status?:unknown}|null)?.status!=='not_registered') return {ok:false,error:'login_already_linked'};
    if (!await samePayoutSession(input.accountId,read)) return {ok:false,error:'not_signed_in'};
    const result=await registerWorkerV2Internal({...input,bank:null},call,read,true);
    if (!await samePayoutSession(input.accountId,read)) return {ok:false,error:'not_signed_in'};
    if (result.ok && (result.bankDetailsProvided || result.approvalStatus!=='pending_approval' || (result.payoutReadiness as {ready?:unknown}|null)?.ready!==false)) return {ok:false,error:'unknown'};
    return result;
  });
}

/** Production manual registration: the live server alone creates a new operational UUID.
 * Never falls back on a refused/unknown identity or initiates bank verification/payments. */
export async function registerFreshWorker(input: RegistrationInput & {accountId:string},
 call:LooseRpc=rpc(), read:ReadSessionIdentity=readSessionIdentity,
 operational=async(id:string)=>(await import('./workerOperationalState')).readWorkerOperationalState(id)):Promise<RegistrationResult>{
 const scope=captureStartupScope(input.accountId);
 if(!scope.current())return {ok:false,error:'not_signed_in'};
 if(validateRequiredSignupBank(input.bank))return {ok:false,error:'bank_details_missing'};
 const start=await read();
 if(start?.id!==input.accountId)return {ok:false,error:'not_signed_in'};
 if(toE164India(start.phone??'')!==toE164India(input.phone))return {ok:false,error:'verified_phone_mismatch'};
 const state=await operational(input.accountId);
 if(state.kind!=='confirmed' || state.state.status==='unavailable')return {ok:false,error:'unknown'};
 if(state.state.registration_restricted)return {ok:false,error:'worker_reregistration_restricted'};
 if(state.state.status==='reauthentication_required')return {ok:false,error:'reauthentication_required'};
 if(state.state.status!=='fresh_registration_required')return {ok:false,error:'login_already_linked'};
 if(!await samePayoutSession(input.accountId,read))return {ok:false,error:'not_signed_in'};
 if(!scope.current())return {ok:false,error:'not_signed_in'};
 const result=await boundedRead(()=>registerWorkerV2(input,call,read),scope.signal);
 if(!scope.current() || !await samePayoutSession(input.accountId,read))return {ok:false,error:'not_signed_in'};
 if(result.ok && (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(result.workerId) || result.approvalStatus!=='pending_approval' || !result.bankDetailsProvided))return {ok:false,error:'unknown'};
 return result;
}

/** Applicant registration from a server-confirmed BulkPe candidate. Only identity fields leave the browser; bank fields stay server-side. */
export async function registerFreshWorkerWithBulkpe(input:{accountId:string;fullName:string;services:string[];community:string},
 submit:(details:{full_name:string;phone:string;service_types:string[];community:string})=>Promise<unknown>,read:ReadSessionIdentity=readSessionIdentity,
 operational=async(id:string)=>(await import('./workerOperationalState')).readWorkerOperationalState(id)):Promise<{ok:true;workerId:string}|{ok:false;error:RegistrationError}>{
 const scope=captureStartupScope(input.accountId);
 if(!scope.current())return {ok:false,error:'not_signed_in'};
 const start=await read();
 if(start?.id!==input.accountId||!start.phone)return {ok:false,error:'not_signed_in'};
 const phone=toE164India(start.phone);
 if(!/^\+91[6-9][0-9]{9}$/.test(phone))return {ok:false,error:'invalid_phone'};
 if(!input.fullName.trim())return {ok:false,error:'name_required'};
 if(!input.services.length)return {ok:false,error:'service_required'};
 if(!input.community.trim())return {ok:false,error:'community_required'};
 const state=await operational(input.accountId);
 if(state.kind!=='confirmed'||state.state.status==='unavailable')return {ok:false,error:'unknown'};
 if(state.state.registration_restricted)return {ok:false,error:'worker_reregistration_restricted'};
 if(state.state.status==='reauthentication_required')return {ok:false,error:'reauthentication_required'};
 if(state.state.status!=='fresh_registration_required')return {ok:false,error:'login_already_linked'};
 if(!scope.current()||!await samePayoutSession(input.accountId,read))return {ok:false,error:'not_signed_in'};
 let raw:unknown;
 try{raw=await duringCriticalOperation(()=>submit({full_name:input.fullName.trim(),phone,service_types:input.services,community:input.community.trim()}));}
 catch(e){return {ok:false,error:e instanceof Error&&e.message==='worker_sign_in_required'?'fresh_otp_required':'unknown'};}
 if(!scope.current()||!await samePayoutSession(input.accountId,read))return {ok:false,error:'not_signed_in'};
 const o=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Record<string,unknown>:{};
 if(o.ok===true&&typeof o.worker_id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(o.worker_id))return {ok:true,workerId:o.worker_id};
 return {ok:false,error:(REGISTRATION_ERRORS as readonly string[]).includes(String(o.error))?o.error as RegistrationError:'unknown'};
}
