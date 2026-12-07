import { encodeBase64, decodeBase64 } from "https://deno.land/std@0.224.0/encoding/base64.ts";
import { getWorkerPayoutMode, maskInstrumentForLogs, providerBankMatches, buildBeneficiaryInstrumentDetails, normalizeUpiId } from "./cashfree-payout.ts";
import {
  buildContactDetails, classifyRegistrationFailure, DEFER_MINUTES, INFLIGHT_PAYOUT_STATUSES, legacyBeneficiaryId, nextRetryState,
  planBeneficiarySync, registrationName, targetBeneficiaryId,
} from "./beneficiary-policy.ts";

/**
 * Cashfree beneficiary registration (rewritten 27 Nov 2026 after audit).
 *
 * Registration only: it never moves money, never marks bank details "verified"
 * (Cashfree accepting a beneficiary is not a bank check) and never DELETEs a
 * beneficiary. A new bank/UPI instrument gets its own deterministic ID; the worker
 * is switched to it only after Cashfree confirms it, so an existing (e.g. UPI)
 * beneficiary stays usable until the new one exists. Shared bank accounts are
 * flagged for Admin review; a switch is deferred while a Cashfree payout is in flight.
 */

export interface CashfreeCreds {
  baseUrl: string;
  apiVersion: string;
  clientId: string;
  clientSecret: string;
  publicKeyPem: string;
}

export type SyncOutcome = "created" | "reused" | "repaired" | "failed" | "deferred" | "review_required";

export interface SyncResult {
  outcome: SyncOutcome;
  beneficiary_id: string | null;
  payout_mode?: "banktransfer" | "upi";
  email_used: string | null;
  email_source: "real" | "none";
  address_used: string | null;
  address_source: "stored" | "none";
  cashfree_response?: unknown;
  error?: string;
  failure_class?: "infrastructure" | "permanent" | "retryable";
}

export function classifyBeneficiaryError(err: unknown): "infrastructure" | "permanent" | "retryable" {
  return classifyRegistrationFailure(err);
}

/** Legacy ID format (kept for existing beneficiaries and old callers). */
export function buildBeneficiaryId(workerId: string): string {
  return legacyBeneficiaryId(workerId);
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
/** Same hash the database uses for worker_payout_beneficiaries.bank_account_number_hash. */
async function hashBankAccount(accountNumber: string): Promise<string> {
  return sha256Hex(accountNumber.trim());
}

async function generateSignature(clientId: string, publicKeyPem: string): Promise<string> {
  const unixTs = Math.floor(Date.now() / 1000);
  const data = `${clientId}.${unixTs}`;
  const pemBody = publicKeyPem
    .replace(/-----BEGIN [^-]+-----/g, "")
    .replace(/-----END [^-]+-----/g, "")
    .replace(/\s+/g, "");
  if (!pemBody) throw new Error("CASHFREE_PUBLIC_KEY_PEM is empty or malformed");
  const derBytes = decodeBase64(pemBody);
  const der = new Uint8Array(derBytes.length);
  der.set(derBytes);
  const key = await crypto.subtle.importKey(
    "spki",
    der.buffer,
    { name: "RSA-OAEP", hash: "SHA-1" },
    false,
    ["encrypt"],
  );
  const encrypted = await crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    key,
    new TextEncoder().encode(data),
  );
  return encodeBase64(new Uint8Array(encrypted));
}

export async function authHeaders(creds: CashfreeCreds): Promise<HeadersInit> {
  return {
    "Content-Type": "application/json",
    "x-client-id": creds.clientId,
    "x-client-secret": creds.clientSecret,
    "x-api-version": creds.apiVersion,
    "x-request-id": crypto.randomUUID(),
    "X-Cf-Signature": await generateSignature(creds.clientId, creds.publicKeyPem),
  };
}

async function getBeneficiary(creds: CashfreeCreds, id: string): Promise<{ status: number; body: any }> {
  const res = await fetch(`${creds.baseUrl}/payout/beneficiary?beneficiary_id=${encodeURIComponent(id)}`, { method: "GET", headers: await authHeaders(creds) });
  const body = await res.json().catch(() => null);
  return { status: res.status, body };
}

