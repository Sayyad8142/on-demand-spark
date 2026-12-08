import { describe, it, expect } from "vitest";
import {
  RECONNECT_REMINDER_ENABLED, decideReconnectReminder, isInReminderWindow, isVerifiedAppOpen,
  shouldRecordVerifiedOpen, shouldShowReconnectScreen, type ReminderInput,
  parseReminderPush, reminderMayPresent, isDuplicateReminder, classifyFcmError, rolloutCohortDay, DEVICE_REPORTABLE,
} from "../reconnectReminder";

// 12:00 IST = 06:30 UTC
const noonIst = new Date("2026-11-10T06:30:00Z");
const base: ReminderInput = {
  now: noonIst, isGuest: false,
  lastVerifiedOpenAt: "2026-11-06T06:00:00Z", // ~96h ago
  lastReminderAt: null, rolloutAt: "2026-11-01T00:00:00Z",
  pausedByWorker: false, pausedByAdmin: false, hasSlotsNext7Days: true,
  fcmTokenStatus: "active", hasFcmToken: true,
  approvalStatus: "approved", isActive: true, isBlocked: false, isSuspended: false,
  loggedOut: false, hasActiveJob: false, workerId: "w-cohort-test",
};

describe("reconnect reminder rules", () => {
  it("client capability is on; server stays the activation authority", () => expect(RECONNECT_REMINDER_ENABLED).toBe(true));
  it("72h+ without open, in window → send", () => expect(decideReconnectReminder(base).action).toBe("send_reminder"));
  it("opened 71h ago → none", () => {
    expect(decideReconnectReminder({ ...base, lastVerifiedOpenAt: "2026-11-07T07:30:00Z" })).toEqual({ action: "none", reason: "recently_opened" });
  });
  it("window 10 AM–6 PM IST", () => {
    expect(isInReminderWindow(new Date("2026-11-10T04:29:00Z"))).toBe(false); // 9:59 IST
    expect(isInReminderWindow(new Date("2026-11-10T04:30:00Z"))).toBe(true); // 10:00 IST
    expect(isInReminderWindow(new Date("2026-11-10T12:29:00Z"))).toBe(true); // 17:59 IST
    expect(isInReminderWindow(new Date("2026-11-10T12:30:00Z"))).toBe(false); // 18:00 IST
    expect(decideReconnectReminder({ ...base, now: new Date("2026-11-10T14:00:00Z") }).action).toBe("none");
  });
  it("max once per 72h", () => {
    expect(decideReconnectReminder({ ...base, lastReminderAt: "2026-11-08T06:30:00Z" })).toEqual({ action: "none", reason: "frequency_cap" });
    expect(decideReconnectReminder({ ...base, lastReminderAt: "2026-11-07T06:30:00Z" }).action).toBe("send_reminder");
  });
  it("no slots next 7 days → skip", () => expect(decideReconnectReminder({ ...base, hasSlotsNext7Days: false }).action).toBe("none"));
  it("worker pause and admin pause both stop it", () => {
    expect(decideReconnectReminder({ ...base, pausedByWorker: true }).action).toBe("none");
    expect(decideReconnectReminder({ ...base, pausedByAdmin: true }).action).toBe("none");
  });
  it("missing / invalid token → admin follow-up, not a push", () => {
    expect(decideReconnectReminder({ ...base, hasFcmToken: false })).toEqual({ action: "admin_followup", reason: "missing_fcm_token" });
    expect(decideReconnectReminder({ ...base, fcmTokenStatus: "invalid" })).toEqual({ action: "admin_followup", reason: "invalid_fcm_token" });
  });
  it("no reminder within 72h of rollout, even if never opened", () => {
    expect(decideReconnectReminder({ ...base, lastVerifiedOpenAt: null, rolloutAt: "2026-11-08T00:00:00Z" }).action).toBe("none");
  });
  it("only real foreground counts as an open", () => {
    expect(isVerifiedAppOpen({ appActive: true, documentVisible: true, source: "app_state_active" })).toBe(true);
    expect(isVerifiedAppOpen({ appActive: true, documentVisible: false, source: "app_state_active" })).toBe(false);
    for (const s of ["heartbeat", "fcm", "boot", "token_sync"]) {
      expect(isVerifiedAppOpen({ appActive: true, documentVisible: true, source: s })).toBe(false);
    }
  });
  it("open recording debounced 10 min", () => {
    expect(shouldRecordVerifiedOpen(null, 0)).toBe(true);
    expect(shouldRecordVerifiedOpen(0, 9 * 60_000)).toBe(false);
    expect(shouldRecordVerifiedOpen(0, 10 * 60_000)).toBe(true);
  });
  it("red screen hidden when switch off", () => {
    expect(shouldShowReconnectScreen({ enabled: false, isGuest: false, fromReminder: true })).toBe(false);
    expect(shouldShowReconnectScreen({ enabled: true, isGuest: false, fromReminder: true })).toBe(true);
  });

  it("excludes non-approved, inactive, blocked, suspended, logged-out and busy workers", () => {
    for (const p of [{ approvalStatus: "pending" }, { approvalStatus: null }, { isActive: false }, { isBlocked: true }, { isSuspended: true }, { loggedOut: true }, { hasActiveJob: true }]) {
      expect(decideReconnectReminder({ ...base, ...p }).action).toBe("none");
    }
  });
  it("rollout baseline never treats missing opens as old and staggers cohorts over 3 days", () => {
    const ids = Array.from({ length: 60 }, (_, k) => `worker-${k}`);
    const days = new Set(ids.map(rolloutCohortDay));
    expect([...days].sort()).toEqual([0, 1, 2]);
    const id = ids.find((x) => rolloutCohortDay(x) === 2)!;
    const rolloutAt = "2026-11-05T12:00:00Z"; // under 5 days before now
    expect(decideReconnectReminder({ ...base, workerId: id, lastVerifiedOpenAt: null, rolloutAt })).toEqual({ action: "none", reason: "rollout_grace" });
    expect(decideReconnectReminder({ ...base, workerId: id, lastVerifiedOpenAt: null, rolloutAt: "2026-11-04T06:30:00Z" }).action).toBe("send_reminder");
  });
});

