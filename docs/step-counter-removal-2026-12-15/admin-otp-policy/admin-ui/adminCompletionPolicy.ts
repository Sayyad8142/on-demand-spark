/**
 * Admin completion policy (owner decision 15 Dec 2026).
 * Normal Admin completion = End OTP + verified Start where required (server-enforced).
 * Anything else is an emergency override: Admin only, mandatory reason, typed confirmation,
 * recorded as an Admin override and never as a Worker OTP completion.
 * Display/validation helpers only — the database is the authority.
 */
export const EMERGENCY_CONFIRMATION = "EMERGENCY OVERRIDE";
export const MIN_OVERRIDE_REASON_LENGTH = 10;

export function canSubmitEmergencyOverride(reason: string, typedConfirmation: string): boolean {
  return reason.trim().length >= MIN_OVERRIDE_REASON_LENGTH && typedConfirmation === EMERGENCY_CONFIRMATION;
}

export interface AdminCompletionResult { success?: boolean; error?: string; code?: string }

export function adminCompletionFailureMessage(res: AdminCompletionResult | null | undefined): string {
  switch (res?.code) {
    case "START_OTP_REQUIRED":
      return "Start OTP is not verified for this booking. The worker must enter the Start code first. For a genuine emergency, open the booking and use Emergency override.";
    case "CONFIRMATION_REQUIRED":
      return `Type ${EMERGENCY_CONFIRMATION} to confirm.`;
    case "REASON_REQUIRED":
      return `Enter a reason of at least ${MIN_OVERRIDE_REASON_LENGTH} characters.`;
    case "ALREADY_FINAL":
      return res.error || "This booking is already closed.";
    default:
      return res?.error || "Failed to complete booking";
  }
}

export interface CompletionEvidence { status: string; completion_source?: string | null; completed_by?: string | null }

/** How a completed booking was closed. Null while the booking is still open. */
export function completionMethodLabel(b: CompletionEvidence): string | null {
  if (b.status !== "completed") return null;
  if (b.completion_source === "admin" || b.completed_by === "admin") return "Admin emergency override — no End OTP";
  if (b.completion_source === "otp") return "Completed with End OTP";
  return "Completion method not recorded";
}