function instrumentMatches(body: any, sel: { mode: string; accountNumber: string | null; ifsc: string | null; upiId: string | null }): boolean {
  if (!body) return false;
  if (sel.mode === "banktransfer") return !!(sel.accountNumber && sel.ifsc) && providerBankMatches(body, sel.accountNumber!, sel.ifsc!);
  const inst = body?.data?.beneficiary_instrument_details || body?.beneficiary_instrument_details;
  return !!sel.upiId && normalizeUpiId(inst?.vpa) === sel.upiId;
}

/** Another active worker with the same account + IFSC (and that worker's registered beneficiary, if any). */
async function findSharedBankOwner(supabase: any, workerId: string, account: string, ifsc: string, accountHash: string) {
  const { data: rows } = await supabase.from("workers")
    .select("id, bank_account_number, ifsc_code, cashfree_beneficiary_id, cashfree_beneficiary_instrument, deleted_at")
    .eq("ifsc_code", ifsc).neq("id", workerId).is("deleted_at", null).limit(200);
  const same = (rows || []).filter((r: any) => String(r.bank_account_number || "").replace(/\s+/g, "") === account);
  const { data: maps } = await supabase.from("worker_payout_beneficiaries").select("worker_id, beneficiary_id")
    .eq("provider", "cashfree").eq("bank_account_number_hash", accountHash).eq("bank_ifsc", ifsc).neq("worker_id", workerId);
  const mapped = (maps || [])[0];
  if (mapped) return { workerId: mapped.worker_id as string, beneficiaryId: mapped.beneficiary_id as string };
  if (same.length) {
    const reg = same.find((r: any) => r.cashfree_beneficiary_instrument === "bank" && r.cashfree_beneficiary_id);
    return { workerId: (reg || same[0]).id as string, beneficiaryId: (reg?.cashfree_beneficiary_id as string) || null };
  }
  return null;
}

async function hasInflightCashfreePayout(supabase: any, workerId: string): Promise<boolean> {
  const { count } = await supabase.from("worker_payouts").select("id", { count: "exact", head: true })
    .eq("worker_id", workerId).eq("provider", "cashfree").in("status", INFLIGHT_PAYOUT_STATUSES);
  return (count || 0) > 0;
}

async function upsertBeneficiaryMapping(supabase: any, a: { workerId: string; beneficiaryId: string; accountHash: string; ifsc: string }) {
  const { data: others } = await supabase.from("worker_payout_beneficiaries").select("worker_id")
    .eq("provider", "cashfree").eq("bank_account_number_hash", a.accountHash).eq("bank_ifsc", a.ifsc);
  const isShared = (others || []).some((r: any) => r.worker_id !== a.workerId);
  await supabase.from("worker_payout_beneficiaries").upsert({
    worker_id: a.workerId, provider: "cashfree", beneficiary_id: a.beneficiaryId,
    bank_account_number_hash: a.accountHash, bank_ifsc: a.ifsc, is_shared: isShared, updated_at: new Date().toISOString(),
  }, { onConflict: "worker_id,provider" });
  if (isShared) {
    await supabase.from("worker_payout_beneficiaries").update({ is_shared: true, updated_at: new Date().toISOString() })
      .eq("provider", "cashfree").eq("bank_account_number_hash", a.accountHash).eq("bank_ifsc", a.ifsc);
  }
}

/**
 * Register (or confirm) a worker's Cashfree beneficiary. Idempotent; never deletes.
 * `forceRepair` is accepted for old callers and only forces a fresh provider check.
 */
