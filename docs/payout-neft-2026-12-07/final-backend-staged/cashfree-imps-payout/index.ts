// Cashfree IMPS payout programme sender (26 Nov 2026).
// Actions (service / internal key / admin only):
//   send        {payout_id}   one instant or daily-batch payout
//   send_daily  {batch_date?} all prepared 7 PM batch payouts (default: latest prepared batch)
//   sync        {limit?}      reconcile in-flight Cashfree payouts (status + first-10 counter)
//   balance     {}            read wallet balance, snapshot, low-balance alert
// Money moves only if all three hard-stop locks are ON and cashfree_imps_enabled is ON.
// Never touches pre-cutoff, frozen or RazorpayX payouts. Low balance → hold + alert, never paid, never fallback.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.4";
import { gatePayoutCaller } from "../_shared/payout-caller-auth.ts";
import { loadCashfreeCreds, type CashfreeCreds } from "../_shared/cashfree-beneficiary.ts";
import { getBalancePaise, getTransferStatus, hasSufficientBalance, sendImps } from "../_shared/cashfree-imps.ts";
import { runBeneficiaryPreflight } from "../_shared/beneficiary-preflight.ts";
import { classifyFailure, retryBlockReason, type GenericInvestigation } from "../_shared/payout-recovery-policy.ts";
import { ImpsActionSchema, reconcileImps } from "../_shared/imps-reconciliation.ts";
import { mapCashfreeStatus } from "../_shared/cashfree-webhook.ts";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { bankExecutionAllowed } from "../_shared/payout-hard-stop.ts";

const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
// deno-lint-ignore no-explicit-any
type Db = any;

async function snapshotBalance(db: Db, creds: CashfreeCreds, source: string) {
  const avail = await getBalancePaise(creds);
  const { data: inflight } = await db.from("worker_payouts").select("payout_amount").eq("provider", "cashfree").in("status", ["initiating", "processing"]);
  const inFlight = Math.round((inflight ?? []).reduce((s: number, r: { payout_amount: number }) => s + Number(r.payout_amount) * 100, 0));
  await db.from("cashfree_balance_snapshots").insert({ available_paise: avail, in_flight_paise: inFlight, source });
  return { avail, inFlight };
}

