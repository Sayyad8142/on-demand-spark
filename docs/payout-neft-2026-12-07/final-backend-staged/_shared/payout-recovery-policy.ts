// Failed payout recovery policy (ADMIN-PAYOUT-RETRY-0712). Pure: no imports, so the Admin
// panel (vitest) and Edge Functions share one copy. Retries reuse the SAME payout row and the
// existing attempt ledger (claim_payout_for_initiation → new "_aN" transfer id), so a recovery
// never creates a second obligation or consumes another instant slot.

// Codes come from Cashfree Payouts V2 (x-api-version 2024-01-01) "Get Transfer Status V2" response table:
// https://www.cashfree.com/docs/api-reference/payouts/v2/transfers-v2/get-transfer-status-v2
// Only FAILED codes that Cashfree marks "Yes" / "Yes, after some time" with no detail change are
// transient. IMPS_MODE_FAIL ("Yes, via a different mode") is NOT transient: this programme is IMPS-only.
/** Proposed intervals; Cashfree documents no mandatory spacing — confirm before enabling. */
export const RETRY_DELAYS_MINUTES = [5, 15, 60] as const;
export const MAX_RECOVERY_RETRIES = RETRY_DELAYS_MINUTES.length;

export type FailureClass =
  | "transient"          // provider/bank temporarily unavailable — only class auto-retried
  | "partner_bank_registration" // BENE_NOT_REGISTERED: not yet registered with Cashfree's partner bank (a VERIFIED beneficiary does not prove it)
  | "beneficiary"        // beneficiary missing/invalid at Cashfree — fix registration first
  | "bank_details"       // account/IFSC/name problem — worker must correct details
  | "insufficient_balance"
  | "mode_unavailable"   // IMPS refused for this account — no other rail allowed, Admin decides
  | "generic_rejection"  // REJECTED/FAILED with no detailed code — Admin investigates
  | "uncertain";         // anything we cannot classify — never retried

// Keep in step with auto_schedule_failed_payout_retries() in docs/failed-payout-recovery-20261207/migration.sql.
export const TRANSIENT_CODES = ["BENEFICIARY_BANK_OFFLINE", "BANK_GATEWAY_ERROR", "NPCI_UNAVAILABLE", "DEST_LIMIT_REACHED",
  "SOURCE_LIMIT_REACHED", "REINITIALIZE_TRANSFER_LATER", "WAIT_TIME_EXCEEDED", "CONNECTION_TIMEOUT", "BAD_GATEWAY"] as const;
const PARTNER_BANK = ["BENE_NOT_REGISTERED"];
const BENEFICIARY = ["BENE_NOT_EXIST", "BENE_BLACKLISTED", "BENE_INVALID_MODE", "INVALID_BENE_ACCOUNT_OR_IFSC", "BANK_ACCOUNT_DETAILS_MISSING"];
const BANK = ["INVALID_ACCOUNT_FAIL", "INVALID_IFSC_FAIL", "BANK_ACCOUNT_INVALID", "BANK_IFSC_INVALID", "ACCOUNT_BLOCKED", "BENE_NAME_DIFFERS", "NRE_ACCOUNT_FAIL", "NAME_INVALID", "RETURNED_FROM_BENEFICIARY"];
const MODE = ["IMPS_MODE_FAIL", "DISABLED_MODE", "INVALID_MODE_FOR_PYID"];
const GENERIC = ["REJECTED", "FAILED", "ERROR", "CANCELLED", "MANUALLY_REJECTED", "SOURCE_BENE_DECLINED", "BENE_BANK_DECLINED", "PAYOUT_INTERNAL_ERROR", "TRANSFER_NOT_ATTEMPTED"];

const token = (r: string) => r.split(/[^A-Z_]+/).filter(Boolean);

