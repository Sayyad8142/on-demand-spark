/**
 * STAGED — not deployed. Pure enforcement decision for worker-heartbeat.
 * Copy next to supabase/functions/worker-heartbeat/index.ts only after Admin approval.
 *
 * HEARTBEAT_ENFORCE modes (env):
 *  - "observe" (default, today's behaviour): everything allowed, outcome only logged.
 *  - "token":   heartbeat still written, but fcm_token / push-health repair only for a
 *               verified session whose own worker matches the body worker_id.
 *  - "full":    any request that is not a verified own-worker session is refused; no writes.
 */
export type AuditOutcome =
  | "no_auth_header" | "legacy_anon" | "missing_worker_id" | "session_invalid"
  | "session_no_worker" | "session_match" | "session_mismatch" | "audit_error";

export type EnforceMode = "observe" | "token" | "full";

export interface HeartbeatDecision {
  /** Write last_heartbeat_at / device fields for the body worker_id. */
  writeHeartbeat: boolean;
  /** Accept fcm_token and call repair_worker_push_health. */
  acceptToken: boolean;
  /** HTTP status when refusing (writeHeartbeat=false). */
  status: 200 | 400 | 401 | 403 | 503;
  reason: string;
}

export function parseMode(raw: string | undefined | null): EnforceMode {
  return raw === "token" || raw === "full" ? raw : "observe";
}

export function decideHeartbeat(outcome: AuditOutcome | null, mode: EnforceMode, hasWorkerId: boolean): HeartbeatDecision {
  if (!hasWorkerId) return { writeHeartbeat: false, acceptToken: false, status: 400, reason: "worker_id required" };
  const own = outcome === "session_match";
  if (mode === "observe") return { writeHeartbeat: true, acceptToken: true, status: 200, reason: outcome ?? "audit_timeout" };
  if (mode === "token") return { writeHeartbeat: true, acceptToken: own, status: 200, reason: own ? "ok" : "token_ignored" };
  if (own) return { writeHeartbeat: true, acceptToken: true, status: 200, reason: "ok" };
  // full: fail closed. A verifier error/timeout is retryable, never a write.
  if (outcome === null || outcome === "audit_error") return { writeHeartbeat: false, acceptToken: false, status: 503, reason: "identity_check_unavailable" };
  if (outcome === "session_mismatch") return { writeHeartbeat: false, acceptToken: false, status: 403, reason: "worker_mismatch" };
  return { writeHeartbeat: false, acceptToken: false, status: 401, reason: "session_required" };
}

/** Own worker for a verified auth user: workers.user_id = uid, legacy workers.id = uid. */
export async function ownWorkerId(uid: string, lookup: (col: "user_id" | "id", v: string) => Promise<string | null>): Promise<string | null> {
  return (await lookup("user_id", uid)) ?? (await lookup("id", uid));
}