async function sendOne(db: Db, creds: CashfreeCreds, payoutId: string, balanceCache: { avail?: number }, adminExplicit = false) {
  const { data: pre, error } = await db.rpc("imps_prepare_send", { _payout_id: payoutId });
  if (error) return { payout_id: payoutId, result: "error", error: error.message };
  if (!pre?.ok) {
    if (["beneficiary_not_ready", "provider_disabled", "insufficient_balance"].includes(pre?.reason))
      await db.rpc("imps_hold_payout", { _payout_id: payoutId, _reason: pre.reason, _detail: {} });
    return { payout_id: payoutId, result: "skipped", reason: pre?.reason };
  }
  const gate = await bankExecutionAllowed(db);
  if (!gate.allowed) return { payout_id: payoutId, result: "blocked", reason: `bank_execution_disabled:${gate.reason}` };

  // Mandatory beneficiary preflight (ADMIN-PAYOUT-RETRY-0712): Cashfree must confirm the beneficiary
  // exists and matches the worker's current bank. Unreachable/mismatch → hold, never send.
  const { data: pw } = await db.from("worker_payouts").select("worker_id").eq("id", payoutId).single();
  const pf = await runBeneficiaryPreflight(db, creds, pw?.worker_id, pre.beneficiary_id ?? null);
  if (pf.reason !== "ok") {
    await db.rpc("imps_hold_payout", { _payout_id: payoutId, _reason: "beneficiary_not_ready", _detail: { preflight: pf.reason, ...pf.detail } });
    return { payout_id: payoutId, result: "held", reason: `beneficiary_preflight:${pf.reason}` };
  }

  // Only the actual transfer + ₹6 + GST must be covered; the low-balance warning level never blocks a payout.
  if (balanceCache.avail === undefined) balanceCache.avail = await getBalancePaise(creds);
  if (!hasSufficientBalance(balanceCache.avail, pre.in_flight_paise, pre.company_expense_paise)) {
    await db.rpc("imps_hold_payout", { _payout_id: payoutId, _reason: "insufficient_balance",
      _detail: { available_paise: balanceCache.avail, in_flight_paise: pre.in_flight_paise, needed_paise: pre.company_expense_paise } });
    return { payout_id: payoutId, result: "held", reason: "insufficient_balance" };
  }
  // Central Cashfree transfer method (ADMIN-PAYOUT-NEFT-0712). Unknown → hold with the reason; no IMPS fallback.
  const { data: ms } = await db.from("payout_programme_settings").select("cashfree_transfer_method").eq("id", 1).single();
  const method = ms?.cashfree_transfer_method === "neft" && pre.transfer_mode !== "upi" ? "neft" : null;
  if (!method) {
    await db.rpc("imps_hold_payout", { _payout_id: payoutId, _reason: "transfer_method_unavailable", _detail: { configured: ms?.cashfree_transfer_method ?? null } });
    return { payout_id: payoutId, result: "held", reason: "transfer_method_unavailable" };
  }
  // Rollout gate (off / controlled Admin test sends / automatic), checked last so a refused send never burns a test slot.
  const { data: auth, error: aErr } = await db.rpc("imps_authorize_send", { _payout_id: payoutId, _admin_explicit: adminExplicit });
  if (aErr || !auth?.ok) return { payout_id: payoutId, result: "blocked", reason: auth?.reason ?? "rollout_check_failed" };

  const { data: claim, error: cErr } = await db.rpc("claim_payout_for_initiation", { _payout_id: payoutId, _source: "cashfree_imps" });
  const row = Array.isArray(claim) ? claim[0] : claim;
  if (cErr || !row?.idempotency_key) return { payout_id: payoutId, result: "not_claimed", error: cErr?.message ?? null };

  const transferId = row.idempotency_key as string;
  const mode = "neft" as const;
  let res;
  try {
    res = await sendImps(db, creds, { transferId, beneficiaryId: pre.beneficiary_id, amountPaise: pre.amount_paise, remarks: "Didi Now payout", mode });
  } catch (e) {
    // Unknown outcome: leave 'initiating'; sync resolves by transfer_id. Never resend blindly.
    await db.from("ops_alerts").insert({ entity_type: "worker_payout", entity_id: payoutId, alert_type: "imps_send_unknown", severity: "warning",
      title: "IMPS send outcome unknown", message: `Will reconcile by transfer ${transferId}: ${(e as Error).message}`.slice(0, 500) });
    return { payout_id: payoutId, result: "unknown", transfer_id: transferId };
  }
  const cfStatus = String(res.body?.status || "");
  if (res.httpStatus >= 200 && res.httpStatus < 300) {
    const { error: sentError } = await db.rpc("imps_record_sent", { _payout_id: payoutId, _transfer_id: transferId, _cf_ref: String(res.body?.cf_transfer_id || ""),
      _cf_status: cfStatus, _fee_paise: pre.fee_paise, _gst_paise: pre.gst_paise, _response: { ...(res.body ?? {}), _requested_mode: mode } });
    if (sentError) return { payout_id: payoutId, result: "unknown", transfer_id: transferId };
    if (mapCashfreeStatus(cfStatus) !== "processing") await db.rpc("imps_apply_provider_status", {
      _transfer_ref: transferId, _status: mapCashfreeStatus(cfStatus), _utr: String(res.body?.transfer_utr || ""), _reason: cfStatus,
      _event_key: null, _detail: { source: "verified_send_response" },
    });
    balanceCache.avail -= pre.company_expense_paise;
    return { payout_id: payoutId, result: "sent", transfer_id: transferId, cf_status: cfStatus };
  }
  // HTTP errors (especially 409/429/5xx) are not evidence that no debit occurred.
  // Keep the attempt unresolved and its slot reserved; reconcile, never blindly retry.
  await db.from("ops_alerts").insert({ entity_type: "worker_payout", entity_id: payoutId, alert_type: "imps_send_unknown", severity: "warning",
    title: "IMPS outcome needs reconciliation", message: `Cashfree HTTP ${res.httpStatus}; checking the original transfer reference, not resending.` });
  return { payout_id: payoutId, result: "unknown", http: res.httpStatus, transfer_id: transferId };
}