export async function syncCashfreeBeneficiary(opts: { supabase: any; worker: any; creds: CashfreeCreds; forceRepair?: boolean }): Promise<SyncResult> {
  const { supabase, worker, creds } = opts;
  const contact = buildContactDetails(worker);
  const base = {
    email_used: contact?.beneficiary_email ?? null, email_source: (contact?.beneficiary_email ? "real" : "none") as "real" | "none",
    address_used: contact?.beneficiary_address ?? null, address_source: (contact?.beneficiary_address ? "stored" : "none") as "stored" | "none",
  };
  const nowIso = () => new Date().toISOString();
  const fail = async (error: string, extra: Partial<SyncResult> = {}): Promise<SyncResult> => {
    await persistFailure(supabase, worker.id, error);
    await logStep(supabase, worker.id, "cashfree_beneficiary_create_failed", { error });
    return { outcome: "failed", beneficiary_id: worker.cashfree_beneficiary_id ?? null, ...base, error, ...extra };
  };

  const pm = getWorkerPayoutMode(worker);
  if (!pm.ok) return fail(`invalid payout details: ${pm.error}`);
  const sel = pm.selection;
  const name = registrationName(sel.mode, worker);
  const currentId: string | null = worker.cashfree_beneficiary_id || null;
  await logStep(supabase, worker.id, "cashfree_beneficiary_create_started", { payout_mode: sel.mode, current_beneficiary_id: currentId });

  const isBank = sel.mode === "banktransfer";
  const accountHash = isBank ? await hashBankAccount(sel.accountNumber!) : null;
  const instrumentHash = await sha256Hex(isBank ? `${sel.accountNumber}|${sel.ifsc}` : `upi|${sel.upiId}`);
  const targetId = targetBeneficiaryId(worker.id, sel.mode, instrumentHash);

  // 1. Does the worker's current beneficiary already carry this exact instrument?
  let currentMatches = false;
  if (currentId && name) {
    const cur = await getBeneficiary(creds, currentId);
    if (cur.status !== 200 && cur.status !== 404) return fail(`Beneficiary lookup failed (HTTP ${cur.status})`);
    currentMatches = cur.status === 200 && instrumentMatches(cur.body, sel);
  }
  const sharedOwner = isBank && !currentMatches ? await findSharedBankOwner(supabase, worker.id, sel.accountNumber!, sel.ifsc!, accountHash!) : null;
  const switching = !currentMatches;
  const plan = planBeneficiarySync({
    name, currentMatches, sharedOwner,
    sharedApproved: !!worker.cashfree_shared_bank_approved_at,
    hasInflightPayout: switching && !!currentId ? await hasInflightCashfreePayout(supabase, worker.id) : false,
  });

  const markRegistered = async (id: string, outcome: SyncOutcome, extra: Record<string, unknown> = {}): Promise<SyncResult> => {
    await supabase.from("workers").update({
      cashfree_beneficiary_id: id, cashfree_beneficiary_status: "synced",
      cashfree_beneficiary_instrument: isBank ? "bank" : "upi",
      cashfree_beneficiary_email: base.email_used, cashfree_beneficiary_address: base.address_used,
      cashfree_beneficiary_synced_at: nowIso(), cashfree_beneficiary_last_attempt_at: nowIso(),
      cashfree_beneficiary_last_error: null, cashfree_beneficiary_retry_count: 0, cashfree_beneficiary_next_retry_at: null,
    }).eq("id", worker.id);
    if (isBank) await upsertBeneficiaryMapping(supabase, { workerId: worker.id, beneficiaryId: id, accountHash: accountHash!, ifsc: sel.ifsc! });
    await logStep(supabase, worker.id, "cashfree_beneficiary_create_success", { beneficiary_id: id, outcome, payout_mode: sel.mode, previous_beneficiary_id: currentId, ...extra });
    return { outcome, beneficiary_id: id, payout_mode: sel.mode, ...base };
  };

  switch (plan.action) {
    case "missing_fields":
      return fail(`${plan.error}: bank registration needs the account holder name`);
    case "reuse_current":
      return markRegistered(currentId!, "reused");
    case "review_shared": {
      const reason = "shared_bank_account";
      await supabase.from("workers").update({
        cashfree_beneficiary_status: "review_required", cashfree_review_reason: reason, cashfree_review_flagged_at: nowIso(),
        cashfree_review_related_worker_id: sharedOwner!.workerId, cashfree_beneficiary_last_attempt_at: nowIso(),
        cashfree_beneficiary_last_error: "Same bank account as another worker — waiting for Admin review",
        cashfree_beneficiary_next_retry_at: null,
      }).eq("id", worker.id);
      await logStep(supabase, worker.id, "cashfree_beneficiary_review_flagged", { reason, related_worker_id: sharedOwner!.workerId });
      await raiseReviewAlert(supabase, worker, reason, sharedOwner!.workerId);
      return { outcome: "review_required", beneficiary_id: currentId, payout_mode: sel.mode, ...base, error: reason };
    }
    case "defer_inflight": {
      await supabase.from("workers").update({
        cashfree_beneficiary_status: "pending", cashfree_beneficiary_last_attempt_at: nowIso(),
        cashfree_beneficiary_last_error: "deferred_inflight_payout",
        cashfree_beneficiary_next_retry_at: new Date(Date.now() + DEFER_MINUTES * 60_000).toISOString(),
      }).eq("id", worker.id);
      await logStep(supabase, worker.id, "cashfree_beneficiary_deferred", { reason: "inflight_cashfree_payout", current_beneficiary_id: currentId });
      return { outcome: "deferred", beneficiary_id: currentId, payout_mode: sel.mode, ...base };
    }
    case "reuse_shared": {
      const other = await getBeneficiary(creds, plan.beneficiaryId);
      if (other.status !== 200 || !instrumentMatches(other.body, sel)) return fail("shared_bank_beneficiary_not_verified");
      return markRegistered(plan.beneficiaryId, "reused", { shared_with_worker_id: sharedOwner!.workerId, admin_approved: true });
    }
    case "register_target": {
      const existing = await getBeneficiary(creds, targetId);
      if (existing.status === 200) {
        if (instrumentMatches(existing.body, sel)) return markRegistered(targetId, "reused");
        return fail("beneficiary_id_conflict: provider record does not match these details");
      }
      if (existing.status !== 404) return fail(`Beneficiary lookup failed (HTTP ${existing.status})`);
      const payload: Record<string, unknown> = {
        beneficiary_id: targetId, beneficiary_name: name,
        beneficiary_instrument_details: buildBeneficiaryInstrumentDetails(sel),
      };
      if (contact) payload.beneficiary_contact_details = contact;
      console.log(`[cashfree-beneficiary] CREATE worker=${worker.id}`, JSON.stringify({ beneficiary_id: targetId, payout_mode: sel.mode, instrument: maskInstrumentForLogs(sel), contact_fields: Object.keys(contact || {}) }));
      const res = await fetch(`${creds.baseUrl}/payout/beneficiary`, { method: "POST", headers: await authHeaders(creds), body: JSON.stringify(payload) });
      const data = await res.json().catch(() => ({}));
      if (res.ok) return markRegistered(targetId, "created");
      const reason = String((data as any)?.message || (data as any)?.code || JSON.stringify(data)).substring(0, 300);
      const dup = res.status === 409 || /already\s+exists/i.test(reason);
      if (dup) {
        // A concurrent trigger/retry may have just created this exact target.
        const confirmed = await getBeneficiary(creds, targetId);
        if (confirmed.status === 200 && instrumentMatches(confirmed.body, sel)) return markRegistered(targetId, "reused");
        if (confirmed.status !== 200 && confirmed.status !== 404) return fail(`Beneficiary lookup failed (HTTP ${confirmed.status})`);
      }
      if (dup && isBank) {
        // Bank already registered in Cashfree under some other ID: never guess or delete — Admin reviews.
        await supabase.from("workers").update({
          cashfree_beneficiary_status: "review_required", cashfree_review_reason: "provider_duplicate_bank",
          cashfree_review_flagged_at: nowIso(), cashfree_beneficiary_last_attempt_at: nowIso(),
          cashfree_beneficiary_last_error: `Cashfree says this bank account is already registered: ${reason}`.substring(0, 500),
          cashfree_beneficiary_next_retry_at: null,
        }).eq("id", worker.id);
        await logStep(supabase, worker.id, "cashfree_beneficiary_review_flagged", { reason: "provider_duplicate_bank", http_status: res.status });
        await raiseReviewAlert(supabase, worker, "provider_duplicate_bank", null);
        return { outcome: "review_required", beneficiary_id: currentId, payout_mode: sel.mode, ...base, error: "provider_duplicate_bank" };
      }
      return fail(`Cashfree beneficiary create failed (HTTP ${res.status}): ${reason}`.substring(0, 500), { cashfree_response: data });
    }
  }
}

