// Cashfree Payouts webhook verification + status rules (26 Nov 2026).
// V1 (form / flat JSON, used by this account): signature field in the body =
//   base64(HMAC-SHA256(client_secret, values of all other fields sorted by key, concatenated)).
// V2: headers x-webhook-signature + x-webhook-timestamp = base64(HMAC-SHA256(secret, ts + rawBody)),
//   stale (>5 min) or future (>60 s) timestamps rejected.
// Replays are absorbed by the event_key unique index (sha256 of the raw body).
export type VerifyResult = { ok: true; version: "v1" | "v2"; eventKey: string } | { ok: false; reason: string };

function safeEq(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
export async function hmacB64(secret: string, msg: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(msg)));
  return btoa(String.fromCharCode(...sig));
}
async function sha256Hex(s: string) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  return Array.from(d, (b) => b.toString(16).padStart(2, "0")).join("");
}
export function v1Message(fields: Record<string, unknown>) {
  return Object.keys(fields).filter((k) => k !== "signature").sort().map((k) => String(fields[k] ?? "")).join("");
}

export async function verifyCashfreeWebhook(headers: Headers, rawBody: string, flatFields: Record<string, unknown>, secret: string, nowMs = Date.now()): Promise<VerifyResult> {
  if (!secret) return { ok: false, reason: "secret_not_configured" };
  const hSig = headers.get("x-webhook-signature") ?? "";
  const ts = headers.get("x-webhook-timestamp") ?? "";
  if (hSig && ts) {
    const n = Number(ts);
    if (!Number.isFinite(n)) return { ok: false, reason: "bad_timestamp" };
    const ms = n < 1e12 ? n * 1000 : n;
    if (nowMs - ms > 5 * 60_000) return { ok: false, reason: "stale_timestamp" };
    if (ms - nowMs > 60_000) return { ok: false, reason: "future_timestamp" };
    if (!safeEq(await hmacB64(secret, ts + rawBody), hSig)) return { ok: false, reason: "bad_signature" };
    return { ok: true, version: "v2", eventKey: await sha256Hex(ts + rawBody) };
  }
  const bSig = typeof flatFields.signature === "string" ? flatFields.signature : "";
  if (!bSig) return { ok: false, reason: "missing_signature" };
  if (!safeEq(await hmacB64(secret, v1Message(flatFields)), bSig)) return { ok: false, reason: "bad_signature" };
  return { ok: true, version: "v1", eventKey: await sha256Hex(rawBody) };
}

export function mapCashfreeStatus(s: string): "paid" | "failed" | "reversed" | "processing" {
  const u = (s || "").toUpperCase();
  if (u === "SUCCESS" || u === "COMPLETED") return "paid";
  if (["FAILED", "REJECTED", "CANCELLED", "ERROR"].includes(u)) return "failed";
  if (u === "REVERSED") return "reversed";
  return "processing";
}
export function deriveStatusFromEvent(event: string) {
  const e = (event || "").toUpperCase();
  if (e.includes("SUCCESS")) return "SUCCESS";
  if (e.includes("REVERSED")) return "REVERSED";
  if (["FAILED", "REJECTED", "CANCELLED", "ERROR"].some((x) => e.includes(x))) return "FAILED";
  if (["ACKNOWLEDGED", "PENDING", "PROCESSING"].some((x) => e.includes(x))) return "PENDING";
  return "";
}
/** Allowed status moves from a provider callback. Paid only moves to reversed; reversed is final. */
export function allowedTransition(from: string, to: string): boolean {
  if (from === to) return false;
  if (from === "reversed") return false;
  if (from === "paid") return to === "reversed";
  if (to === "processing") return ["created", "pending", "initiating", "approved", "processing"].includes(from);
  return true;
}
