# Booking cancellation restoration — 27 December 2026

## Final status
Source correction and focused automated verification completed. **NOT physically certified; NOT deployed or published.** Native cancellation changes require a new authorized Android release. No new APK was generated or distributed for this request.

## Confirmed root cause
The app/native presentation paths contradicted each other:
- `src/App.tsx:showCancellationAlert` returned immediately for Android pre-start cancellations, assuming the native red screen already appeared. This guard originated in `cb79a53f` on 9 December 2026, 09:09:36 UTC.
- `2ffcc7b2` on 9 December 2026, 09:28:13 UTC intentionally stopped native cancellation presentation, retaining only an unverified hint and a neutral booking-update notification. It correctly avoided trusting push data, but did not remove the app's suppression guard or replace it with verified native presentation.
- The web screen was a neutral card, not the requested full-screen red alert.
- Web and native plugin speech used “Booking cancelled. Booking cancelled.” three times: six phrases. The disconnected old red activity instead looped a recording and vibration until dismissal/45 seconds.
- Active-only refreshes could silently omit cancelled bookings after reconnect without reading their terminal state. A hint arriving before the cancellation commit was also discarded when the first read still said active.

This is confirmed source history, not the date a particular deployed worker first experienced it. Affected installed versions, workers and incidents cannot be attributed without installed-build/device evidence. Recent acceptance corrections preserved these earlier defects; acceptance RPCs and dispatch were not changed here.

## Correction
- Restore the existing red cancellation screen, booking ID, server schedule when present, white bold heading, vibration, acknowledgement and exactly three single-phrase TTS requests.
- Authenticate native reads using the existing login refresh and `_my_worker_id`; require exact booking ID, own worker and `status=cancelled`. A push alone never clears active work or grants a cancellation screen.
- Reuse `BookingCancellationActivity` with an account-bound, short-lived in-process grant. Mark presentation on activity consumption, not on receipt; persistent native dedupe is worker+booking scoped. Expired grants and replaced sessions are refused.
- Existing foreground app uses the native presenter when handled; otherwise it displays the restored red app screen. Missing plugin no longer suppresses the alert. The screen stays until acknowledged, not automatically closed at 45 seconds.
- Background push verifies on a separate thread, stops only that booking's alarm/offer lock and posts a prominent verified notification. Attempt the existing activity only when foreground/unlocked or overlay permission permits. Android can still deny/ignore background launches; notification and retained hint allow verification and presentation on open. No full-screen-intent permission or new dependency was added.
- Preserve a bounded native pending hint through cold/resume listener readiness. Reconnect, visibility and Capacitor resume retry unresolved app hints; active-only refetch explicitly verifies the previously visible booking before forgetting it.
- Confirmed cancellations remove active actions, refresh history and navigate cancelled Start/End OTP screens Home. OTP RPCs remain server authoritative. A delayed acceptance confirmation for the same booking no longer hides its cancellation.
- Cancellation speech does not use the old recording with unknown phrase count. The native TTS completion callback releases the web speech lock. If TTS is unavailable/fails, the visual/notification path remains, but successful audible speech cannot be guaranteed. Device volume, DND and OEM restrictions still require physical checks.

## Changed files and functions
| File | Changes |
|---|---|
| `src/App.tsx` | `showCancellationAlert`, cancellation event/Accept race handling, existing popup replaced by shared restored screen |
| `src/components/CancellationAlert.tsx` | Red alert, ID/server schedule, acknowledgement, English/Hindi/Telugu critical message bundle |
| `src/lib/customerCancellation.ts` | `verifyCancellationSignal`, `installCancellationHandling`, schedule in confirmed details, bounded reads and session lifetime checks |
| `src/lib/nativeCancellation.ts` | `presentNativeCancellation`, missing-plugin app fallback |
| `src/lib/cancellationVoice.ts` | Single phrase, three requests, completion and interruption handling |
| `src/hooks/useActiveJob.ts` | Missing prior booking during active-only refetch triggers terminal-state verification |
| `src/pages/Bookings.tsx` | Refresh history on verified cancellation |
| `src/pages/StartBooking.tsx`, `CompleteBooking.tsx` | Close cancelled booking actions; cancelled initial reads redirect Home |
| `src/i18n/config.ts`, `cancellationMessages.ts`, `locales/{en,hi,te}.json` | Compact critical messages and acknowledgement translations |
| `android/.../ConfirmedCancellation.kt` | Own-session exact-row verification, account-safe grant, native red presenter and notification fallback |
| `android/.../BookingCancellationActivity.java` | Existing activity restored with verified grant, ID/time, finite speech/vibration and acknowledgement |
| `android/.../CancellationVoicePlugin.java` | Single cancellation phrase; completion event; no unknown-count recording for cancellation |
| `android/.../CancellationSignalRules.kt` | Own cancellation and exactly-three completion rules |
| `android/.../MyFirebaseService.java` | Cancellation hints use verified native path; remove old unverified spoken notification channel |
| `android/.../OverlayPlugin.java` | `showConfirmedCancellation`, independently verifies before presentation |
| `android/.../MainActivity.kt` | Reverify retained pending hint on resume/cold-open |
| Cancellation component/lib/native tests | New rules, activity speech requests, account changes, duplicates, reconnect, race tests |
| `roadmap.md`, architecture guidance | Current status and cancellation safety rule |