/** Retry bookkeeping shared by every caller. Only failures change it; success is reset in markRegistered. */
export async function recordSyncFailure(supabase: any, worker: any, result: SyncResult) {
  if (result.outcome !== "failed") return;
  const klass = result.failure_class ?? classifyBeneficiaryError(result.error);
  const s = nextRetryState(Number(worker.cashfree_beneficiary_retry_count || 0), klass);
  await supabase.from("workers").update({
    cashfree_beneficiary_status: "failed",
    cashfree_beneficiary_retry_count: s.retryCount, cashfree_beneficiary_next_retry_at: s.nextRetryAt,
    cashfree_beneficiary_last_error: `[${klass}] ${result.error || "unknown"}`.substring(0, 500),
  }).eq("id", worker.id);
}

async function raiseReviewAlert(supabase: any, worker: any, reason: string, relatedWorkerId: string | null) {
  try {
    const { data: open } = await supabase.from("ops_alerts").select("id").eq("entity_type", "worker").eq("entity_id", worker.id)
      .eq("alert_type", "beneficiary_review_required").eq("status", "open").maybeSingle();
    if (open?.id) return;
    await supabase.from("ops_alerts").insert({
      entity_type: "worker", entity_id: worker.id, alert_type: "beneficiary_review_required", severity: "warning", status: "open",
      title: `Bank account needs review: ${worker.full_name || worker.id}`,
      message: reason === "shared_bank_account"
        ? "This worker's bank account is the same as another worker's. Approve or reject it on the worker's page before payouts are registered."
        : "Cashfree reports this bank account is already registered. Check it on the worker's page.",
      recommended_action: "Open Worker Details → Bank details verification → Approve or Reject.",
      metadata: { worker_id: worker.id, reason, related_worker_id: relatedWorkerId },
    });
  } catch (e) {
    console.warn("[cashfree-beneficiary] review alert failed:", (e as Error).message);
  }
}

