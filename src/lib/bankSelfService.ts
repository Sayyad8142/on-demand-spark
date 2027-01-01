import { duringCriticalOperation } from "@/lib/criticalOperations";
import {boundedRead} from '@/lib/requestTimeout';
import {getSupabaseUrl,getSupabaseAnonKey} from '@/config/env';
import { supabase } from "@/integrations/supabase/client";
import type { BankInput } from "@/lib/bankOnboarding";

/**
 * Worker bank self-service through Admin's deployed `get_my_bank_details` and
 * `submit_my_bank_details` RPCs. The worker comes from the session server-side;
 * the app never writes bank columns, stores entered values or calls Cashfree.
 * Bank status is display-only and never decides any booking step.
 */
export type BankStatus = "none" | "pending" | "verified" | "failed";
/**
 * What the worker sees, from Admin's `bank_setup_status` (Cashfree beneficiary
 * registration). `status` stays the edit/lock authority; it says "pending"
 * even after Cashfree registration, so it must never drive the label.
 */
/** "shared": the provider says this account+IFSC already exists; "shared_requested": worker asked Admin to verify it. */
export type BankSetup = "none" | "saved" | "registered" | "correction" | "review" | "shared" | "shared_requested";

export interface BankDetails {
  status: BankStatus;
  setup: BankSetup;
  canEdit: boolean;
  /** Explicit Admin contract: private storage, no verification or beneficiary on save. */
  submissionSafe?: boolean;
  failureReason: string | null;
  accountHolderName: string | null;
  accountNumberMasked: string | null;
  ifsc: string | null;
  bankName: string | null;
  /** Added only from the authenticated V2 status reader, never legacy verification. */
  payoutEligible?: boolean;
  /** Explicit own-bank ownership result; never Cashfree readiness or account retrieval. */
  ownershipVerified?: boolean;
  registrationError?: string | null;
  manualApprovalRequired?: boolean;
  /** Server says the worker may ask Admin to verify a shared family account. Missing = not offered. */
  sharedVerificationAvailable?: boolean;
}

const STATUS: Record<string, BankStatus> = { not_submitted: "none", pending: "pending", verified: "verified", verification_failed: "failed" };
const SETUP: Record<string, BankSetup> = { not_submitted: "none", registering: "saved", retrying: "saved", registered: "registered", needs_correction: "correction", failed: "correction", review_required: "shared", shared_review_required: "shared", shared_review_requested: "shared_requested" };
/** Older answers without `bank_setup_status`: derive from the legacy fields, never from guesses. */
function legacySetup(status: BankStatus, registration: unknown): BankSetup {
  if (status === "none") return "none";
  if (status === "failed") return "correction";
  if (status === "verified" || registration === "registered") return "registered";
  return registration === "review_required" ? "shared" : "saved";
}
const text = (v: unknown, max = 100) => typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

/** Strict parser for get_my_bank_details(); unknown/malformed → null. */
export function parseBankDetails(raw: unknown): BankDetails | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  if(o.simulated===true || o.sandbox===true)return null;
  const newStatuses:Record<string,BankStatus>={not_added:'none',submitted_unverified:'pending',invalid_details:'failed',payout_restricted:'pending'};
  const status = typeof o.bank_submission_status==='string'?newStatuses[o.bank_submission_status]:typeof o.status === "string" ? STATUS[o.status] : undefined;
  if (!status || typeof o.can_edit !== "boolean") return null;
  let setup: BankSetup | undefined;
  if (o.bank_setup_status === undefined || o.bank_setup_status === null) setup = legacySetup(status, o.payout_registration);
  else setup = typeof o.bank_setup_status === "string" ? SETUP[o.bank_setup_status] : undefined;
  if (!setup) return null;
  const masked = typeof o.account_number_masked === "string" && /^X{4}\d{4}$/.test(o.account_number_masked) ? o.account_number_masked : null;
  return {
    status,
    setup,
    canEdit: o.can_edit,
    ownershipVerified: o.bank_verified === true && status === 'verified' && !!text(o.verified_at),
    submissionSafe:o.bank_submission_contract==='worker-bank-submission-v1' && o.beneficiary_creation_on_save===false && o.ownership_verification_on_save===false,
    failureReason: text(o.failure_reason, 300),
    accountHolderName: text(o.account_holder_name),
    accountNumberMasked: masked,
    ifsc: text(o.ifsc, 11),
    bankName: text(o.bank_name),
    registrationError: text(o.registration_error, 300),
    manualApprovalRequired: o.manual_approval_required === true,
    sharedVerificationAvailable: o.shared_verification_available === true,
  };
}

