import { z } from "npm:zod@3.25.76";
import { getTransferStatus } from "./cashfree-imps.ts";
import type { CashfreeCreds } from "./cashfree-beneficiary.ts";
import { mapCashfreeStatus } from "./cashfree-webhook.ts";

export const IMPS_SCHEDULE = { daily: "30 14 * * *", reconciliation: "*/5 * * * *", runsPerDay: 288 };
export const ImpsActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("balance") }).strict(),
  z.object({ action: z.literal("configuration") }).strict(),
  z.object({ action: z.literal("sync"), limit: z.number().int().min(1).max(50).optional() }).strict(),
  z.object({ action: z.literal("send"), payout_id: z.string().uuid() }).strict(),
  z.object({ action: z.literal("send_internal_test"), payout_id: z.string().uuid() }).strict(),
  z.object({ action: z.literal("recovery_check"), payout_id: z.string().uuid() }).strict(),
  z.object({ action: z.literal("recovery_retry"), payout_id: z.string().uuid(),
    investigation: z.object({ outcome: z.string().max(1000), evidence: z.string().max(500), confirmed: z.boolean() }).strict().optional() }).strict(),
  z.object({ action: z.literal("beneficiary_check"), worker_id: z.string().uuid() }).strict(),
  z.object({ action: z.literal("send_daily"), batch_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }).strict(),
]);

export function retryDelaySeconds(value: string | null, now = Date.now()): number {
  const seconds = value && /^\d+$/.test(value) ? Number(value) : value ? (Date.parse(value) - now) / 1000 : 300;
  return Math.min(86400, Math.max(300, Number.isFinite(seconds) ? Math.ceil(seconds) : 300));
}

// Claims rotate oldest unchecked unresolved transfers, including overnight work.
// One request/second, at most 50/run; a provider throttle stops the whole run.
// deno-lint-ignore no-explicit-any
export async function reconcileImps(db: any, creds: CashfreeCreds, limit: number, deps = {
  status: getTransferStatus,
  pause: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
}) {
  const { data: rows, error } = await db.rpc("imps_claim_status_checks", { _limit: limit });
  if (error) throw new Error("status_claim_failed");
  const results = [];
  for (const p of rows ?? []) {
    try {
      const st = await deps.status(creds, p.transfer_id);
      if (st.httpStatus === 429) {
        const { error: cooldownError } = await db.rpc("imps_status_backoff", { _seconds: retryDelaySeconds(st.retryAfter) });
        if (cooldownError) throw new Error("status_backoff_failed");
        results.push({ id: p.id, result: "rate_limited" });
        break;
      }
      if (st.httpStatus >= 300) { results.push({ id: p.id, result: "status_error", http: st.httpStatus }); }
      else {
        const { data, error: applyError } = await db.rpc("imps_apply_provider_status", {
          _transfer_ref: p.transfer_id, _status: mapCashfreeStatus(st.status), _utr: st.utr,
          _reason: st.reason, _event_key: null, _detail: { source: "status_sync", cf_status: st.status },
        });
        if (applyError) throw new Error("status_apply_failed");
        results.push({ id: p.id, result: data });
      }
    } catch { results.push({ id: p.id, result: "reconciliation_failed" }); }
    await deps.pause(1000);
  }
  return results;
}