/** Columns every caller must select for syncCashfreeBeneficiary. */
export const BENEFICIARY_WORKER_COLUMNS =
  "id, full_name, phone, upi_id, payout_ready, account_holder_name, bank_account_number, ifsc_code, bank_name, bank_details_verified, payout_email, payout_address, cashfree_beneficiary_id, cashfree_beneficiary_status, cashfree_beneficiary_instrument, cashfree_beneficiary_retry_count, cashfree_shared_bank_approved_at, deleted_at";

async function persistFailure(supabase: any, workerId: string, error: string) {
  try {
    await supabase.from("workers").update({
      cashfree_beneficiary_status: "failed",
      cashfree_beneficiary_last_error: error.substring(0, 500),
      cashfree_beneficiary_last_attempt_at: new Date().toISOString(),
    }).eq("id", workerId);
  } catch (e) {
    console.error("[cashfree-beneficiary] Failed to persist failure status:", e);
  }
}

async function logStep(supabase: any, workerId: string, action: string, details: Record<string, unknown>) {
  try {
    await supabase.from("worker_payout_audit_log").insert({ worker_id: workerId, action, details });
    console.log(`[cashfree-beneficiary] step=${action} worker=${workerId}`, JSON.stringify(details));
  } catch (e) {
    console.error(`[cashfree-beneficiary] step log failed (${action}):`, (e as Error).message);
  }
}

export function loadCashfreeCreds(): CashfreeCreds | { error: string } {
  const clientId = Deno.env.get("CASHFREE_CLIENT_ID");
  const clientSecret = Deno.env.get("CASHFREE_CLIENT_SECRET");
  const publicKeyPem = Deno.env.get("CASHFREE_PUBLIC_KEY_PEM");
  const baseUrl = Deno.env.get("CASHFREE_PAYOUT_BASE_URL") || "https://sandbox.cashfree.com";
  const apiVersion = Deno.env.get("CASHFREE_API_VERSION") || "2024-01-01";
  if (!clientId || !clientSecret || !publicKeyPem) {
    return { error: "Cashfree credentials missing (CASHFREE_CLIENT_ID, CASHFREE_CLIENT_SECRET, CASHFREE_PUBLIC_KEY_PEM)" };
  }
  return { clientId, clientSecret, publicKeyPem, baseUrl, apiVersion };
}