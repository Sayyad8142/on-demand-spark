# Test Booking audit and implementation report — 18 December 2026

## Verdict

**GO for the repaired local practice experience and controlled source package. NO-GO for real-notification/release claims until the separately approved sender deployment, authorized-session validation and physical Android checks pass.**

The normal sending switch remains OFF. No production SQL, Edge Function deployment, FCM submission, app publication or mandatory update was performed. No real booking, customer, dispatch, earnings, wallet, payout, score or OTP workflow was executed.

## Exact root cause

1. `src/lib/practiceNotification.ts` sets `PRACTICE_PUSH_ENABLED=false`. Normal web/Play/OTA builds therefore return `approval` before native preparation or a sender request.
2. `practiceSendAllowed()` otherwise requires the historical exact pilot build key and Sid's login. An ordinary build/account cannot send.
3. The hosted sender also has a server-side OFF gate. Fresh anonymous and invalid-token POSTs on 18 December returned HTTP 503 `{sent:false,reason:"approval_required"}`. Thus the worker-facing message is caused by two intentional approval gates, not a missing screen or a bypassable error.
4. The previous Training Checks “FCM notification sent = Failed” reflects this refused send. It is not evidence that the current worker's token, Firebase credentials or Android receipt failed: no notification was submitted.
5. Firebase service-account and practice setting names exist, but secret values and current credential validity were not read. Current worker token readiness and physical receipt require an authorized Android session.

## Existing architecture verified

- `TestBooking.tsx` + pure `practiceBooking.ts` hold a local practice state machine. It has no real booking ID or production RPC contract.
- `practiceNotification.ts` sends only a random practice UUID, expiry and native current-token fingerprint. It never sends a worker ID or raw token.
- The isolated `send-practice-notification` verifies Supabase Auth in code, resolves exactly one `workers.user_id`, checks active Android registration and real work twice, uses the practice-only claim/outcome journal and sends a data-only FCM `PRACTICE_BOOKING` message.
- `practice_push_attempts` is separate from operational bookings. Fresh read-only checks: RLS enabled; anonymous/authenticated SELECT denied; service-role SELECT allowed; claim/record EXECUTE service-role only; Admin reader role-guarded; zero attempts.
- Android routes practice messages before payload logging, heartbeat, booking ACK, OfferQueue or production booking handling. Separate practice classes reuse the real alert layout and packaged ringtone/vibration/countdown but keep Accept/Reject local.
- The general production `send-fcm` path was not reused because it accepts worker targets and owns production token/booking behavior.

## Selected solution

Retain the isolated local practice journey plus the existing authenticated sender and native practice presentation. This avoids a second notification system and avoids creating server-side practice customer bookings or OTP records. The existing journal already enforces unique login+practice IDs, one outstanding send attempt, serialized duplicate protection, an approved three-per-hour per-login limit and 30-day lazy evidence cleanup. No new ad-hoc rate limiter or migration was added.

The staged sender now supports two explicit modes: with both pilot restrictions, one approved login/device; with neither, every verified worker but only that worker's own current active Android device. The currently deployed sender was not edited. General release requires separately removing pilot restrictions and enabling both approved gates.

## Implemented worker experience

- Simple heading, Practice Only explanation, Send button/loading, friendly errors/Try Again and optional on-screen practice. Technical Training Checks removed from the worker screen; internal evidence state and Admin journal remain.
- Exact fictional details: Maid Service, ₹100, Demo Community, Tower 5, Flat 1204, 2BHK, Instant, Demo Customer, Start/Completion OTP 1234.
- Practice alert label and native tray text clearly identify practice. Web and native visible labels support English, Hindi and Telugu; protocol IDs remain unchanged.
- Accept opens local details; wrong OTPs show practice-only validation; correct Start changes to In Progress; correct Completion shows the requested success message. Done creates a fresh session; Reject/timeout allow another attempt.
- Accepted/in-progress local sessions expire after 15 minutes. Offer/countdown expiry remains 60 seconds. A real booking now blocks even an accepted native practice from later restoration.
- The page no longer reads the raw `workers.fcm_token`; the native plugin fingerprints the phone's current token and the server compares it with the verified worker's stored active Android token.

## Files changed

Frontend: `src/pages/TestBooking.tsx`, `src/lib/practiceBooking.ts`, `src/lib/practiceNotification.ts`, `src/hooks/usePracticeSafety.ts`, `src/i18n/practice.ts`, and focused practice tests.