export function bankStatusFor(d: BankDetails | null): BankStatus | null { return d?.status ?? null; }
export function bankSetupFor(d: BankDetails | null): BankSetup | null { return d?.setup ?? null; }

export type BankAccountState = "none" | "registering" | "ready" | "correction" | "shared";
/** Display only: registration alone is never proof of payout eligibility. */
export function bankAccountState(setup: BankSetup, eligible = false): BankAccountState {
  if (setup === "none") return "none";
  if (setup === "correction" || setup === "review") return "correction";
  if (setup === "shared") return "shared";
  if (setup === "shared_requested") return "registering";
  return eligible === true ? "ready" : "registering";
}

/** Only the authenticated backend can decide whether the current account is editable. */
export const canSubmitBank = (d: BankDetails | null) => d?.canEdit === true && d.submissionSafe === true;

/** Provider transfer failures can require correction even after beneficiary registration. */
export const isBankCorrectionRequired = (reason: string | null | undefined) =>
  !!reason && (reason.startsWith("Correction Required:") || reason === "Correct your bank details.");

/** Display text for server failure reasons; free-text Admin notes are shown as received. */
export function failureReasonText(reason: string | null): string {
  // Raw provider errors ("[permanent] ...", Cashfree/API wording) stay in Admin logs, never on the worker screen.
  if (reason && (/^\[[a-z_ -]+\]/i.test(reason) || /beneficiar|bank_account_number|bank_ifsc|cashfree|razorpay|api|http|already exists/i.test(reason))) reason = null;
  if (reason?.startsWith("shared_bank_account_rejected")) return "This shared bank account could not be approved. Please add another bank account.";
  switch (reason) {
    case "blocked_by_admin": return "Bank changes are locked. Please call manager.";
    case "rejected_by_admin": return "Didi Now could not accept these bank details. Please check and submit again.";
    case "incomplete_or_invalid_details": return "Some bank details are missing or incorrect. Please check and submit again.";
    case "bank_registration_failed": return "The bank could not confirm this account. Please check and submit again.";
    default: return "Please check your bank details and save them again.";
  }
}

type LooseRpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { message?: string; code?: string } | null }>;

export async function readMyBankDetails(call: LooseRpc = supabase.rpc.bind(supabase) as unknown as LooseRpc): Promise<BankDetails | null> {
  try {
    const { data, error } = await call("get_my_bank_details");
    return error ? null : parseBankDetails(data);
  } catch { return null; }
}

export type SubmitBankOutcome =
  | { ok: true; outcome: "submitted" | "corrected" | "unchanged"; bank: BankDetails | null }
  | { ok: false; error: SubmitBankError; bank?: BankDetails | null };

const KNOWN = ["account_holder_required", "invalid_account", "account_mismatch", "invalid_ifsc", "bank_name_required", "verified_account_locked", "registered_account_locked", "bank_blocked", "same_details_as_failed", "too_many_attempts", "worker_not_found", "not_signed_in"] as const;
export type SubmitBankError = typeof KNOWN[number] | "unavailable" | "unknown";

export function parseSubmitBankResponse(data: unknown, error: { message?: string; code?: string } | null): SubmitBankOutcome {
  if (error) {
    const m = `${error.message ?? ""} ${error.code ?? ""}`;
    if (/PGRST202|42883|Could not find the function/i.test(m)) return { ok: false, error: "unavailable" };
    const hit = KNOWN.find((k) => m.includes(k));
    if (hit) return { ok: false, error: hit };
    if (m.includes("28000")) return { ok: false, error: "not_signed_in" };
    return { ok: false, error: "unknown" };
  }
  const o = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  const bank = parseBankDetails(o?.bank);
  if(o?.simulated===true || o?.sandbox===true)return {ok:false,error:"unknown"};
  if (o?.success === true) {
    const outcome = o.outcome === "submitted" || o.outcome === "corrected" || o.outcome === "unchanged" ? o.outcome : null;
    return outcome ? { ok: true, outcome, bank } : { ok: false, error: "unknown" };
  }
  const e = typeof o?.error === "string" ? o.error : "";
  const hit = KNOWN.find((k) => k === e);
  return { ok: false, error: hit ?? "unknown", bank };
}

