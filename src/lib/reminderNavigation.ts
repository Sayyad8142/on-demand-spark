/** Reminder taps never bypass sign-in or interrupt the existing OTP screens. */
export function reminderNavigationDecision(owner: unknown, userId: string | undefined, authLoading: boolean, pathname: string): 'wait' | 'ignore' | 'home' {
  if (authLoading) return 'wait';
  if (typeof owner !== 'string' || !userId || owner !== userId) return 'ignore';
  if (/\/(start-booking|complete-booking|otp-verify)(\/|$)/.test(pathname)) return 'ignore';
  return 'home';
}