Native Android: `PracticeAlertActivity.kt`, `PracticeNotificationsPlugin.kt`, `PracticePushReceiver.kt`, new display-only `PracticeText.kt`, and native practice tests. Production `MyFirebaseService`, `BookingAlertActivity`, `BookingOverlayService` and the shared alert layout are unchanged.

Backend preparation only: staged sender `index.ts` and `adapters.ts`, plus its staging rule. **Nothing under `supabase/functions/` changed.** Existing database objects are unchanged.

Documentation/tracking: this report, activation/rollback instructions, physical-phone checklist and `roadmap.md`.

## Security and production isolation

- Strict request fields reject supplied worker IDs, arbitrary tokens, booking IDs, OTPs and prices.
- Verified server session owns identity and device selection; no anonymous sending, phone relinking or cross-worker target.
- FCM payload has only practice type/session/expiry/token fingerprint/check time; no real booking/customer/OTP/financial identifiers and no top-level notification block.
- Native receipt is deduped and bound to prepared session, account, current token fingerprint, expiry and real-work state. Token changes/logout cancel; delayed/uncertain sends do not auto-resend.
- Practice OTP exists only in the local reducer for `practice-*` IDs. No production OTP function, attempt counter or lock is called.
- Practice code has no writes to bookings, requests, offers, availability, earnings, scores, wallet, commissions or payouts. ₹100 is display-only.
- Real booking messages preempt practice; active real work or a waiting offer refuses practice. Practice never marks the worker busy or changes availability/dispatch.

## Verification stages

### Passed offline/browser

- 106 focused frontend/sender tests: exact sample, local OTP sequence, real-ID OTP refusal, expiry, retry/reset, duplicate/uncertain sends, strict fields, own-device binding, optional pilot and general-worker isolation, no production writes, token redaction and real-work refusal.
- Python Playwright at 360×800 in English/Hindi/Telugu and 1280×1800 in English: intro, alert, all fictional details, wrong/correct Start and Completion OTP, success, Done reset, Reject and repeat. No horizontal overflow, page errors or technical checklist. Screenshots visually reviewed.
- Full frontend regression: **214 files / 2,026 tests passed** with two capped workers. The initial uncapped run had seven unrelated PGlite setup timeouts; the capped rerun passed without changing application or test code.
- Production Vite build, Capacitor Android synchronization and the shared notification/permission/bundle verifier passed. **109/109 production web files** match the synchronized Android copy byte-for-byte. Unrelated regenerated icon binaries were restored; the approved artwork is unchanged.
- Native Android: **22 suites / 163 tests passed**, with zero failures, errors or skips; debug APK compilation succeeded. APK `Didi-Now-Partner-Test-Booking-Test-10.0.10-110.apk` is 56,659,145 bytes, SHA-256 `77da0f1542da08f3fd308ca5342cf16c266fc6dca3d7a122e551d0f8da0726c2`. Its v2 signature has one signer; package `app.didisnow.worker`, version `10.0.10 (110)`, target SDK 36. All 108 non-placeholder web payload files match production `dist`; Android omits only the empty `sounds/.gitkeep`.

### Live/read-only evidence

- Hosted OFF refusal verified for anonymous/invalid-token callers. No authenticated live send was attempted.
- Production journal permissions/RLS and zero attempts verified read-only. No operational before/after claim is made because no real send or practice device session occurred.

### Not verified / external gates

- Firebase credential validity, validate-only provider acceptance, real FCM acceptance, actual Android receipt/overlay, audible ringtone, vibration, locked/background/swiped-app behavior and all physical interruption cases.
- Two authorized real-worker sessions/devices, current worker token parity, other-worker non-receipt and operational before/after comparisons.
- ADB reported no connected phone. Browser local practice is not evidence of FCM or native overlay delivery.

## Approval, package and rollback

See `ACTIVATION.md` for the exact OFF → validate → bounded ON sequence, general-worker approval boundary and rollback. See `PHYSICAL-ANDROID.md` for the device matrix.

A new Android APK/AAB is required for these native changes. The test APK proves compilation only; it is not a signed Play release and does not activate the OFF sender. No publication or mandatory update is approved.

The Files delivery copy adds the final commit ID after the source commit is created; a commit cannot contain its own ID.
