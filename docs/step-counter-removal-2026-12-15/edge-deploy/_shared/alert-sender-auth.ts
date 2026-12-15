// Enforced send-fcm authorization; DB callers use the private dispatch key.
// Public keys and client-selected IDs never authorize notifications.
import { requireAdminOrService } from "./caller-auth.ts";

export type AlertCaller = "service" | "internal" | "admin" | "anon" | "user" | "none";
export type AuthMode = "observe" | "enforce";

export function parseAuthMode(raw: string | undefined | null): AuthMode {
  return (raw ?? "").trim().toLowerCase() === "enforce" ? "enforce" : "observe";
}

export function isPrivileged(c: AlertCaller): boolean {
  return c === "service" || c === "internal" || c === "admin";
}

/** Pure decision: null = continue, otherwise the HTTP status to reject with. */
export function decideAlertSenderAccess(caller: AlertCaller, mode: AuthMode): null | 401 | 403 {
  if (mode !== "enforce" || isPrivileged(caller)) return null;
  return caller === "user" ? 403 : 401;
}

// deno-lint-ignore no-explicit-any
export async function classifyAlertCaller(req: Request, admin: any, serviceKey: string, anonKey: string): Promise<AlertCaller> {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) return "none";
  if (anonKey && token === anonKey) return "anon";
  const r = await requireAdminOrService(req, admin, serviceKey);
  if (r.ok) return r.kind;
  try {
    const { data } = await admin.rpc("verify_dispatch_internal_key", { p_token: token });
    if (data === true) return "internal";
  } catch (_) { /* treat as unprivileged */ }
  return r.status === 403 ? "user" : "none";
}

// deno-lint-ignore no-explicit-any
export async function gateAlertSender(req: Request, admin: any, cors: Record<string, string>): Promise<Response | null> {
  const mode: AuthMode = "enforce";
  const caller = await classifyAlertCaller(req, admin,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", Deno.env.get("SUPABASE_ANON_KEY") ?? "");
  // Caller class only, never the token. Search Edge logs for "[send-fcm-auth]".
  console.log(`[send-fcm-auth] caller=${caller} mode=${mode} ua=${(req.headers.get("user-agent") ?? "").slice(0, 60)}`);
  const status = decideAlertSenderAccess(caller, mode);
  if (status === null) return null;
  return new Response(JSON.stringify({ success: false, error: status === 401 ? "Unauthorized" : "Forbidden" }),
    { status, headers: { ...cors, "Content-Type": "application/json" } });
}
