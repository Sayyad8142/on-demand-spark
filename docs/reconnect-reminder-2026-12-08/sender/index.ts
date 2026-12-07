// run-reconnect-reminders — STAGED, NOT DEPLOYED. Admin-owned once deployed.
// Called only by pg_cron with x-didi-maintenance-key. Never touches bookings, dispatch,
// availability, OTP, payouts, missed-booking records or booking ACKs.
import { createClient } from "npm:@supabase/supabase-js@2.50.0";
import { classifyFcmError, fcmErrorCode, followupReason, reminderMessage, timingSafeEqual, tokenFingerprint } from "./rules.ts";

const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  if (!timingSafeEqual(req.headers.get("x-didi-maintenance-key") ?? "", Deno.env.get("DIDI_MAINTENANCE_INTERNAL_KEY") ?? "")) return json({ error: "unauthorized" }, 401);
  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: candidates, error } = await db.rpc("reconnect_reminder_candidates");
  if (error) return json({ error: "candidates_failed" }, 500);
  const sa = JSON.parse(Deno.env.get("FIREBASE_SERVICE_ACCOUNT_KEY") ?? "null");
  if (!sa?.project_id) return json({ error: "fcm_not_configured" }, 500);
  const summary = { followups: 0, reserved: 0, accepted: 0, failed: 0, skipped: 0 };
  let access: string | null = null;

  for (const c of (candidates ?? []) as { worker_id: string; action: string; reason: string | null }[]) {
    if (c.action === "admin_followup") { await db.rpc("_reconnect_followup", { _worker: c.worker_id, _reason: c.reason }); summary.followups++; continue; }
    const { data: w } = await db.from("workers").select("fcm_token, fcm_token_status").eq("id", c.worker_id).single();
    if (!w?.fcm_token || w.fcm_token_status !== "active") { summary.skipped++; continue; }
    const id = (await db.rpc("reserve_reconnect_reminder", { _worker: c.worker_id, _token_fingerprint: await tokenFingerprint(w.fcm_token) })).data as string | null;
    if (!id) { summary.skipped++; continue; } // another run reserved it
    summary.reserved++;
    await db.rpc("mark_reconnect_reminder", { _id: id, _event: "attempted" });
    try {
      access ??= await getAccessToken(sa);
      const res = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
        method: "POST", headers: { Authorization: `Bearer ${access}`, "Content-Type": "application/json" },
        body: JSON.stringify(reminderMessage(w.fcm_token, c.worker_id, id, new Date())),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok) { await db.rpc("mark_reconnect_reminder", { _id: id, _event: "fcm_accepted", _message_name: String(body?.name ?? "") }); summary.accepted++; continue; }
      const { code, detail } = fcmErrorCode(body);
      const cls = classifyFcmError(code, detail);
      await db.rpc("mark_reconnect_reminder", { _id: id, _event: "failed", _class: cls, _code: code });
      summary.failed++;
      const reason = followupReason(cls, code);
      if (reason) {
        await db.rpc("_reconnect_followup", { _worker: c.worker_id, _reason: reason });
        await db.rpc("mark_reconnect_reminder", { _id: id, _event: "admin_followup_required" });
        // Only invalidate when the token is still the one we sent to (old-device reconciliation).
        if (cls === "permanent_token") await db.from("workers").update({ fcm_token_status: "invalid", fcm_last_fail_at: new Date().toISOString(), fcm_last_fail_reason: code }).eq("id", c.worker_id).eq("fcm_token", w.fcm_token);
      }
    } catch (_) {
      await db.rpc("mark_reconnect_reminder", { _id: id, _event: "failed", _class: "transient", _code: "NETWORK" });
      summary.failed++;
    }
  }
  return json({ ok: true, ...summary });
});

// Copied from the live send-fcm (service-account JWT → OAuth access token).
async function getAccessToken(serviceAccount: { client_email: string; private_key: string }): Promise<string> {
  const jwtHeader = btoa(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  
  const now = Math.floor(Date.now() / 1000);
  const jwtClaimSet = {
    iss: serviceAccount.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    exp: now + 3600,
    iat: now,
  };
  
  const jwtClaimSetEncoded = btoa(JSON.stringify(jwtClaimSet))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const signatureInput = `${jwtHeader}.${jwtClaimSetEncoded}`;
  
  const privateKeyRaw = String(serviceAccount.private_key || "");
  const privateKey = privateKeyRaw.includes("\\n")
    ? privateKeyRaw.replace(/\\n/g, "\n")
    : privateKeyRaw;

  const pemContents = privateKey
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/[\r\n\s]/g, "");

  const decodeBase64ToBytes = (b64: string): Uint8Array => {
    const normalized = b64.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    try {
      const bin = atob(padded);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return bytes;
    } catch {
      throw new Error("Invalid Firebase service account private_key.");
    }
  };

  const pkcs8Bytes = decodeBase64ToBytes(pemContents);
  const pkcs8 = pkcs8Bytes.buffer.slice(
    pkcs8Bytes.byteOffset,
    pkcs8Bytes.byteOffset + pkcs8Bytes.byteLength
  ) as ArrayBuffer;

  const cryptoKey = await crypto.subtle.importKey(
    "pkcs8",
    pkcs8,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    cryptoKey,
    new TextEncoder().encode(signatureInput)
  );

  const signatureEncoded = btoa(String.fromCharCode(...new Uint8Array(signature)))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");

  const jwt = `${signatureInput}.${signatureEncoded}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });

  const tokenData = await response.json();
  if (!tokenData.access_token) {
    throw new Error("Failed to get Firebase access token");
  }
  return tokenData.access_token;
}