// Strictly read-only recovery check (ADMIN-PAYOUT-RETRY-0712): GET transfer status + GET beneficiary.
// Writes nothing — the confirmed-failed outcome is recorded only on the guarded retry path.
async function recoveryCheck(db: Db, creds: CashfreeCreds, payoutId: string) {
  const { data: p } = await db.from("worker_payouts").select("id, worker_id, status, provider, failure_reason, retry_count, payout_method").eq("id", payoutId).maybeSingle();
  if (!p) return { payout_id: payoutId, result: "not_found" };
  const { data: att } = await db.from("worker_payout_attempts").select("id, attempt_no, idempotency_key").eq("payout_id", payoutId).order("attempt_no", { ascending: false }).limit(1).maybeSingle();
  let transfer: { status: string; provider_status: string; mapped: string; reason: string; http: number | null; transfer_mode: string | null; utr: string | null;
    status_code?: string | null; status_description?: string | null; cf_transfer_id?: string | null } =
    { status: "", provider_status: "", mapped: "unknown", reason: "", http: null, transfer_mode: null, utr: null };
  if (att?.idempotency_key) {
    try {
      const t = await getTransferStatus(creds, att.idempotency_key);
      const code = String(t.body?.status_code || t.status || "");
      transfer = { status: code, provider_status: t.status, mapped: t.httpStatus === 200 ? mapCashfreeStatus(t.status) : "unknown", reason: t.reason,
        http: t.httpStatus, transfer_mode: t.body?.transfer_mode ?? null, utr: t.utr || null,
        status_code: t.body?.status_code ?? null, status_description: t.body?.status_description ?? null, cf_transfer_id: t.body?.cf_transfer_id ?? null };
    } catch { transfer.mapped = "unknown"; }
  }
  const pf = await runBeneficiaryPreflight(db, creds, p.worker_id, null);
  const failureCode = transfer.mapped === "failed" ? (transfer.status_code || transfer.status || p.failure_reason) : p.failure_reason;
  return { payout_id: payoutId, result: "checked", payout_status: p.status, attempt_id: att?.id ?? null, attempt_no: att?.attempt_no ?? 0,
    requested_method: p.payout_method, transfer, failure_class: classifyFailure(failureCode), failure_code: failureCode, preflight: pf.reason, preflight_detail: pf.detail };
}

// Append-only record of exactly what Cashfree returned (never invented). Only HTTP-200 answers are stored.
// deno-lint-ignore no-explicit-any
async function persistProviderCheck(db: Db, check: any, source: string) {
  if (!check?.attempt_id || check.transfer?.http !== 200) return false;
  const t = check.transfer;
  const { error } = await db.from("worker_payout_provider_checks").insert({ payout_id: check.payout_id, attempt_id: check.attempt_id, source,
    http_status: t.http, provider_status: t.provider_status || null, provider_status_code: t.status_code ?? null,
    provider_status_description: t.status_description ?? null, provider_reference: t.cf_transfer_id ?? null, provider_utr: t.utr,
    requested_method: check.requested_method ?? null, actual_method: t.transfer_mode });
  return !error;
}

