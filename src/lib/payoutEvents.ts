/**
 * Admin payout notification events (revision 4). Display-only: never touches
 * bookings, OTP, availability or payouts. On Android the native PayoutSuccessNotifier
 * is the only displayer; JS only refreshes payout screens. Mirrors android PayoutEventRules.java.
 */
export const SUCCESS_TYPES = ["PAYOUT_SUCCESS", "DAILY_SUCCESS", "PAYOUT_RECOVERED"] as const;
export const LIFECYCLE_TYPES = ["PAYOUT_INITIATED", "PAYOUT_PROCESSING", "PAYOUT_RETRY_SCHEDULED", "PAYOUT_FAILED", "DAILY_SCHEDULED", "BANK_REGISTRATION_REQUIRED", "PAYOUT_ON_HOLD", "INSTANT_ONE_LEFT", "INSTANT_COMPLETED"] as const;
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
  if (!t || !UUID_RE.test(id)) return null;
  if (isSuccessType(t)) return `success|${id}`;
  const attempt = /^\d{1,4}$/.test(s(d, "attempt_no")) ? s(d, "attempt_no") : "0";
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

/** Backend text in the worker's language: title_<lang>/body_<lang>, else title/body. */
export function payoutEventText(d: Data, lang: string): { title: string; body: string } | null {
  const l = lang === "hi" || lang === "te" ? lang : "en";
  const title = s(d, `title_${l}`) || s(d, "title"), body = s(d, `body_${l}`) || s(d, "body");
  return title && body ? { title, body } : null;
}