describe("reminder push contract", () => {
  const W = "11111111-2222-4333-8444-555555555555", R = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
  const sent = Date.parse("2026-12-08T06:30:00Z");
  const msg = { type: "RECONNECT_REMINDER", worker_id: W, reminder_id: R, sent_at: "2026-12-08T06:30:00Z", expires_at: "2026-12-08T09:30:00Z" };
  it("own account only", () => {
    expect(parseReminderPush(msg, W, sent)?.reminderId).toBe(R);
    expect(parseReminderPush(msg, R, sent)).toBeNull();
    expect(parseReminderPush(msg, null, sent)).toBeNull();
  });
  it("delayed or expired message rejected", () => {
    expect(parseReminderPush(msg, W, sent + 3 * 3600_000)).toBeNull();
    expect(parseReminderPush({ ...msg, expires_at: "2026-12-09T06:30:00Z" }, W, sent + 6 * 3600_000)).toBeNull();
    expect(parseReminderPush(msg, W, sent - 10 * 60_000)).toBeNull();
  });
  it("bookings and OTP alerts win", () => {
    expect(reminderMayPresent({ liveOffer: false, locallyBusy: false, otpAlarmActive: false, activeJob: false })).toBe(true);
    expect(reminderMayPresent({ liveOffer: true, locallyBusy: false, otpAlarmActive: false, activeJob: false })).toBe(false);
    expect(reminderMayPresent({ liveOffer: false, locallyBusy: false, otpAlarmActive: true, activeJob: false })).toBe(false);
    expect(reminderMayPresent({ liveOffer: false, locallyBusy: false, otpAlarmActive: false, activeJob: true })).toBe(false);
  });
  it("duplicates shown once", () => expect(isDuplicateReminder(new Set([R]), R)).toBe(true));
  it("phone cannot claim server-only lifecycle steps", () => {
    expect(DEVICE_REPORTABLE.has("button_clicked")).toBe(true);
    expect(DEVICE_REPORTABLE.has("fcm_accepted")).toBe(false);
    expect(DEVICE_REPORTABLE.has("connectivity_verified")).toBe(false);
  });
  it("token errors classified without false invalidation", () => {
    expect(classifyFcmError("UNREGISTERED")).toBe("permanent_token");
    expect(classifyFcmError("INVALID_ARGUMENT", "Message body too large")).toBe("message_invalid");
    expect(classifyFcmError("INVALID_ARGUMENT", "The registration token is not a valid FCM registration token")).toBe("permanent_token");
    expect(classifyFcmError("SENDER_ID_MISMATCH")).toBe("config");
    expect(classifyFcmError("UNAVAILABLE")).toBe("transient");
  });
});