## Backend evidence — read-only
- Installed `trg_notify_assigned_worker_booking_cancelled` invokes `notify_assigned_worker_booking_cancelled`; function contains `BOOKING_CANCELLED`, old-worker targeting and `send-fcm`.
- Cancelled rows: 306 customer (`user`), 369 Admin, 7 system. 181 currently retain an assigned worker; latest assigned cancellation timestamp read was 27 December 2026, 08:54:25 UTC.
- Existing booking SELECT policies permit own assigned worker reads, including cancelled rows.
- **15 cancelled rows have `accepted_at` but `worker_id=NULL`.** This does not establish when/why linkage was cleared. Current own-worker checks cannot safely identify the former worker from such a row. Admin must provide a verified session-bound cancellation snapshot/history reader preserving original assignment, or retain that linkage. Do not authorize using a worker ID supplied by the phone or a push.
- No matching recent `send-fcm` logs were available. Trigger installation is not proof of FCM send success or physical device receipt. Actual backend-to-device delivery remains **NOT VERIFIED**.
- No production schema, function, financial record or booking was changed. No SQL package was independently installed.

## Verification
- **148 focused frontend tests / 16 suites passed.** Includes customer/Admin/system cancellation classification, server schedule, duplicate signals, cancellation/Accept race, offline→online retry, own-worker exclusion, exactly three browser speech requests, active-cache/refetch/acceptance, FCM routing, Start OTP, update behavior and language loading.
- **41 native tests / 5 suites passed**, compiled Kotlin and Java in the offline Android test tree. Suites: CancellationSignalRules 7, ConfirmedCancellation 5, StartOtpAlarm 21, OfferAcceptRules 5, AuthoritativeOfferClock 3. The actual cancellation activity requested `Booking Cancelled` exactly three times under Robolectric; that is Android simulation, not audible physical output.
- Browser actual-app journeys passed: customer/en at 1280×1800, Admin/hi at 360×740, system/te at 320×640. Each verifies red screen, ID/time, 3 speech calls, vibration API call, duplicate suppression, same-booking late Accept, acknowledgement and active card removal. Measured fixture display times approximately 37–55 ms; **not live FCM latency**.
- Latest platform typecheck: build OK. Independent review: zero critical/high findings on the restoration snapshot. Later changes added exact activity-speech coverage, critical display translations and same-booking Accept protection.
- First native attempt was refused by the existing web-asset verifier because the reused bank-review assets omitted normal app markers; rebuilt/copied current normal assets in `/tmp` and verification/compilation passed. No release verifier was bypassed.

| Requested scenario | Automated result | Actual backend/physical result |
|---|---|---|
| Customer cancellation | PASS confirmed-row test + actual-app synthetic browser | NOT RUN |
| Admin cancellation | PASS confirmed-row test + actual-app synthetic browser | NOT RUN |
| System cancellation | PASS confirmed-row test + actual-app synthetic browser | NOT RUN |
| Instant booking | PASS synthetic active booking journey | NOT RUN |
| Scheduled booking | PASS server schedule display and cancellation classification | NOT RUN |
| Cancellation during Accept | PASS retained hint retry; late same-booking Accept does not close red screen | NOT RUN |
| App foreground | PASS synthetic browser + native activity simulation | NOT RUN |
| Background/another app | Native path compiles; verified grant/account/dedupe rules pass | NOT RUN |
| Locked screen | Permission-restricted fallback implemented; no unauthorized full-screen intent | NOT RUN |
| Travelling | Same background/foreground paths; no location dependency | NOT RUN |
| Offline/reconnect | PASS installed online retry test; active-refetch recovery wired | Actual Android reconnect NOT RUN |
| Cancellation heard exactly three times | PASS three browser/native simulated speech requests | Physical audible output NOT RUN |
| 1–2 second online delivery | Fixture display fast; no live latency claim | NOT VERIFIED |

## Essential remaining gates
1. Admin confirmation/recovery contract for cancelled assignments whose `worker_id` is cleared; hosted FCM sender success evidence.
2. Approved isolated test account/booking plus physical Android device to certify foreground/background/locked/other-app/offline behavior, real vibration/speech and 1–2 second delivery. `adb devices` showed no connected devices.
3. Authorized new Android build/release using the existing signing process. Package remains `app.didisnow.worker`; signing keys/version/signing compatibility were not changed. No APK/AAB, publication, force-update or dispatch activation in this request.

No claim of full resolution or physical certification is made.
