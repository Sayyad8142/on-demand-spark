// Payout / beneficiary Edge Function caller check (26 Nov 2026). Runs before the body is read.
// Accepted:
//   service  — exact SUPABASE_SERVICE_ROLE_KEY (server code, functions.invoke from other functions)
//   internal — Vault payout_internal_key, checked by DB RPC verify_payout_internal_key (DB triggers, cron)
//   admin    — login with role 'admin' in user_roles (Admin Panel)
//   worker   — only when allowWorker: a login mapped via workers.user_id = auth.uid(); the caller
//              must then act on that worker id only (see workerIdForLogin).
// Never accepted: the public key, no header, customer logins. Tokens are never logged.
import { requireAdminOrService } from "./caller-auth.ts";

export type PayoutCaller =
  | { ok: true; kind: "service" | "internal" }
  | { ok: true; kind: "admin"; userId: string }
  | { ok: true; kind: "worker"; userId: string; workerId: string }
  | { ok: false; status: 401 | 403; reason: string };

// deno-lint-ignore no-explicit-any
export async function requirePayoutCaller(req: Request, admin: any, serviceKey: string, opts: { allowWorker?: boolean } = {}): Promise<PayoutCaller> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false, status: 401, reason: "missing_authorization" };
  const r = await requireAdminOrService(req, admin, serviceKey);
  if (r.ok) return r.kind === "service" ? { ok: true, kind: "service" } : { ok: true, kind: "admin", userId: r.userId };
  try {
    const { data } = await admin.rpc("verify_payout_internal_key", { p_token: token });
    if (data === true) return { ok: true, kind: "internal" };
  } catch (_) { /* unprivileged */ }
  if (opts.allowWorker && r.status === 403) {
    try {
      const { data: u } = await admin.auth.getUser(token);
      const uid = u?.user?.id;
      if (uid) {
        const { data: w } = await admin.from("workers").select("id").eq("user_id", uid).is("deleted_at", null).maybeSingle();
        if (w?.id) return { ok: true, kind: "worker", userId: uid, workerId: w.id };
      }
    } catch (_) { /* fall through */ }
  }
  return { ok: false, status: r.status, reason: r.reason };
}

export function payoutAuthDenied(a: Extract<PayoutCaller, { ok: false }>, cors: Record<string, string>) {
  return new Response(JSON.stringify({ success: false, error: a.status === 401 ? "Unauthorized" : "Forbidden", reason: a.reason }),
    { status: a.status, headers: { ...cors, "Content-Type": "application/json" } });
}

/** Gate helper: returns a Response to send (denied) or the caller. Logs caller class only. */
// deno-lint-ignore no-explicit-any
export async function gatePayoutCaller(fn: string, req: Request, admin: any, cors: Record<string, string>, opts: { allowWorker?: boolean } = {}) {
  const c = await requirePayoutCaller(req, admin, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", opts);
  console.log(`[payout-auth] fn=${fn} caller=${c.ok ? c.kind : "denied:" + c.reason}`);
  return c.ok ? { caller: c } : { denied: payoutAuthDenied(c, cors) };
}