// Automatic Retry (only when the Admin switch is ON and payouts are Automatic). One payout per run, after reconciliation.
// Fresh Cashfree check → persisted → DB scheduler applies exact-code, 5/15/60, max-3, in-flight and coverage guards.
async function autoRetryStep(db: Db, creds: CashfreeCreds) {
  const { data: s } = await db.from("payout_programme_settings").select("failed_retry_auto_enabled, rollout_mode").eq("id", 1).maybeSingle();
  if (s?.failed_retry_auto_enabled !== true || s?.rollout_mode !== "automatic") return { skipped: "auto_retry_off" };
  const { data: failed } = await db.from("worker_payouts").select("id").eq("provider", "cashfree").eq("status", "failed").eq("payout_source", "system")
    .is("frozen_at", null).gte("created_at", "2026-12-03T20:51:59Z").lt("retry_count", 3).order("updated_at").limit(3);
  for (const f of failed ?? []) {
    const check = await recoveryCheck(db, creds, f.id);
    if (!(await persistProviderCheck(db, check, "reconcile"))) continue;
    if (check.transfer?.mapped === "failed" && check.failure_class === "transient" && check.preflight === "ok")
      await db.rpc("record_confirmed_failed_attempt", { _attempt_id: check.attempt_id, _evidence: { ...check.transfer, source: "auto_retry_check", checked_at: new Date().toISOString() } });
  }
  const { data: scheduled, error } = await db.rpc("auto_schedule_failed_payout_retries");
  if (error) return { error: "schedule_failed" };
  const { data: due } = await db.from("worker_payouts").select("id").eq("provider", "cashfree").eq("status", "retry_scheduled")
    .like("retry_stage", "recovery_retry_%").lte("next_retry_at", new Date().toISOString()).order("next_retry_at").limit(1);
  const sent = [];
  for (const r of due ?? []) sent.push(await sendOne(db, creds, r.id, {}));
  return { scheduled: scheduled ?? 0, sent };
}

// One authorised internal ₹100 test (ADMIN-IMPS-LIVE-TEST-0412). Admin only, one attempt, never retried.
async function sendInternalTest(db: Db, creds: CashfreeCreds, payoutId: string) {
  const gate = await bankExecutionAllowed(db);
  if (!gate.allowed) return { result: "blocked", reason: `bank_execution_disabled:${gate.reason}` };
  const { data: s } = await db.from("payout_programme_settings").select("imps_fee_paise, gst_bps").eq("id", 1).single();
  const fee = Number(s?.imps_fee_paise ?? 0), gst = Math.round(fee * Number(s?.gst_bps ?? 0) / 10000);
  const { avail, inFlight } = await snapshotBalance(db, creds, "internal_test_precheck");
  if (!hasSufficientBalance(avail, inFlight, 10000 + fee + gst)) return { result: "blocked", reason: "insufficient_balance", available_paise: avail };
  const { data: claim, error } = await db.rpc("claim_internal_test_payout", { _payout_id: payoutId });
  const row = Array.isArray(claim) ? claim[0] : claim;
  if (error || !row?.idempotency_key) return { result: "not_claimed", error: error?.message ?? null };
  const transferId = row.idempotency_key as string;
  let res;
  try {
    res = await sendImps(db, creds, { transferId, beneficiaryId: row.beneficiary_id, amountPaise: 10000, remarks: "Didi Now test", mode: "neft" });
  } catch (e) {
    await db.from("ops_alerts").insert({ entity_type: "worker_payout", entity_id: payoutId, alert_type: "imps_send_unknown", severity: "warning",
      title: "Internal test outcome unknown", message: `Reconcile ${transferId}; never resend: ${(e as Error).message}`.slice(0, 500) });
    return { result: "unknown", transfer_id: transferId };
  }
  const cfStatus = String(res.body?.status || "");
  if (res.httpStatus >= 200 && res.httpStatus < 300) {
    await db.rpc("imps_record_sent", { _payout_id: payoutId, _transfer_id: transferId, _cf_ref: String(res.body?.cf_transfer_id || ""),
      _cf_status: cfStatus, _fee_paise: fee, _gst_paise: gst, _response: res.body ?? {} });
    if (mapCashfreeStatus(cfStatus) !== "processing") await db.rpc("imps_apply_provider_status", {
      _transfer_ref: transferId, _status: mapCashfreeStatus(cfStatus), _utr: String(res.body?.transfer_utr || ""), _reason: cfStatus,
      _event_key: null, _detail: { source: "verified_send_response" } });
    return { result: "sent", transfer_id: transferId, cf_status: cfStatus };
  }
  await db.from("ops_alerts").insert({ entity_type: "worker_payout", entity_id: payoutId, alert_type: "imps_send_unknown", severity: "warning",
    title: "Internal test needs reconciliation", message: `Cashfree HTTP ${res.httpStatus}; not resending.` });
  return { result: "unknown", http: res.httpStatus, transfer_id: transferId };
}

