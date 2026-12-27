# Didi Now Worker P0 Phase 3 — final Android release certification

Corrected application source revision: `ecebcdc7bf87f133b77d874627c05fa18ecb3a1d`.

27 December 2026. Continue from ad3ed79de9b69b6868a567b21703e663dec1c7a0 and the saved 116 test candidate, not a restarted investigation. **PRODUCTION NO-GO.** Final source corrections are prepared; staging physical certification and production signing remain blocked.

## Confirmed remaining defect and correction

OfferTimer.recover returned early for any nonzero FCM expiry, while native service/activity checked only missing expiry. A legacy sender could therefore make an expired offer appear fresh before Accept. Phase 3 removes that bypass: every actionable FCM, service, activity, tray tap, queue drain, foreground delivery and activity resume uses an exact authenticated own booking_requests/bookings snapshot. It verifies exact booking/request, numeric generation where supplied, open request, pending unassigned booking, scheduled prealert-open flag and immutable timeout_at. A failed read, missing/ambiguous identity, missing trustworthy server time, closed booking or mismatched generation cannot create actionable controls. Existing poll/reconnect/resume paths can retry genuine valid offers; failed validation does not mark web offers durably presented.

Native reads HTTPS Date and subtracts full request duration plus a one-second precision margin. SystemClock.elapsedRealtime consumes the remaining window; receipt, send time, queue age and retries do not create or extend expiry. Memory leases are account/request/booking scoped, bounded to 64 entries, never persisted and reused for at most one second before a new presentation. Visible countdowns consume monotonic time for the exact offer; expired leases remain expired. Activity resumes disable controls during revalidation; in-flight acceptance is not cancelled. Queue hints have no display authority and are revalidated by the destination service/activity. Native generation passes through FCM, web bridge, persisted queue and exact tap preflight; same-deadline generation changes cannot inherit a prior tap.

Foreground coordinator validates before marking shown and removes its old “show anyway on network error” behavior and redundant booking read. Android foreground validation uses the same native bridge/snapshot; browser direct reads fail closed when Date is not CORS-exposed. The live browser response checked here does NOT expose Date. No new public RPC or broadened permission was installed; browser-only server-time compatibility remains Admin-owned. Valid Android paths can read HTTPS Date directly. Existing own-session RLS, booking foreign key and required SELECT columns were confirmed read-only.

The foreground Accept/Reject lease uses monotonic remaining time and verified generation; unvalidated legacy callers retain their old defensive checks. Exact backend RPC payloads, idempotent server-confirmed own-assignment recovery and active booking refresh are preserved. No V2 refusal falls back to legacy acceptance. Admin response code mapping and English/Hindi/Telugu wording are unchanged from Phase 2.

## Automated verification

- Native final compilation and testDebugUnitTest: **184 tests in 25 suites, zero failures**. Includes 120 conservative-server-clock/delayed/duplicate synthetic checks and 120 exact authenticated own-offer HTTP snapshots plus existing native regressions.
- Full Worker regression: **2,784 tests across 237 suites passed**, zero failures; see FINAL-TESTS.json and FINAL-WORKER-RESULTS.txt.
- Focused checks: authenticated exact transport, missing readable server time, account change, offline/online retry, 120 fresh-vs-28-minute-expired snapshots, exact generation, scheduled-open state, clock-skew tap, idempotent recovery and legacy-listener expiry guard.
- Browser synthetic running-app checks passed in English, Hindi and Telugu: forged fresh-looking push with expired backend row stays non-actionable; network-aborted Accept keeps offer open; slow response shows processing without premature success; identical-payload retry confirms; active booking/Home refreshes; native resume event refreshes; Reject confirms. All external requests were intercepted. Fixture screenshots are synthetic evidence, not real customer bookings or physical Android evidence.
- Existing force-update screen passed three-second progress/X enablement, dismissal and fresh reopen checks in all three languages. Its source and App shell remain unchanged.
- Independent review: zero critical/high findings at the reviewed snapshot. Later narrow clock-lease/tap/legacy-listener corrections passed focused, browser and native checks; no second automatic review was requested.
- Latest platform app build log: build OK. Native Android compilation also passed. No production APK was generated from stale web assets.
- Physical tests: **NOT RUN**. ADB lists zero devices. No staging SMS, FCM send, booking mutation or financial request occurred.

## APK/AAB identity and signing

No new installable Phase 3 APK/AAB is certified or delivered. Package remains **app.didisnow.worker**; source metadata remains **10.0.16 / 116**. A new release code will be selected only after the highest Play upload is known. The old Phase 2 116 debug APK is NOT this corrected source, uses a nonproduction certificate and connects to production; do not use it for these physical tests or to update live workers.

