import { displayText } from "@/i18n/display";

/**
 * Maps the server's Closing OTP attempt-protection answer (complete-booking-with-otp)
 * to a worker message. Display only: the server alone counts attempts and locks.
 */
export type ClosingOtpRefusal =
  | { kind: "wrong"; message: string }
  | { kind: "locked" | "too_fast" | "terminal" | "start_required"; message: string };

export function closingOtpRefusal(payload: Record<string, unknown> | null | undefined): ClosingOtpRefusal | null {
  const code = typeof payload?.code === "string" ? payload.code : null;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null);
  switch (code) {
    case "OTP_INCORRECT": {
      const left = num(payload?.attempts_remaining);
      return {
        kind: "wrong",
        message: payload?.policy_version === 2 && left !== null
          ? left === 1 ? displayText("Incorrect OTP. 1 attempt remaining.")
            : displayText("Incorrect OTP. {{count}} attempts remaining.", { count: left })
          : left === null
          ? displayText("Wrong OTP. Please ask the customer for the correct code.")
          : displayText("Wrong OTP. {{count}} attempts left.", { count: left }),
      };
    }
    case "OTP_LOCKED": {
      const secs = num(payload?.retry_after_seconds);
      const minutes = Math.max(1, Math.ceil((secs ?? 900) / 60));
      return { kind: "locked", message: displayText("Too many wrong OTPs. Try again in {{minutes}} minutes or call support.", { minutes }) };
    }
    case "OTP_LIFETIME_LOCKED":
      return { kind: "locked", message: displayText("This OTP is permanently locked. Please contact support.") };
    case "OTP_TOO_FAST":
      return { kind: "too_fast", message: displayText("Please wait a few seconds before trying again.") };
    case "START_NOT_VERIFIED":
      return { kind: "start_required", message: displayText("Start OTP has not been verified yet. Start the booking first.") };
    case "NOT_ASSIGNED":
      return { kind: "terminal", message: displayText("This booking is no longer assigned to you.") };
    case "BOOKING_NOT_COMPLETABLE":
      return { kind: "terminal", message: displayText("This booking can no longer be completed.") };
    default:
      return null;
  }
}
