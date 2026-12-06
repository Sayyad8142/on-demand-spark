import { describe, expect, it } from "vitest";
import { closingOtpRefusal } from "@/lib/closingOtpAttempts";

describe("closingOtpRefusal", () => {
  it("shows the attempts left on a wrong code", () => {
    expect(closingOtpRefusal({ code: "OTP_INCORRECT", attempts_remaining: 3 })).toEqual({ kind: "wrong", message: "Wrong OTP. 3 attempts left." });
  });
  it("shows the lock in whole minutes", () => {
    expect(closingOtpRefusal({ code: "OTP_LOCKED", retry_after_seconds: 840 })?.message).toBe("Too many wrong OTPs. Try again in 14 minutes or call support.");
  });
  it("maps too fast, reassigned and closed bookings", () => {
    expect(closingOtpRefusal({ code: "OTP_TOO_FAST" })?.kind).toBe("too_fast");
    expect(closingOtpRefusal({ code: "NOT_ASSIGNED" })?.kind).toBe("terminal");
    expect(closingOtpRefusal({ code: "BOOKING_NOT_COMPLETABLE" })?.kind).toBe("terminal");
  });
  it("explains lifetime lock and required Start OTP without retrying", () => {
    expect(closingOtpRefusal({ code: "OTP_LIFETIME_LOCKED" })).toEqual({
      kind: "locked",
      message: "This OTP is permanently locked. Please contact support.",
    });
    expect(closingOtpRefusal({ code: "START_NOT_VERIFIED" })).toEqual({
      kind: "start_required",
      message: "Start OTP has not been verified yet. Start the booking first.",
    });
  });
  it("leaves unknown answers to the existing handling", () => {
    expect(closingOtpRefusal({ error: "Booking already completed." })).toBeNull();
    expect(closingOtpRefusal(null)).toBeNull();
  });
});