Original release signing configuration lives in android/app/build.gradle, reading ignored android/keystore.properties or four DIDI signing environment variables. None is available here. The GitHub Android workflow emits a debug APK and unsigned AAB, not proof of original release signing. Play App Signing status, original upload-key availability, app/upload certificate and maximum uploaded version are UNVERIFIED. Connected Play metadata read failed 403 because its Google Cloud project is already in use by another developer account. No key was created or replaced. See SIGNING-AND-ADMIN.md for exact owner actions and upload-vs-app-signing distinction.

Existing sessions, auth storage, refresh behavior, package, permissions and Firebase production configuration are unchanged in source. Session-preserving upgrade, OEM overlay delivery, FCM token registration and existing-installed-build compatibility are NOT physically certified. Never uninstall or clear worker data to work around signing mismatch.

## Isolated test preparation

PREPARE-ISOLATED-TEST.py is a separate disposable-source recipe, not a production flavor/config edit. It refuses missing owner approval, production URL/Firebase, nonpublishable keys or absent safeguards. It stages only under /tmp; replaces source endpoint/public key references and uses a separate staging google-services file without changing production release configuration. Required independent evidence covers synthetic accounts, blocked payments/payouts/customer notifications/real SMS, disabled copied jobs, no production credentials and controlled test-device FCM. Missing-approval, production-URL and nonpublishable-key refusals were exercised and passed without network requests. No approved staging URL/key/Firebase/evidence was provided; consequently no staging-connected APK can honestly be built yet. A safety JSON declaration is not proof that staging is isolated; owner must verify it independently before packaging.

PHYSICAL-ACCEPTANCE.md supplies exact foreground/background/locked/screen-off/delayed/expiry/incorrect-clock/offline-reconnect/simultaneous/active-refresh/Reject/practice/cancellation/force-update/language/upgrade procedures, all NOT RUN.

## Admin integration status

Read-only Dashboard snapshot **43b1f405** contains the consolidated acceptance package and rehearsal documentation. Owner identifies **58f91cd7** as its candidate; independent Git ancestry of that separate revision is unavailable in the snapshot. No competing Worker SQL/function is installed. Legacy try_accept_booking and exact try_accept_booking_v2 payloads, ALREADY_ACCEPTED recovery and additive server_at/codes remain compatible in source. Live own-session RLS/SELECT/foreign-key checks showed no newly required permission widening. Hosted signed-worker execution against the final installed Admin candidate is NOT RUN and not claimed. Admin rehearsal itself states incomplete full-restore/full-trigger-chain/managed-auth/device coverage; production remains Admin-owned and separately approved.

## Preserved behavior

PRESERVATION.json confirms 18 unchanged selected update, App, session, cancellation, OTP, payout/summary, package/version and permission sources compared with ad3ed79d. Pricing, earnings, scoring, bank collection, payout execution, Start/End OTPs, cancellation confirmation policy, scheduled dispatch and application design were not modified. Legacy endpoint retirement package remains unchanged. No deployment, publication, production data write, synthetic real-worker notification, payment, beneficiary or payout occurred.

The original reported “No more” incident remains unattributed; this phase closes the separately confirmed pre-display countdown defect, not a claim that the production incident is resolved. Native bridge/timer corrections require a newly packaged Android build after signing/staging gates pass; the old 116 APK does not contain them.

## Exact remaining owner actions

1. Correct Play developer-account connection; provide public App integrity app-signing/upload certificate fingerprints, App Signing enrollment and highest code across all tracks/artifacts/drafts.
2. Make the ORIGINAL approved upload key available only in the controlled release machine/secrets store, with alias/passwords kept out of chat; verify public fingerprint match.
3. Supply owner-approved staging URL/publishable key, separate Firebase file, synthetic test accounts and independently verified outbound safeguards. Keep credentials in secure configuration, never paste private keys/tokens here.
4. Provide dedicated Android phones/oldest-supported installed build and approve limited staging FCM/physical matrix. Record same-package same-certificate upgrade without uninstall and session/permissions/FCM retention.
5. Admin confirms final consolidated backend readiness/installation and hosted legacy/new compatibility, including browser server-time availability if browser-only actionable use is required.
6. After all above pass, select the next version code, build/sign/verify the release AAB/APK with the original key and request separate publication approval. Nothing here publishes to Play or activates force update.

## Source changes

Native: AuthoritativeOfferClock.kt, OfferTimer.kt, OwnOfferPreflight.kt, OfferV2.kt, MyFirebaseService.java, BookingOverlayService.kt, BookingAlertActivity.kt, BookingNotifications.kt, OfferQueue.kt, OverlayPlugin.java; native clock/preflight tests.
Worker: verifiedDisplayOffer.ts, bookingAlertCoordinator.ts, useUnifiedBookingAlerts.ts, useBookingRequestsRealtime.ts, useBookingPollingFallback.ts, fcm.ts/fcmOffer.ts, bookingAlertFallback.ts, bookingActions.ts; focused transport/coordinator/FCM/acceptance tests.
Preparation: Phase 3 docs, staging recipe, preservation/test evidence and roadmap only. No production configuration/signing/manifest/version or backend change.