// Releases holds whose cause is gone (bank now ready, wallet topped up, provider on) and sends what is waiting.
// Daily-path payouts only exist after their 7 PM preparation, so this never sends daily earnings early.
async function sendWaiting(db: Db, creds: CashfreeCreds, onlyType: string | null) {
  const { data: rows, error } = await db.rpc("imps_recoverable_payouts", { _limit: 200 });
  if (error) throw new Error("recovery_list_failed");
  const cache: { avail?: number } = {};
  const results = [];
  for (const r of (rows ?? []) as { payout_id: string; payout_type: string }[]) {
    if (onlyType && r.payout_type !== onlyType) continue;
    const res = await sendOne(db, creds, r.payout_id, cache);
    results.push(res);
    if (res.result === "held" && res.reason === "insufficient_balance") break; // wallet empty: stop, retry next run
    if (res.result === "blocked") break; // switches off / rollout not automatic
  }
  return { attempted: results.length, results };
}

async function recoverHeld(db: Db, creds: CashfreeCreds) {
  const { data: s } = await db.from("payout_programme_settings").select("cashfree_imps_enabled, rollout_mode").eq("id", 1).single();
  if (!s?.cashfree_imps_enabled || s.rollout_mode !== "automatic") return { skipped: "not_automatic" };
  const gate = await bankExecutionAllowed(db);
  if (!gate.allowed) return { skipped: "bank_execution_disabled" };
  // Owner policy (3 Dec 2026): every completed booking is paid instantly by Cashfree (bank IMPS or UPI); sync sends anything waiting.
  return await sendWaiting(db, creds, null);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return json({ error: "configuration_missing" }, 503);
  const db = createClient(url, key);
  const g = await gatePayoutCaller("cashfree-imps-payout", req, db, corsHeaders);
  if (g.denied) return g.denied;

  const parsed = ImpsActionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "invalid_request", details: parsed.error.flatten().fieldErrors }, 400);
  const body = parsed.data;
  const action = body.action;
  const credsOrErr = loadCashfreeCreds();
  if ("error" in credsOrErr) return json({ error: credsOrErr.error }, 500);
  const creds = credsOrErr;

  try {
    if (action === "configuration") return json({ ok: true,
      production_host: ["api.cashfree.com", "payout-api.cashfree.com"].includes(new URL(creds.baseUrl).hostname),
      credentials_present: true, api_version_supported: creds.apiVersion === "2024-01-01",
      payout_mode_live: (Deno.env.get("PAYOUT_MODE") || "test").toLowerCase() === "live",
      edge_bank_execution_enabled: Deno.env.get("PAYOUT_BANK_EXECUTION") === "enabled",
      webhook_secret_available: Boolean(Deno.env.get("CASHFREE_WEBHOOK_SECRET") || Deno.env.get("CASHFREE_CLIENT_SECRET")),
    });
    if (action === "balance") {
      const b = await snapshotBalance(db, creds, "balance_check");
      const { data: s } = await db.from("payout_programme_settings").select("low_balance_alert_paise").eq("id", 1).single();
      const low = b.avail - b.inFlight < Number(s?.low_balance_alert_paise ?? 500000);
      if (low) {
        const { data: open } = await db.from("ops_alerts").select("id").eq("alert_type", "cashfree_low_balance").eq("status", "open").limit(1);
        if (!open?.length) await db.from("ops_alerts").insert({ entity_type: "system", alert_type: "cashfree_low_balance", severity: "warning",
          title: "Cashfree payout balance is low", message: `Available ₹${(b.avail / 100).toFixed(2)}, in flight ₹${(b.inFlight / 100).toFixed(2)}.` });
      }
      return json({ ok: true, available_paise: b.avail, in_flight_paise: b.inFlight, low });
    }
    if (body.action === "sync") {
      const results = await reconcileImps(db, creds, body.limit ?? 50);
      if (results.some((r) => ["rate_limited", "status_error", "reconciliation_failed"].includes(String(r.result))))
        return json({ ok: false, results, recovery: { skipped: "reconciliation_unconfirmed" } });
      const { error } = await db.rpc("imps_v2_reassess");
      if (error) throw new Error("reassessment_failed");
      const recovery = await recoverHeld(db, creds);
      return json({ ok: true, results, recovery, auto_retry: await autoRetryStep(db, creds) });
    }
    // Read-only Admin checks run BEFORE reconciliation/reassessment so they cannot change any record.
    if (body.action === "recovery_check" || body.action === "beneficiary_check") {
      if (g.caller?.kind !== "admin") return json({ error: "admin_required" }, 403);
      if (body.action === "recovery_check") {
        // Append-only record of exactly what Cashfree answered (no payout/ledger change); retries still re-check.
        const check = await recoveryCheck(db, creds, body.payout_id);
        const persisted = await persistProviderCheck(db, check, "recovery_check");
        return json({ ...check, persisted });
      }
      return json({ result: "checked", worker_id: body.worker_id, ...(await runBeneficiaryPreflight(db, creds, body.worker_id, null)) });
    }
    // Every initiation path reconciles first. Errors/throttles cannot authorize a new debit.
    const reconciled = await reconcileImps(db, creds, 50);
    if (reconciled.some((r) => ["rate_limited", "status_error", "reconciliation_failed"].includes(String(r.result))))
      return json({ result: "held", reason: "reconciliation_unconfirmed" }, 409);
    const { error: reassessError } = await db.rpc("imps_v2_reassess");
    if (reassessError) throw new Error("reassessment_failed");
    if (body.action === "recovery_retry") {
      if (g.caller?.kind !== "admin") return json({ error: "admin_required" }, 403);
      const check = await recoveryCheck(db, creds, body.payout_id);
      const inv: GenericInvestigation | null = body.investigation ?? null;
      const blocked = retryBlockReason(check, inv);
      if (blocked) return json({ ...check, result: "retry_refused", reason: blocked }, 409);
      if (!(await persistProviderCheck(db, check, "recovery_check"))) return json({ ...check, result: "retry_refused", reason: "provider_check_not_recorded" }, 409);
      // Provider confirmed FAILED/REJECTED: record it on the attempt ledger so _payout_retry_safe allows a new attempt.
      const { error: rErr } = await db.rpc("record_confirmed_failed_attempt", { _attempt_id: check.attempt_id,
        _evidence: { ...check.transfer, checked_at: new Date().toISOString(), admin_id: g.caller.userId ?? null } });
      if (rErr) return json({ ...check, result: "retry_refused", reason: "failed_outcome_not_recorded" }, 409);
      const { data: sch, error: sErr } = await db.rpc("admin_schedule_failed_payout_retry", { _payout_id: body.payout_id, _admin_id: g.caller.userId ?? null, _evidence: { check, investigation: inv } });
      if (sErr || !sch?.ok) return json({ ...check, result: "retry_refused", reason: sch?.reason ?? sErr?.message ?? "schedule_failed" }, 409);
      return json({ ...check, retry: await sendOne(db, creds, body.payout_id, {}, true) });
    }
    if (body.action === "send") {
      return json(await sendOne(db, creds, body.payout_id, {}, g.caller?.kind === "admin"));
    }
    if (body.action === "send_internal_test") {
      if (g.caller?.kind !== "admin") return json({ error: "admin_required" }, 403);
      return json(await sendInternalTest(db, creds, body.payout_id));
    }
    if (body.action === "send_daily") {
      // The 7 PM callback prepares and then sends in order; no separate-job race.
      const { error: prepError } = await db.rpc("prepare_due_daily_settlement");
      if (prepError) throw new Error("daily_preparation_failed");
      // Every waiting programme payout from any batch day (not only the latest) — nobody is silently skipped.
      return json({ ok: true, ...(await sendWaiting(db, creds, null)) });
    }
    return json({ error: "unknown_action" }, 400);
  } catch (e) {
    console.error("[cashfree-imps-payout]", (e as Error).message);
    return json({ error: (e as Error).message }, 500);
  }
});