export function classifyFailure(reason: string | null | undefined): FailureClass {
  const r = String(reason ?? "").trim().toUpperCase();
  if (!r) return "uncertain";
  const t = token(r); // exact code match, never substring ("BENE" must not match "BENE_NOT_EXIST")
  const has = (xs: readonly string[]) => xs.some((c) => t.includes(c));
  if (has(PARTNER_BANK)) return "partner_bank_registration";
  if (has(BENEFICIARY)) return "beneficiary";
  if (has(BANK)) return "bank_details";
  if (has(MODE)) return "mode_unavailable";
  if (t.includes("INSUFFICIENT_BALANCE")) return "insufficient_balance";
  if (has(TRANSIENT_CODES)) return "transient";
  if (GENERIC.includes(r)) return "generic_rejection";
  return "uncertain";
}

/** Provider states that are terminal-unsuccessful AND allow a new transfer for the same obligation.
 * REVERSED is excluded (money returned after a debit — Admin only) and pending/approval states are not terminal. */
export function isTerminalRetryableProviderStatus(status: string | null | undefined): boolean {
  return ["FAILED", "REJECTED"].includes(String(status ?? "").toUpperCase());
}

/** Next automatic retry time, or null when automatic retry must not happen. */
export function nextAutoRetryAt(cls: FailureClass, retriesDone: number, lastFailedAt: string | Date): Date | null {
  if (cls !== "transient" || retriesDone >= MAX_RECOVERY_RETRIES) return null;
  return new Date(new Date(lastFailedAt).getTime() + RETRY_DELAYS_MINUTES[retriesDone] * 60_000);
}

export interface GenericInvestigation { outcome?: string | null; evidence?: string | null; confirmed?: boolean }
/** A generic rejection needs a recorded outcome, supporting evidence and explicit confirmation — a checkbox alone never authorizes. */
export function genericInvestigationMissing(i: GenericInvestigation | null | undefined): string | null {
  if (!i || String(i.outcome ?? "").trim().length < 10) return "investigation_outcome_required";
  if (String(i.evidence ?? "").trim().length < 4) return "investigation_evidence_required";
  if (i.confirmed !== true) return "admin_confirmation_required";
  return null;
}

export type PreflightReason =
  | "ok" | "no_local_beneficiary" | "provider_unreachable" | "missing_at_provider"
  | "outdated_beneficiary_id" | "bank_mismatch" | "incomplete_registration" | "no_current_bank";

export interface PreflightInput {
  localBeneficiaryId: string | null;
  expectedBeneficiaryId: string | null; // id the current bank details map to (worker_payout_beneficiaries)
  currentAccount: string | null;
  currentIfsc: string | null;
  provider: { httpStatus: number; body: any } | null; // null = Cashfree not reachable
}

const norm = (v: unknown) => String(v ?? "").replace(/\s+/g, "").toUpperCase();

/** Cashfree beneficiary must exist, be the id mapped to the CURRENT bank, and carry the same account + IFSC. */
export function evaluatePreflight(i: PreflightInput): PreflightReason {
  if (!i.currentAccount || !i.currentIfsc) return "no_current_bank";
  if (!i.localBeneficiaryId) return "no_local_beneficiary";
  if (i.expectedBeneficiaryId && i.expectedBeneficiaryId !== i.localBeneficiaryId) return "outdated_beneficiary_id";
  if (!i.provider) return "provider_unreachable";
  if (i.provider.httpStatus === 404) return "missing_at_provider";
  if (i.provider.httpStatus === 429) return "provider_unreachable";
  if (i.provider.httpStatus < 200 || i.provider.httpStatus >= 300) return "provider_unreachable";
  const b = i.provider.body?.data ?? i.provider.body ?? {};
  // Registration is not verification (project rule): only states Cashfree documents as unusable block.
  const st = norm(b.beneficiary_status);
  if (["INVALID", "FAILED", "CANCELLED", "DELETED"].includes(st)) return "incomplete_registration";
  const inst = b.beneficiary_instrument_details ?? {};
  if (norm(inst.bank_account_number) !== norm(i.currentAccount) || norm(inst.bank_ifsc) !== norm(i.currentIfsc)) return "bank_mismatch";
  return "ok";
}

