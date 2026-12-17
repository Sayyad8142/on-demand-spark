/**
 * Worker reconnection reminder — pure rules (Step 1, switch OFF).
 * Display/decision helpers only. Never changes availability, dispatch or bookings.
 * The server job (staged, not applied) mirrors these same rules.
 */

/**
 * Client capability (release 10.0.08+), not activation: reminders exist only when the Admin backend
 * (enabled + rollout_at + min_app_version) sends one and the server display verdict allows it.
 */
export const RECONNECT_REMINDER_ENABLED = true;

export const RECONNECT_INTERVAL_MS = 72 * 60 * 60 * 1000;
export const VERIFIED_OPEN_DEBOUNCE_MS = 10 * 60 * 1000;
export const WINDOW_START_HOUR_IST = 10; // inclusive
export const WINDOW_END_HOUR_IST = 18; // exclusive
export const SCHEDULE_LOOKAHEAD_DAYS = 7;
export const RECONNECT_ROUTE = "/reconnect";
export const RECONNECT_PUSH_TYPE = "RECONNECT_REMINDER";

const IST_OFFSET_MS = 330 * 60 * 1000;

export function istHour(now: Date): number {
  return new Date(now.getTime() + IST_OFFSET_MS).getUTCHours();
}

export function isInReminderWindow(now: Date): boolean {
  const h = istHour(now);
  return h >= WINDOW_START_HOUR_IST && h < WINDOW_END_HOUR_IST;
}

/** Only a real foreground + visible screen counts as an app open. */
export function isVerifiedAppOpen(input: { appActive: boolean; documentVisible: boolean; source: string }): boolean {
  if (!input.appActive || !input.documentVisible) return false;
  return input.source === "app_state_active" || input.source === "cold_start";
}

export function shouldRecordVerifiedOpen(lastRecordedMs: number | null, nowMs: number): boolean {
  return lastRecordedMs == null || nowMs - lastRecordedMs >= VERIFIED_OPEN_DEBOUNCE_MS;
}

export type ReminderInput = {
  now: Date;
  isGuest: boolean;
  lastVerifiedOpenAt: string | null;
  lastReminderAt: string | null;
  rolloutAt: string; // reminders never fire before 72h after rollout
  pausedByWorker: boolean;
  pausedByAdmin: boolean;
  hasSlotsNext7Days: boolean;
  fcmTokenStatus: string | null; // "active" = usable
  hasFcmToken: boolean;
  /** Server-owned account state. Anything unknown excludes the worker. */
  approvalStatus: string | null; // only "approved" counts
  isActive: boolean;
  isBlocked: boolean;
  isSuspended: boolean;
  loggedOut: boolean;
  hasActiveJob: boolean;
  /** Stable worker id: spreads the first reminders over 3 days after rollout. */
  workerId: string;
};

export type ReminderDecision =
  | { action: "none"; reason: string }
  | { action: "send_reminder" }
  | { action: "admin_followup"; reason: "missing_fcm_token" | "invalid_fcm_token" };

const DAY_MS = 24 * 60 * 60 * 1000;
export const ROLLOUT_COHORT_DAYS = 3;

/** Deterministic 0..2 cohort from the worker id (FNV-1a). */
export function rolloutCohortDay(workerId: string): number {
  let h = 0x811c9dc5;
  for (let k = 0; k < workerId.length; k++) { h ^= workerId.charCodeAt(k); h = Math.imul(h, 0x01000193) >>> 0; }
  return h % ROLLOUT_COHORT_DAYS;
}

const ms = (iso: string | null) => (iso ? Date.parse(iso) : NaN);

