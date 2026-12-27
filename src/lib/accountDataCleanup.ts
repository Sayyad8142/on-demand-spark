import { clearStartupCache } from "./startupCache";
import { clearSignupUpi } from './upiOnboarding';
import { takeSignupBank } from './bankOnboarding';

/** Only account-specific state; preserve language and unrelated preferences. */
export const ACCOUNT_STORAGE_KEYS = [
  "didi-worker-session", "didi_session", "sb-paywwbuqycovjopryele-auth-token",
  "didi-worker-auth-draft-v1", "didi_otp_verify_state", "guest_mode", "demo_mode",
] as const;

export function clearAccountBrowserData(local: Pick<Storage, "removeItem"> = localStorage, session: Pick<Storage, "removeItem"> = sessionStorage): void {
  clearSignupUpi(); takeSignupBank();
  for (const key of ACCOUNT_STORAGE_KEYS) {
    local.removeItem(key);
    session.removeItem(key);
  }
  if (session === sessionStorage) for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith('bank-applicant:') || key.startsWith('bank-verification-attempt:')) session.removeItem(key);
  }
  // Cached profile/identity for instant start-up belongs to the account that just left.
  if (local === localStorage) clearStartupCache();
}

export function confirmedMissingWorker(first: { data: unknown; error: unknown }, second: { data: unknown; error: unknown }): boolean {
  return !first.error && !second.error && first.data === null && second.data === null;
}