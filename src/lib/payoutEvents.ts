/**
 * Admin payout notification events (revision 4). Display-only: never touches
 * bookings, OTP, availability or payouts. On Android the native PayoutSuccessNotifier
 * is the only displayer; JS only refreshes payout screens. Mirrors android PayoutEventRules.java.
 */
export const SUCCESS_TYPES = ["PAYOUT_SUCCESS", "DAILY_SUCCESS", "PAYOUT_RECOVERED"] as const;
export const LIFECYCLE_TYPES = ["PAYOUT_INITIATED", "PAYOUT_PROCESSING", "PAYOUT_RETRY_SCHEDULED", "PAYOUT_FAILED", "DAILY_SCHEDULED", "BANK_REGISTRATION_REQUIRED", "BANK_REGISTERED", "PAYOUT_ON_HOLD", "INSTANT_ONE_LEFT", "INSTANT_COMPLETED"] as const;
const ALL = new Set<string>([...SUCCESS_TYPES, ...LIFECYCLE_TYPES]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type Data = Record<string, unknown> | null | undefined;
const s = (d: Data, k: string) => (d && typeof d[k] === "string" ? (d[k] as string).trim() : "");

/** data.type first, then data.notification_type (both carry the event). */
export function payoutEventType(d: Data): string | null {
  for (const k of ["type", "notification_type", "event"]) { const v = s(d, k); if (ALL.has(v)) return v; }
  return null;
}
export const isSuccessType = (t: string | null) => !!t && (SUCCESS_TYPES as readonly string[]).includes(t);

/**
 * One success alert per payout: PAYOUT_SUCCESS, DAILY_SUCCESS and PAYOUT_RECOVERED share
 * "success|<payout>". Other events are per payout, event and attempt.
 */
export function payoutEventDedupeKey(d: Data): string | null {
  const t = payoutEventType(d);
  const id = s(d, "payout_id").toLowerCase();
  if (t && !id && ["DAILY_SCHEDULED", "BANK_REGISTERED", "BANK_REGISTRATION_REQUIRED"].includes(t)) {
    const worker = s(d, "worker_id").toLowerCase();
    if (!UUID_RE.test(worker)) return null;
    const date = s(d, "batch_date_ist") || s(d, "event_at") || s(d, "masked_bank_account") || "legacy";
    return `${t}|${worker}|${date}`;
  }
  if (!t || !UUID_RE.test(id)) return null;
  if (isSuccessType(t)) return `success|${id}`;
  const attempt = String(payoutAttempt(d));
  return `${t}|${id}|${attempt}`;
}

/** Payout-state events after a success alert are stale; quota updates still show. */
export const blockedAfterSuccess = (t: string | null) => !!t && t !== "INSTANT_ONE_LEFT" && t !== "INSTANT_COMPLETED";

/** A late lifecycle event never re-notifies after that payout's success alert. */
export function shouldShowPayoutEvent(d: Data, alreadyShown: (key: string) => boolean): boolean {
  const key = payoutEventDedupeKey(d);
  if (!key || alreadyShown(key)) return false;
  const t = payoutEventType(d);
  if (blockedAfterSuccess(t) && alreadyShown(`success|${s(d, "payout_id").toLowerCase()}`)) return false;
  return true;
}

export function payoutAttempt(d: Data): number {
  const v = s(d, "attempt_no");
  return /^\d{1,4}$/.test(v) ? Number(v) : 0;
}

/** Compare backend worker IDs, never phone numbers or auth UID guesses. */
export function payoutEventForWorker(d: Data, workerId: string | null): boolean {
  const w = s(d, "worker_id").toLowerCase();
  return !!workerId && UUID_RE.test(w) && w === workerId.toLowerCase();
}

/** Server timestamps set a finite display lifetime; absent dates retain old FCM TTL compatibility. */
export function payoutEventIsCurrent(d: Data, now: number): boolean {
  const t = payoutEventType(d);
  if (!t) return false;
  const status = s(d, "payout_status").toLowerCase();
  if (isSuccessType(t) && status && status !== "paid") return false;
  if (!isSuccessType(t) && blockedAfterSuccess(t) && status === "paid") return false;
  const explicit = s(d, "expires_at");
  if (explicit && (!Number.isFinite(Date.parse(explicit)) || Date.parse(explicit) <= now)) return false;
  const event = s(d, "event_at");
  if (!event) return true;
  const at = Date.parse(event);
  if (!Number.isFinite(at) || at > now + 300_000) return false;
  let end = at + (["PAYOUT_INITIATED", "PAYOUT_PROCESSING", "PAYOUT_FAILED", "PAYOUT_RETRY_SCHEDULED"].includes(t) ? 300_000 : 86_400_000);
  if (t === "PAYOUT_RETRY_SCHEDULED" && s(d, "next_retry_at")) {
    const retry = Date.parse(s(d, "next_retry_at"));
    if (!Number.isFinite(retry)) return false;
    end = Math.min(end, retry);
  }
  if (t === "DAILY_SCHEDULED") {
    const day = s(d, "batch_date_ist");
    if (day) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
      end = Date.parse(`${day}T20:00:00+05:30`);
    } else {
      const ist = new Date(at + 19_800_000);
      end = Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate(), 20) - 19_800_000;
      if (end <= at) end += 86_400_000;
    }
  }
  return Number.isFinite(end) && end > now;
}

export interface PayoutEventOrder { attempt: number; at: number; rank: number }
const RANK: Record<string, number> = { PAYOUT_INITIATED: 1, PAYOUT_PROCESSING: 2, PAYOUT_FAILED: 3, PAYOUT_RETRY_SCHEDULED: 4, BANK_REGISTRATION_REQUIRED: 4, PAYOUT_ON_HOLD: 4 };
export function payoutEventOrder(d: Data): PayoutEventOrder {
  return { attempt: payoutAttempt(d), at: Date.parse(s(d, "event_at")) || 0, rank: RANK[payoutEventType(d) ?? ""] ?? 0 };
}
/** Later attempts win; within one attempt never regress from retry/failed to initiation. */
export function payoutEventIsNewer(d: Data, previous: PayoutEventOrder | null): boolean {
  if (!previous || isSuccessType(payoutEventType(d))) return true;
  const next = payoutEventOrder(d);
  if (next.attempt !== previous.attempt) return next.attempt > previous.attempt;
  return next.at >= previous.at && next.rank >= previous.rank;
}

/** Backend text in the worker's language: title_<lang>/body_<lang>, else title/body. */
export function payoutEventText(d: Data, lang: string): { title: string; body: string } | null {
  const l = lang === "hi" || lang === "te" ? lang : "en";
  const title = s(d, `title_${l}`) || s(d, "title"), body = s(d, `body_${l}`) || s(d, "body");
  return title && body ? { title, body } : null;
}
