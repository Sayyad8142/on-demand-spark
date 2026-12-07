// Pure helpers for run-reconnect-reminders (unit-tested with Deno).
export type FcmClass = "permanent_token" | "message_invalid" | "transient" | "config";

export function classifyFcmError(status: string | undefined, detail = ""): FcmClass {
  switch ((status ?? "").toUpperCase()) {
    case "UNREGISTERED": case "NOT_FOUND": return "permanent_token";
    case "SENDER_ID_MISMATCH": case "THIRD_PARTY_AUTH_ERROR": return "config";
    case "INVALID_ARGUMENT":
      return /registration token|registration-token|not a valid fcm/i.test(detail) ? "permanent_token" : "message_invalid";
    default: return "transient";
  }
}

/** Reads the FCM v1 error body: details[].errorCode wins over status. */
export function fcmErrorCode(body: unknown): { code: string; detail: string } {
  const e = (body as { error?: { status?: string; message?: string; details?: { errorCode?: string }[] } })?.error ?? {};
  const code = e.details?.find((d) => d?.errorCode)?.errorCode ?? e.status ?? "UNKNOWN";
  return { code, detail: e.message ?? "" };
}

export function followupReason(cls: FcmClass, code: string): string | null {
  if (cls === "permanent_token") return code === "UNREGISTERED" ? "unregistered_fcm_token" : "invalid_fcm_token";
  if (cls === "config") return "sender_mismatch";
  return null;
}

/** Data-only message (app decides presentation). Strings only. */
export function reminderMessage(token: string, workerId: string, reminderId: string, now: Date, ttlSeconds = 3 * 3600) {
  const expires = new Date(now.getTime() + ttlSeconds * 1000);
  return {
    message: {
      token,
      data: { type: "RECONNECT_REMINDER", worker_id: workerId, reminder_id: reminderId, sent_at: now.toISOString(), expires_at: expires.toISOString() },
      android: { priority: "HIGH", ttl: `${ttlSeconds}s`, collapse_key: "reconnect_reminder" },
    },
  };
}

export async function tokenFingerprint(token: string): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)));
  return Array.from(h.slice(0, 8)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