export const SUBMIT_BANK_ERRORS: Record<SubmitBankError, string> = {
  invalid_account: "Account number must be 9–18 digits",
  account_mismatch: "Account numbers do not match",
  invalid_ifsc: "Invalid IFSC code (e.g., HDFC0001234)",
  account_holder_required: "Account holder name is required",
  bank_name_required: "Bank name is required",
  verified_account_locked: "The payment service currently does not allow changes to this bank account.",
  registered_account_locked: "The payment service currently does not allow changes to this bank account.",
  bank_blocked: "Bank changes are locked. Please call manager.",
  same_details_as_failed: "Please check your bank details and save them again.",
  too_many_attempts: "Too many attempts. Please try again after 24 hours or call manager.",
  worker_not_found: "Your worker account was not found. Please call manager.",
  not_signed_in: "Please verify your phone number again.",
  unavailable: "Could not reach Didi Now. Please try again.",
  unknown: "Could not save bank details. Please try again.",
};

// Locks contain no bank values and are isolated by initiating login, never shared across accounts.
const submissions = new Map<string, Promise<SubmitBankOutcome>>();
/** Pin the caller JWT: a token refresh or account switch cannot submit A's fields as B. */
function pinnedBankRpc(token: string): LooseRpc {
  return async (name, args) => {
    const response = await boundedRead(signal=>fetch(`${getSupabaseUrl()}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', apikey: getSupabaseAnonKey(), Authorization: `Bearer ${token}` },
      body: JSON.stringify(args ?? {}), signal,
    }),undefined,12000);
    if (!response.ok) {
      // Keep only allowlisted reason codes; never display/log raw provider or bank errors.
      let reason: string | undefined;
      try { const raw = await response.json(); if (typeof raw?.message === 'string') reason = KNOWN.find(code=>raw.message.includes(code)); } catch { /* sanitized */ }
      return { data: null, error: { message: reason, code: response.status === 401 ? '28000' : 'unavailable' } };
    }
    return { data: await response.json(), error: null };
  };
}
/** accountId is supplied by the mounted form; injected RPCs are isolated test adapters only. */
export async function submitMyBankDetails(bank: BankInput & { bankName: string }, call?: LooseRpc, accountId?: string): Promise<SubmitBankOutcome> {
  const denied = { ok: false as const, error: 'not_signed_in' as const };
  try {
    const start = await supabase.auth.getSession();
    const session = start.data.session;
    const actor = accountId ?? session?.user.id;
    if (start.error || !actor || !session?.access_token || session.user.id !== actor) return denied;
    const existing = submissions.get(actor);
    if (existing) return existing;
    const rpc = call ?? pinnedBankRpc(session.access_token);
    const same = async () => { const next = await supabase.auth.getSession(); return !next.error && next.data.session?.user.id === actor; };
    // Copy the initiating input before any further asynchronous boundary.
    const args = { p_account_holder_name: bank.holder.trim(), p_account_number: bank.account.trim(), p_account_number_confirm: bank.confirmation.trim(), p_ifsc: bank.ifsc.trim().toUpperCase(), p_bank_name: bank.bankName.trim() };
    const pending = duringCriticalOperation(async (): Promise<SubmitBankOutcome> => {
      try {
        if (!await same()) return denied;
        const current = await readMyBankDetails(rpc);
        if (!await same()) return denied;
        if (!canSubmitBank(current)) return { ok: false, error: 'unavailable' };
        const { data, error } = await rpc('submit_my_bank_details', args);
        if (!await same()) return denied;
        return parseSubmitBankResponse(data, error);
      } catch { return { ok: false, error: 'unavailable' }; }
    });
    submissions.set(actor, pending);
    try { return await pending; } finally { if (submissions.get(actor) === pending) submissions.delete(actor); }
  } catch { return denied; }
}

export type SharedRequestOutcome = "requested" | "already_requested" | "not_available" | "not_eligible" | "unavailable" | "unknown";
let sharedInFlight: Promise<SharedRequestOutcome> | null = null;
/**
 * Asks Admin to verify a shared family bank account. The worker comes from the session server-side;
 * no beneficiary ID or other worker is ever sent, and the worker can never approve the request.
 */
export function requestSharedBankVerification(call: LooseRpc = supabase.rpc.bind(supabase) as unknown as LooseRpc): Promise<SharedRequestOutcome> {
  if (sharedInFlight) return sharedInFlight;
  sharedInFlight = (async () => {
    try {
      const { data, error } = await call("request_shared_bank_verification", { p_consent_confirmed: true });
      if (error) return /PGRST202|42883|Could not find the function/i.test(`${error.message ?? ""} ${error.code ?? ""}`) ? "unavailable" : "unknown";
      const o = data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
      if (o.success === true) return o.outcome === "already_requested" ? "already_requested" : "requested";
      return o.error === "not_available" || o.error === "not_eligible" ? o.error : "unknown";
    } catch { return "unknown"; } finally { sharedInFlight = null; }
  })();
  return sharedInFlight;
}