export function decideReconnectReminder(i: ReminderInput): ReminderDecision {
  if (i.isGuest) return { action: "none", reason: "guest" };
  if (i.approvalStatus !== "approved" || !i.isActive || i.isBlocked || i.isSuspended) return { action: "none", reason: "not_eligible_account" };
  if (i.loggedOut) return { action: "none", reason: "logged_out" };
  if (i.hasActiveJob) return { action: "none", reason: "active_job" };
  if (i.pausedByWorker || i.pausedByAdmin) return { action: "none", reason: "paused" };
  if (!i.hasSlotsNext7Days) return { action: "none", reason: "not_scheduled" };

  // Confirmed inactivity only. A missing opening is unknown, never an invented old open.
  const open = ms(i.lastVerifiedOpenAt);
  if (!Number.isFinite(open)) return { action: "none", reason: "unknown_opening" };
  const nowMs = i.now.getTime();
  const rollout = ms(i.rolloutAt);
  // Baseline: missing opens are never back-filled; the first reminder waits for 72h after rollout
  // plus a 0–2 day cohort delay so all workers are not reminded at once.
  if (!Number.isFinite(rollout) || nowMs - rollout < RECONNECT_INTERVAL_MS + rolloutCohortDay(i.workerId) * DAY_MS) return { action: "none", reason: "rollout_grace" };

  if (nowMs - open < RECONNECT_INTERVAL_MS) return { action: "none", reason: "recently_opened" };

  const last = ms(i.lastReminderAt);
  if (Number.isFinite(last) && nowMs - last < RECONNECT_INTERVAL_MS) return { action: "none", reason: "frequency_cap" };

  // Token problems go to admin regardless of the time of day.
  if (!i.hasFcmToken) return { action: "admin_followup", reason: "missing_fcm_token" };
  if (i.fcmTokenStatus !== "active") return { action: "admin_followup", reason: "invalid_fcm_token" };

  if (!isInReminderWindow(i.now)) return { action: "none", reason: "outside_window" };
  return { action: "send_reminder" };
}

/** In-app red screen only when the switch is on and the worker came from the reminder. */
export function shouldShowReconnectScreen(input: { enabled: boolean; isGuest: boolean; fromReminder: boolean }): boolean {
  return input.enabled && !input.isGuest && input.fromReminder;
}

// ---------------------------------------------------------------- push contract
/** Lifecycle states, in order. Server owns the record; the phone only reports its own steps. */
export const RECONNECT_LIFECYCLE = [
  "eligible", "attempted", "fcm_accepted", "device_received", "overlay_displayed", "notification_displayed",
  "button_clicked", "notification_dismissed", "remind_later", "app_reopened", "token_synchronized", "connectivity_verified",
  "failed", "expired", "admin_followup_required",
] as const;
export type ReconnectLifecycleState = (typeof RECONNECT_LIFECYCLE)[number];
/** Steps the phone may report; everything else is decided by the server. */
export const DEVICE_REPORTABLE: ReadonlySet<ReconnectLifecycleState> = new Set([
  "device_received", "overlay_displayed", "notification_displayed", "button_clicked", "remind_later", "expired",
]);

export const REMINDER_MAX_AGE_MS = 6 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReminderPush = { reminderId: string; workerId: string; sentAt: number; expiresAt: number };

/**
 * Validate a RECONNECT_REMINDER data message. Rejects malformed, other-account, delayed
 * (older than the server expiry, capped at 6h) and far-future messages.
 */
export function parseReminderPush(data: Record<string, string | undefined>, ownWorkerId: string | null, nowMs: number): ReminderPush | null {
  if (data.type !== RECONNECT_PUSH_TYPE) return null;
  const reminderId = data.reminder_id ?? "", workerId = data.worker_id ?? "";
  if (!UUID.test(reminderId) || !UUID.test(workerId) || !ownWorkerId || workerId.toLowerCase() !== ownWorkerId.toLowerCase()) return null;
  const sentAt = Date.parse(data.sent_at ?? ""), expiresAt = Date.parse(data.expires_at ?? "");
  if (!Number.isFinite(sentAt) || !Number.isFinite(expiresAt) || expiresAt <= sentAt) return null;
  if (sentAt - nowMs > 5 * 60_000) return null; // clock skew allowance
  if (nowMs >= Math.min(expiresAt, sentAt + REMINDER_MAX_AGE_MS)) return null;
  return { reminderId, workerId, sentAt, expiresAt };
}

/** Booking offers, accept in flight, active jobs and Start/End OTP alerts always win. */
export function reminderMayPresent(state: { liveOffer: boolean; locallyBusy: boolean; otpAlarmActive: boolean; activeJob: boolean }): boolean {
  return !state.liveOffer && !state.locallyBusy && !state.otpAlarmActive && !state.activeJob;
}

/** One presentation per reminder id; a later id for the same worker replaces the earlier one. */
export function isDuplicateReminder(seen: ReadonlySet<string>, reminderId: string): boolean {
  return seen.has(reminderId);
}

