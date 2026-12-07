// Emergency containment (2026-10-17): admin-or-service caller check for admin-only edge tools.
// Authorizes a request as either:
//   - "service": the exact service-role key (trusted server code, e.g.
//     redispatch-pending-bookings -> emergency-redispatch-reachable), or
//   - "admin":   a valid login whose user has role 'admin' in user_roles.
// The public (anon) key, a missing header, a worker/customer login, or an
// admin_id in the body are all rejected. Body is never read before this check.

export type CallerAuth =
  | { ok: true; kind: "service" }
  | { ok: true; kind: "admin"; userId: string }
  | { ok: false; status: 401 | 403; reason: string };

type MinimalClient = {
  auth: { getUser: (jwt: string) => Promise<{ data: { user: { id: string } | null }; error: unknown }> };
  from: (t: string) => any;
};

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function requireAdminOrService(
  req: Request,
  adminClient: MinimalClient,
  serviceRoleKey: string,
): Promise<CallerAuth> {
  const header = req.headers.get("Authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token) return { ok: false, status: 401, reason: "missing_authorization" };

  if (serviceRoleKey && timingSafeEqual(token, serviceRoleKey)) return { ok: true, kind: "service" };

  let userId: string | null = null;
  try {
    const { data, error } = await adminClient.auth.getUser(token);
    if (!error && data?.user?.id) userId = data.user.id;
  } catch (_) { /* invalid token */ }
  // The public key is a valid JWT but not a user session -> getUser fails -> 401.
  if (!userId) return { ok: false, status: 401, reason: "not_a_user_session" };

  const { data: role, error: roleErr } = await adminClient
    .from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle();
  if (roleErr || !role) return { ok: false, status: 403, reason: "not_admin" };
  return { ok: true, kind: "admin", userId };
}

export function forbiddenResponse(auth: Extract<CallerAuth, { ok: false }>, corsHeaders: Record<string, string>) {
  return new Response(JSON.stringify({ success: false, error: auth.status === 401 ? "Unauthorized" : "Forbidden", reason: auth.reason }), {
    status: auth.status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
