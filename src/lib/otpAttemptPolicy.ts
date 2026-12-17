/** Display-only snapshot. Never computes or authorises a verification attempt. */
export type OtpStage = "start" | "end";
export type OtpAttemptState = {
  policyVersion: number; remaining: number | null; permanent: boolean;
  locked: boolean; until: number | null; serverNow: number | null;
};
export function parseOtpAttemptState(raw: unknown): OtpAttemptState | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const code = String(p.code ?? "");
  const version = p.policy_version === 2 ? 2 : 1;
  const date = (v: unknown) => typeof v === "string" && Number.isFinite(Date.parse(v)) ? Date.parse(v) : null;
  const retry = typeof p.retry_after_seconds === "number" && Number.isFinite(p.retry_after_seconds) && p.retry_after_seconds > 0 ? p.retry_after_seconds : null;
  const now = date(p.server_now) ?? (code === "OTP_LOCKED" && retry !== null ? Date.now() : null);
  const until = date(p.locked_until) ?? (code === "OTP_LOCKED" && retry !== null && now !== null ? now + retry * 1000 : null);
  const permanent = p.permanent_locked === true || ["OTP_LIFETIME_LOCKED", "LIFETIME_LOCKED"].includes(code)
    || (code === "LOCKED" && version !== 2 && until === null);
  const locked = permanent || ["LOCKED", "OTP_LOCKED"].includes(code) || (until !== null && now !== null && until > now);
  const left = p.attempts_remaining ?? p.attempts_left;
  if (version !== 2 && !locked && typeof left !== "number") return null;
  return { policyVersion: version, remaining: typeof left === "number" && Number.isInteger(left) && left >= 0 && left <= 5 ? left : null,
    permanent, locked, until, serverNow: now };
}
export function otpCountdown(state: OtpAttemptState | null, elapsedMs: number): number {
  if (!state?.locked || state.permanent || state.until === null || state.serverNow === null) return 0;
  return Math.max(0, Math.ceil((state.until - state.serverNow - Math.max(0, elapsedMs)) / 1000));
}
export const OTP_TEMPORARY_MESSAGE = "Too many incorrect attempts. Please confirm the correct OTP with the customer and try again in 5 minutes.";
export const OTP_MAXIMUM_MESSAGE = "Maximum OTP attempts reached. Please contact support to unlock this booking.";