export const PREFLIGHT_LABEL: Record<PreflightReason, string> = {
  ok: "Beneficiary confirmed at Cashfree",
  no_local_beneficiary: "No Cashfree beneficiary registered",
  provider_unreachable: "Cashfree could not be reached — payout held",
  missing_at_provider: "Beneficiary not found at Cashfree",
  outdated_beneficiary_id: "Outdated beneficiary ID for current bank",
  bank_mismatch: "Cashfree bank details differ from current bank",
  incomplete_registration: "Cashfree marks this beneficiary invalid, failed, cancelled or deleted",
  no_current_bank: "No current bank details",
};

/** Read-only check result shared by the Admin panel and cashfree-imps-payout. */
export interface RecoveryCheckResult {
  result: string; payout_status?: string; failure_class?: FailureClass; preflight?: string;
  transfer?: { mapped: string; status: string; provider_status?: string; reason: string };
  /** Set only from recorded Cashfree confirmation that partner-bank registration is complete. Never inferred from VERIFIED. */
  partner_bank_registration_confirmed?: boolean;
}

/** One retry gate for UI and server (the server is authoritative). */
export function retryBlockReason(c: RecoveryCheckResult | undefined, inv?: GenericInvestigation | null): string | null {
  if (!c) return "run_check_first";
  if (c.result !== "checked") return "payout_not_found";
  if (c.payout_status !== "failed") return `status_${c.payout_status}`;
  if (c.transfer?.mapped !== "failed" || !isTerminalRetryableProviderStatus(c.transfer?.provider_status ?? null))
    return "original_transfer_not_confirmed_failed";
  if (c.preflight !== "ok") return `beneficiary_preflight:${c.preflight}`;
  if (c.failure_class === "uncertain" || c.failure_class === "bank_details" || c.failure_class === "insufficient_balance" || c.failure_class === "mode_unavailable")
    return `not_retryable:${c.failure_class}`;
  if (c.failure_class === "partner_bank_registration" && c.partner_bank_registration_confirmed !== true) return "partner_bank_registration_unconfirmed";
  if (c.failure_class === "generic_rejection") return genericInvestigationMissing(inv);
  return null;
}

export const RETRY_BLOCK_LABEL: Record<string, string> = {
  run_check_first: "Run Check Cashfree Status first",
  payout_not_found: "Payout not found",
  original_transfer_not_confirmed_failed: "Cashfree has not confirmed the original transfer failed or was rejected",
  "not_retryable:uncertain": "Failure reason is uncertain — reconcile first",
  "not_retryable:bank_details": "Bank details must be corrected first",
  "not_retryable:insufficient_balance": "Top up the Cashfree wallet first",
  "not_retryable:mode_unavailable": "Requested method is not available for this account — no automatic fallback",
  partner_bank_registration_unconfirmed: "Cashfree must confirm partner-bank registration is complete (a VERIFIED beneficiary is not proof)",
  investigation_outcome_required: "Generic rejection — record the investigation outcome",
  investigation_evidence_required: "Generic rejection — add the supporting evidence reference",
  admin_confirmation_required: "Generic rejection — confirm the retry explicitly",
};

/** Admin-facing category for an exact Cashfree status_code. */
export const FAILURE_CLASS_LABEL: Record<FailureClass, string> = {
  transient: "Temporary Cashfree failure",
  partner_bank_registration: "Partner-bank registration issue",
  beneficiary: "Beneficiary issue at Cashfree",
  bank_details: "Invalid bank details",
  insufficient_balance: "Cashfree balance too low",
  mode_unavailable: "Requested method unavailable for this account",
  generic_rejection: "Generic bank rejection",
  uncertain: "Unclassified failure",
};
