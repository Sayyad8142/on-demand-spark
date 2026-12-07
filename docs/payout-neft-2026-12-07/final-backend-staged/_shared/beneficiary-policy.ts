/**
 * Pure rules for Cashfree beneficiary registration (27 Nov 2026 audit fixes).
 * - Only genuine worker contact data is sent; nothing is fabricated.
 * - Registration never deletes a beneficiary: a new bank/UPI target gets its own
 *   deterministic ID and the worker is switched only after Cashfree confirms it.
 * - Shared bank accounts need Admin approval; in-flight Cashfree payouts defer a switch.
 */

export const MAX_BENEFICIARY_RETRIES = 6;
export const BACKOFF_MINUTES = [0, 1, 3, 10, 30, 120];
export const DEFER_MINUTES = 10;
/** Cashfree payout states during which the worker's beneficiary must not be switched. */
export const INFLIGHT_PAYOUT_STATUSES = ["approved", "initiating", "processing", "pending", "retry_scheduled"];
const SYSTEM_EMAIL_DOMAIN = "@workers.didisnow.com";
const SYSTEM_ADDRESS_PREFIX = "Worker Residence,";

/** 10-digit Indian mobile (starts 6–9) or null. Never invents a number. */
export function normalizeIndianMobile(raw: unknown): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/** A real, worker-provided email; system-generated placeholders are ignored. */
export function genuineEmail(raw: unknown): string | null {
  const e = String(raw ?? "").trim().toLowerCase();
  if (!e || e.endsWith(SYSTEM_EMAIL_DOMAIN)) return null;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 200 ? e : null;
}

/** A real, stored address; the old generated "Worker Residence, …" placeholder is ignored. */
export function genuineAddress(raw: unknown): string | null {
  const a = String(raw ?? "").trim();
  if (!a || a.startsWith(SYSTEM_ADDRESS_PREFIX)) return null;
  return a.substring(0, 150);
}

export interface ContactDetails {
  beneficiary_email?: string;
  beneficiary_phone?: string;
  beneficiary_country_code?: string;
  beneficiary_address?: string;
}

/** Only genuine fields; city/state/postal code are never hard-coded. Undefined when nothing is genuine. */
export function buildContactDetails(worker: { phone?: unknown; payout_email?: unknown; payout_address?: unknown }): ContactDetails | undefined {
  const out: ContactDetails = {};
  const phone = normalizeIndianMobile(worker.phone);
  if (phone) { out.beneficiary_phone = phone; out.beneficiary_country_code = "+91"; }
  const email = genuineEmail(worker.payout_email);
  if (email) out.beneficiary_email = email;
  const address = genuineAddress(worker.payout_address);
  if (address) out.beneficiary_address = address;
  return Object.keys(out).length ? out : undefined;
}

/** Name to register: bank needs the account holder's own name; UPI may fall back to the worker's name. */
export function registrationName(mode: "banktransfer" | "upi", worker: { account_holder_name?: unknown; full_name?: unknown }): string | null {
  const holder = String(worker.account_holder_name ?? "").trim();
  if (mode === "banktransfer") return holder ? holder.substring(0, 100) : null;
  const n = holder || String(worker.full_name ?? "").trim();
  return n ? n.substring(0, 100) : null;
}

export function legacyBeneficiaryId(workerId: string): string {
  return `worker_${workerId.replace(/-/g, "").substring(0, 20)}`;
}

/** Deterministic per (worker, instrument): retries reuse the same ID, so no duplicates are created. ≤ 50 chars. */
export function targetBeneficiaryId(workerId: string, mode: "banktransfer" | "upi", instrumentHash: string): string {
  return `${legacyBeneficiaryId(workerId)}_${mode === "banktransfer" ? "b" : "u"}${instrumentHash.substring(0, 8)}`;
}

export type SyncPlan =
  | { action: "missing_fields"; error: string }
  | { action: "reuse_current" }
  | { action: "review_shared" }
  | { action: "defer_inflight" }
  | { action: "reuse_shared"; beneficiaryId: string }
  | { action: "register_target" };

export function planBeneficiarySync(i: {
  name: string | null;
  currentMatches: boolean;
  sharedOwner: { workerId: string; beneficiaryId: string | null } | null;
  sharedApproved: boolean;
  hasInflightPayout: boolean;
}): SyncPlan {
  if (!i.name) return { action: "missing_fields", error: "account_holder_name_missing" };
  if (i.currentMatches) return { action: "reuse_current" };
  if (i.sharedOwner && !i.sharedApproved) return { action: "review_shared" };
  if (i.hasInflightPayout) return { action: "defer_inflight" };
  if (i.sharedOwner?.beneficiaryId) return { action: "reuse_shared", beneficiaryId: i.sharedOwner.beneficiaryId };
  return { action: "register_target" };
}

export type FailureClass = "infrastructure" | "permanent" | "retryable";

/** Configuration/connectivity failures are not invalid worker details. */
export function classifyRegistrationFailure(error: unknown): FailureClass {
  const msg = String(error instanceof Error ? error.message : error ?? "").toLowerCase();
  if (/credentials|public.key|dns|resolve|econn|connection|timeout|timed out|network|tls|ssl|handshake|socket|fetch failed|http (401|403|429|5\d\d)/.test(msg)) return "infrastructure";
  if (/invalid|holder missing|account_holder_name_missing|missing|beneficiary_id_conflict/.test(msg)) return "permanent";
  return "retryable";
}

/** Permanent detail errors stop. Temporary outages retry indefinitely at bounded cadence. */
export function nextRetryState(currentCount: number, klass: FailureClass, nowMs = Date.now()): { retryCount: number; nextRetryAt: string | null } {
  if (klass === "permanent") return { retryCount: MAX_BENEFICIARY_RETRIES, nextRetryAt: null };
  const attempt = Math.min(currentCount + 1, MAX_BENEFICIARY_RETRIES - 1);
  const ms = BACKOFF_MINUTES[Math.min(attempt, BACKOFF_MINUTES.length - 1)] * 60_000;
  return { retryCount: attempt, nextRetryAt: new Date(nowMs + ms).toISOString() };
}
