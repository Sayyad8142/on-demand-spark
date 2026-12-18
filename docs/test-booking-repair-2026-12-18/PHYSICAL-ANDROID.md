# Physical Android verification checklist

Controlled package: `Didi-Now-Partner-Test-Booking-Eligibility-Test-10.0.10-110.apk` (56,659,689 bytes; SHA-256 `1a8c64af7cec0e5b2df8777ae414f917d528a2428b0ab40674b4837c89f7303b`). It is debug-signed for controlled testing, not a Play release. Install it as an update over the existing app without uninstalling. The hosted sender is currently OFF, so a real notification requires the owner-controlled activation sequence in `ELIGIBILITY-ACTIVATION.md`; an OFF refusal is not a phone-delivery failure.

These checks require the approved deployed sender, an authorized worker login and a physical phone. None is marked passed from source review, browser practice, native unit tests or APK compilation.

Record each stage separately: server provider acceptance, native FCM receipt, visible alert, audible ringtone, vibration, countdown, action and app navigation. Firebase acceptance alone is not delivery evidence.

## Complete journey

1. Install the approved test APK as an update over the existing app; do not uninstall or force-stop first.
2. Log in as the authorized approved or eligible legacy worker, allow notifications and confirm the app has ordinary notification registration. Separately verify pending, rejected, suspended, blocked, inactive and unreadable accounts are refused without a push; do not create or alter real accounts merely for this checklist.
3. Open Test Booking → Send Test Notification. Confirm only this worker's phone receives the data-only practice push.
4. Confirm the clearly labelled practice alert, ₹100, Maid Service, Demo Community, Tower 5, Flat 1204, Instant, countdown, ringtone and vibration.
5. Accept: sound/vibration stop, alert closes and practice details open. Confirm 2BHK and Demo Customer; Start OTP 1234 is visible.
6. Enter a wrong Start OTP, then 1234. Confirm In Progress. Enter a wrong Completion OTP, then 1234.
7. Confirm the success message and Done returns to a fresh ready-to-practise screen. Repeat with Reject and with timeout.

## Android delivery matrix

- App foreground; app background; swiped from recents; screen locked; screen unlocked.
- Notification permission denied; global notifications off; practice channel blocked; optional overlay permission unavailable.
- Missing/stale registration; token rotation; slow network; provider timeout; duplicate FCM; duplicate taps.
- Logout immediately after Send; login as another worker on the same phone; login on another device.
- A real offer arrives during sending, while the practice alert is visible, and after practice acceptance. Practice must yield and the real offer must behave normally.
- Start with an active real booking or waiting real offer: practice must be refused.
- Force-stopped app: do not claim delivery until Android permits it after reopening. Document OEM/Doze delays; late practice pushes must expire.

## Isolation evidence

Use two authorized workers from separate accounts/devices where possible. Capture before/after counts and identifiers for real bookings, booking requests, acceptance/score ledgers, earnings, wallet/payouts and OTP attempt records. No practice action may change them. Confirm the other worker receives nothing, `practice_push_attempts` has only the expected own-login attempt, and production OTP 1234 is never accepted by a real booking.

Restore the sender `off` after the controlled window. Publication and mandatory updates are not part of this checklist.
