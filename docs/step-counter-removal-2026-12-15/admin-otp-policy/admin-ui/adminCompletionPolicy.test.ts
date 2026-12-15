import { describe, expect, it } from "vitest";
import { adminCompletionFailureMessage, canSubmitEmergencyOverride, completionMethodLabel, EMERGENCY_CONFIRMATION } from "./adminCompletionPolicy";

describe("Admin completion policy", () => {
  it("emergency override needs a real reason and the exact typed confirmation", () => {
    expect(canSubmitEmergencyOverride("Customer confirmed by phone, worker phone dead", EMERGENCY_CONFIRMATION)).toBe(true);
    expect(canSubmitEmergencyOverride("too short", EMERGENCY_CONFIRMATION)).toBe(false);
    expect(canSubmitEmergencyOverride("          ", EMERGENCY_CONFIRMATION)).toBe(false);
    expect(canSubmitEmergencyOverride("Customer confirmed by phone, worker phone dead", "emergency override")).toBe(false);
    expect(canSubmitEmergencyOverride("Customer confirmed by phone, worker phone dead", "")).toBe(false);
  });
  it("a refused normal completion explains the missing Start OTP instead of a generic error", () => {
    expect(adminCompletionFailureMessage({ success: false, code: "START_OTP_REQUIRED", error: "x" })).toMatch(/Start OTP is not verified/);
    expect(adminCompletionFailureMessage({ success: false, error: "Incorrect OTP" })).toBe("Incorrect OTP");
    expect(adminCompletionFailureMessage(null)).toBe("Failed to complete booking");
  });
  it("an override is never labelled as a Worker OTP completion", () => {
    expect(completionMethodLabel({ status: "completed", completion_source: "admin", completed_by: "admin" })).toBe("Admin emergency override — no End OTP");
    expect(completionMethodLabel({ status: "completed", completion_source: "otp", completed_by: "worker" })).toBe("Completed with End OTP");
    expect(completionMethodLabel({ status: "completed" })).toBe("Completion method not recorded");
    expect(completionMethodLabel({ status: "started", completion_source: null })).toBeNull();
  });
});