/** Server error codes from FCM: only these mean the token itself is unusable. */
export function classifyFcmError(code: string | null | undefined, detail?: string | null): "permanent_token" | "message_invalid" | "transient" | "config" {
  switch ((code ?? "").toUpperCase()) {
    case "UNREGISTERED": case "NOT_FOUND": return "permanent_token";
    case "SENDER_ID_MISMATCH": case "THIRD_PARTY_AUTH_ERROR": return "config";
    case "INVALID_ARGUMENT":
      // Only an explicit registration-token complaint means the token is bad.
      return /registration token|registration-token|not a valid fcm/i.test(detail ?? "") ? "permanent_token" : "message_invalid";
    default: return "transient";
  }
}

// ------------------------------------------------- display verdict (Admin b994be74 contract)
/** Events report_reconnect_reminder_event accepts from the phone ("failed" = presentation_failed). */
export const SUPPORTED_DEVICE_EVENTS = ["device_received", "overlay_displayed", "notification_displayed", "button_clicked", "expired", "failed"] as const;

export type DisplayVerdict = "allow" | "suppress" | "unverified";
/** Fail closed: only success=true with an explicit boolean suppress=false allows display. */
export function parseDisplayVerdict(httpOk: boolean, body: unknown): DisplayVerdict {
  if (!httpOk || !body || typeof body !== "object") return "unverified";
  const b = body as Record<string, unknown>;
  if (b.success !== true || typeof b.suppress !== "boolean") return "unverified";
  return b.suppress ? "suppress" : "allow";
}

/** A reminder sent at or before the latest genuine foreground open is outdated. */
export function isOutdatedByOpen(sentAtMs: number, lastVerifiedOpenMs: number | null): boolean {
  return lastVerifiedOpenMs != null && lastVerifiedOpenMs > 0 && lastVerifiedOpenMs >= sentAtMs;
}

export type DisplayOutcome =
  | "display" | "skip_booking_offer" | "skip_active_job" | "skip_start_otp" | "skip_closing_otp"
  | "suppress_recent_open" | "suppress_server" | "suppress_unverified" | "suppress_account_changed"
  | "suppress_booking_started" | "expired" | "notifications_disabled";

/** Mirrors ReconnectReminderRules.decide (same priority order). */
export function decideReminderDisplay(i: {
  now: number; expiresAt: number; sentAt: number; sameAccount: boolean; bookingYieldAt: number; handlingStartedAt: number;
  liveOffer: boolean; locallyBusy: boolean; activeJob: boolean; startOtp: boolean; closingOtp: boolean;
  lastVerifiedOpenMs: number | null; verdict: DisplayVerdict; canOverlay: boolean; notificationsEnabled: boolean;
}): DisplayOutcome {
  if (i.now >= i.expiresAt) return "expired";
  if (!i.sameAccount) return "suppress_account_changed";
  if (i.bookingYieldAt >= i.handlingStartedAt) return "suppress_booking_started";
  if (i.liveOffer || i.locallyBusy) return "skip_booking_offer";
  if (i.activeJob) return "skip_active_job";
  if (i.startOtp) return "skip_start_otp";
  if (i.closingOtp) return "skip_closing_otp";
  if (isOutdatedByOpen(i.sentAt, i.lastVerifiedOpenMs)) return "suppress_recent_open";
  if (i.verdict === "suppress") return "suppress_server";
  if (i.verdict !== "allow") return "suppress_unverified";
  if (!i.canOverlay && !i.notificationsEnabled) return "notifications_disabled";
  return "display";
}

/** Only supported events are ever sent; skips/suppressions stay local until Admin adds events. */
export function lifecycleEventFor(o: DisplayOutcome): (typeof SUPPORTED_DEVICE_EVENTS)[number] | null {
  return o === "expired" ? "expired" : o === "notifications_disabled" ? "failed" : null;
}

/** Same rule as the Admin `_app_version_at_least`: numeric dotted compare, malformed = false. */
export function appVersionAtLeast(v: string | null | undefined, min: string | null | undefined): boolean {
  const ok = /^\d+(\.\d+)*$/;
  if (!v || !min || !ok.test(v) || !ok.test(min)) return false;
  const a = v.split(".").map(Number), b = min.split(".").map(Number);
  for (let k = 0; k < Math.max(a.length, b.length); k++) {
    if (k >= a.length) return false; // Postgres int[] compare: shorter prefix is smaller
    if (k >= b.length) return true;
    if (a[k] !== b[k]) return a[k] > b[k];
  }
  return true;
}
