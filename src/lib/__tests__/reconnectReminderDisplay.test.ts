import { describe, expect, it } from "vitest";
import { appVersionAtLeast, decideReminderDisplay, isOutdatedByOpen, lifecycleEventFor, parseDisplayVerdict, SUPPORTED_DEVICE_EVENTS, type DisplayOutcome } from "@/lib/reconnectReminder";
import { CURRENT_VERSION_NAME } from "@/config/version";

const SENT = Date.parse("2026-12-08T06:30:00Z");
const base = { now: SENT + 60_000, expiresAt: SENT + 3 * 3600_000, sentAt: SENT, sameAccount: true, bookingYieldAt: 0, handlingStartedAt: SENT + 1000,
  liveOffer: false, locallyBusy: false, activeJob: false, startOtp: false, closingOtp: false, lastVerifiedOpenMs: null as number | null,
  verdict: "allow" as const, canOverlay: true, notificationsEnabled: true };

describe("Stay Connected display verdict", () => {
  it("fails closed on any server answer except success+suppress=false", () => {
    expect(parseDisplayVerdict(true, { success: true, suppress: false })).toBe("allow");
    expect(parseDisplayVerdict(true, { success: true, suppress: true })).toBe("suppress");
    expect(parseDisplayVerdict(true, { success: true })).toBe("unverified");
    expect(parseDisplayVerdict(true, { success: false, suppress: false })).toBe("unverified");
    expect(parseDisplayVerdict(false, { success: true, suppress: false })).toBe("unverified");
    expect(parseDisplayVerdict(true, null)).toBe("unverified");
  });
  it("discards reminders sent before the latest genuine open", () => {
    expect(isOutdatedByOpen(SENT, SENT + 1)).toBe(true);
    expect(isOutdatedByOpen(SENT, SENT - 1)).toBe(false);
    expect(decideReminderDisplay({ ...base, lastVerifiedOpenMs: SENT + 30_000 })).toBe("suppress_recent_open");
  });
  it("bookings, active jobs and both OTPs always win", () => {
    const cases: [Partial<typeof base>, DisplayOutcome][] = [
      [{}, "display"], [{ liveOffer: true }, "skip_booking_offer"], [{ locallyBusy: true }, "skip_booking_offer"],
      [{ activeJob: true }, "skip_active_job"], [{ startOtp: true }, "skip_start_otp"], [{ closingOtp: true }, "skip_closing_otp"],
      [{ bookingYieldAt: SENT + 5000 }, "suppress_booking_started"], [{ sameAccount: false }, "suppress_account_changed"],
      [{ now: base.expiresAt }, "expired"], [{ verdict: "unverified" as never }, "suppress_unverified"],
      [{ canOverlay: false, notificationsEnabled: false }, "notifications_disabled"], [{ canOverlay: false }, "display"],
    ];
    for (const [patch, want] of cases) expect(decideReminderDisplay({ ...base, ...patch })).toBe(want);
  });
  it("reports only events the Admin contract accepts", () => {
    const all: DisplayOutcome[] = ["display", "skip_booking_offer", "skip_active_job", "skip_start_otp", "skip_closing_otp", "suppress_recent_open", "suppress_server", "suppress_unverified", "suppress_account_changed", "suppress_booking_started", "expired", "notifications_disabled"];
    for (const o of all) { const e = lifecycleEventFor(o); if (e) expect(SUPPORTED_DEVICE_EVENTS).toContain(e); }
    expect(lifecycleEventFor("skip_closing_otp")).toBeNull();
    expect(lifecycleEventFor("notifications_disabled")).toBe("failed");
  });
  it("backend minimum version distinguishes this build from all older ones", () => {
    expect(appVersionAtLeast(CURRENT_VERSION_NAME, "10.0.08")).toBe(true);
    for (const old of ["10.0.07", "10.0.7", "10.0", "9.9.99", "6.0.64"]) expect(appVersionAtLeast(old, "10.0.08")).toBe(false);
    expect(appVersionAtLeast(null, "10.0.08")).toBe(false);
    expect(appVersionAtLeast("10.0.08-beta", "10.0.08")).toBe(false);
  });
});
