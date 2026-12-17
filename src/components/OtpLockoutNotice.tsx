import { Button } from "@/components/ui/button";
import { displayText, useWorkerLanguage } from "@/i18n/display";
import { OTP_MAXIMUM_MESSAGE, OTP_TEMPORARY_MESSAGE, type OtpAttemptState } from "@/lib/otpAttemptPolicy";
export function OtpLockoutNotice({ state, seconds, unavailable, refresh }: {
  state: OtpAttemptState | null; seconds: number; unavailable: boolean; refresh: () => unknown;
}) {
  useWorkerLanguage();
  if (!state?.locked && !unavailable) return null;
  return <div className="mt-6 max-w-sm rounded-xl border border-border bg-muted/50 p-4 text-center" data-testid="otp-lockout">
    {state?.locked && <>
      <p role="alert" className="text-sm font-medium">{state.permanent ? displayText(OTP_MAXIMUM_MESSAGE)
        : state.policyVersion === 2 ? displayText(OTP_TEMPORARY_MESSAGE)
        : displayText("Too many wrong OTPs. Try again in {{minutes}} minutes or call support.", { minutes: Math.max(1, Math.ceil(seconds / 60)) })}</p>
      {!state.permanent && <p role="timer" aria-label={displayText("OTP lockout countdown")} className="mt-3 text-2xl font-semibold tabular-nums">{Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}</p>}
      {state.permanent && <Button asChild variant="outline" className="mt-3"><a href="tel:8008180018">{displayText("Contact Support")}</a></Button>}
    </>}
    {(unavailable || state?.locked && !state.permanent && seconds === 0) && <>
      <p className="mt-2 text-sm">{displayText("Checking OTP status. Please reconnect before trying again.")}</p>
      <Button variant="outline" className="mt-3" onClick={refresh}>{displayText("Check OTP status")}</Button>
    </>}
  </div>;
}
