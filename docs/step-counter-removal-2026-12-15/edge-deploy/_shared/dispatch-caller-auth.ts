// Enforced caller authorization (26 Nov 2026); DB/cron callers use the private dispatch key.
// Caller gate for dispatch-pending-bookings. Runs BEFORE req.json() and before any DB write.
// No configuration value can permit public-key callers.
// Privileged: service (exact service-role key), internal (Vault dispatch key via
// verify_dispatch_internal_key), admin (user_roles role='admin'). Never: anon key, none, worker/customer.
import { classifyAlertCaller, isPrivileged, type AlertCaller, type AuthMode } from "./alert-sender-auth.ts";

export function decideDispatchAccess(caller: AlertCaller, mode: AuthMode): null | 401 | 403 {
  if (mode !== "enforce" || isPrivileged(caller)) return null;
  return caller === "user" ? 403 : 401;
}

// deno-lint-ignore no-explicit-any
export const CLASSIFY_TIMEOUT_MS = 1500;

// Fail closed on classification errors/timeouts; never consume the body.
export async function gateDispatch(req: Request, admin: any, cors: Record<string, string>, env = Deno.env, timeoutMs = CLASSIFY_TIMEOUT_MS): Promise<Response | null> {
  const mode: AuthMode = "enforce";
  let caller: AlertCaller | "error" | "timeout" = "error";
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    caller = await Promise.race([
      classifyAlertCaller(req, admin, env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", env.get("SUPABASE_ANON_KEY") ?? ""),
      new Promise<"timeout">((r) => { timer = setTimeout(() => r("timeout"), timeoutMs); }),
    ]);
  } catch (_) { caller = "error"; } finally { if (timer !== undefined) clearTimeout(timer); }
  try { console.log(`[dispatch-auth] caller=${caller} mode=${mode}`); } catch (_) { /* logging must never break dispatch */ } // class only
  if (mode !== "enforce") return null;
  if (caller === "error" || caller === "timeout") caller = "none";
  const status = decideDispatchAccess(caller as AlertCaller, mode);
  if (status === null) return null;
  return new Response(JSON.stringify({ error: status === 401 ? "Unauthorized" : "Forbidden" }),
    { status, headers: { ...cors, "Content-Type": "application/json" } });
}
