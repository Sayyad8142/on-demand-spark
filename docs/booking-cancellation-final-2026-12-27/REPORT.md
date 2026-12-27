# Final booking cancellation integration — 27 December 2026

## Status
Source integration completed from Worker 35fa579b against the latest readable Admin snapshot 5af8d6ec and its `docs/cancellation-ownership-20261227/WORKER-CONTRACT.md`. **Not certified for production, no APK generated, no physical-device or actual FCM delivery claim.** The prior restoration audit was not repeated.

## Contract integration
- Web verifies through authenticated `get_my_booking_cancellation({p_booking_id})`, with no client worker ID passed as authorization. Worker identity resolves only by authenticated `workers.user_id`, with session scope rechecked after asynchronous reads.
- Native verifies by authenticated POST to `/rest/v1/rpc/get_my_booking_cancellation`, parsing a JSON object/null instead of a bookings table array. The server owns recorded-login/current-worker authorization; the client retains exact booking ID, current JWT, account epoch and presentation-grant checks.
- Both paths require immutable `cancellation_event_id`, `ownership_source=cancellation_snapshot`, cancelled status and server boolean `started`. Active assignment clearing no longer determines cancellation ownership.
- Own-list recovery uses `get_my_booking_cancellations` on resume; web also recovers on initial installation, browser visibility and reconnect. The window is seven days and limit 50, not an all-history export. Unknown/null/failed confirmation never infers reassignment or releases active work.
- Web deduplicates account/event and persists presentation only after the screen mounts. Multiple recovered web cancellations are queued until acknowledgement. Native deduplicates immutable events for verified notices and actual consumed presentation grants.
- Realtime cancellation rows are hints for the same RPC, not alternate cancellation authorization. Independently verified terminal-state active-booking refresh remains unchanged.
- Existing red screen, ID/time, acknowledgement, vibration, three single-phrase announcements and notification fallback are preserved. No booking assignment, OTP authorization, financial policy or payout source was changed.

## Modified code
- `src/lib/customerCancellation.ts`: snapshot parser/read, own identity, event/account dedupe, recovery, display acknowledgement, no null-as-reassignment behavior.
- `src/hooks/useActiveJob.ts`: cancelled realtime updates request snapshot verification.
- `src/App.tsx`: queue separate recovered cancellation screens through acknowledgement.
- `src/components/CancellationAlert.tsx`: mark presentation after mounting; design unchanged.
- `android/app/src/main/java/app/didisnow/worker/ConfirmedCancellation.kt`: authenticated snapshot JSON transport, event dedupe, bounded list recovery.
- `android/app/src/main/java/app/didisnow/worker/MainActivity.kt`: invoke native recovery on resume.
- Cancellation frontend/native tests, scoped architecture notes, roadmap and this report.

## Verification performed this turn
- **148 focused frontend tests, 16 suites passed**: 110 cancellation/acceptance/deadline/Start OTP tests plus 38 active-booking/reassignment/compatibility tests.
- Cancellation fixtures cover customer/Admin/system sources, server schedule, duplicate signals, acceptance-race retry, offline-to-online recovery, list recovery without push, null never clearing work, malformed contracts and account/event separation.
- Acceptance suite includes 120 synthetic exact booking/request/generation requests, retry/unknown outcome recovery and authoritative monotonic deadlines. Active-booking refresh and reassignment suites pass.
- Isolated browser rendering of the actual served cancellation screen passed English at 1280×1800, Hindi at 360×740 and Telugu at 320×640: red `rgb(220,38,38)`, title, ID/time, acknowledgement and exactly three **synthetic SpeechSynthesis requests** despite duplicate start calls. These are component checks, not end-to-end device delivery or audible speech certification.
- Latest platform typecheck: build OK. `git diff --check`: clean.
- Existing native red activity, cancellation speech module, booking acceptance action and coordinator sources remain unchanged. No new dependency, key or package name.
- Native Android compilation and native tests for this revised candidate: **NOT RUN**. JDK, Android SDK and adb are not available in the current sandbox. Prior native results at 35fa579b do not certify the revised native transport.
- Independent review raised legacy acknowledgement replay. The owner explicitly retired old APK/session/cache compatibility for a fresh launch; no legacy-key fallback was added. The new Admin snapshots are forward-only, without historical backfill. Native recovery now sends an explicit seven-day `p_since` as well as the limit. This review does not certify physical delivery.

## Actual backend and device evidence
A read-only query returned **no installed `get_my_booking_cancellation` or `get_my_booking_cancellations` functions** on the currently connected database. Admin's inspected package is staged, sender control OFF and not approved for production installation. Therefore this source must not be released against that database before coordinated installation.

The `send-fcm` cancellation log lookup returned **no logs**. No device, staging token or approved synthetic hosted cancellation was available. No actual FCM send or receipt was tested. Provider acceptance alone would not prove device receipt. Online delivery within 1–2 seconds remains **UNVERIFIED**.

## APK and signing
No updated APK is attached because the authorized signing setup is unavailable. All four existing `DIDI_KEYSTORE_FILE`, `DIDI_KEYSTORE_PASSWORD`, `DIDI_KEY_ALIAS`, `DIDI_KEY_PASSWORD` inputs and `android/keystore.properties` are absent. The existing release checker also refuses to proceed without the confirmed highest uploaded Play version code.

Package remains **app.didisnow.worker**. Base source metadata remains **10.0.16 / 116**, not a newly built APK; prior 117–119 bank-review APKs were separate offline debug variants. The final release version is deliberately not guessed before Play verification. Do not install an old debug APK as this correction or uninstall a worker app to bypass signing. No replacement keys were created.

Authorized build steps, once inputs and toolchain exist: confirm highest code across all Play tracks/drafts, set a greater matching code/name in Gradle and app config, run the existing release checker, sync/verify assets and permissions, build `assembleRelease` with the existing signing configuration, inspect the resulting APK package/version/certificate and checksum. Never silently substitute the debug certificate. Publication/force update/dispatch remain separately approval-gated.

## Physical-device test instructions — all currently NOT RUN
Use only Admin-approved isolated staging with synthetic workers/bookings and separate test Firebase configuration. Never create/cancel real customer bookings. Do not point a staging APK at the production financial/dispatch backend.

1. Install the authorized staging APK, sign in to synthetic Worker A and confirm current device/FCM registration. Keep Worker B signed in on another device to prove recipient isolation. Record Android/OEM/build and public APK certificate/version evidence.
2. For each test collect immutable cancellation event ID, synthetic booking ID, server cancellation time, sender result/FCM message ID (if returned), device receive time, verification completion, screen display time and acknowledgement. Never collect JWTs, full FCM tokens or session JSON.
3. Cancel assigned instant and scheduled bookings through isolated customer, Admin and system fixtures. Assert red full-screen, bold title, ID/time, vibration and exactly three audible “Booking Cancelled” announcements, then acknowledgement. Confirm active card/history and that Start/End actions/timers are no longer available for that booking.
4. Repeat with app foreground, background, another app open and screen locked. Where OS rules block a screen, assert a prominent cancellation notification and the verified screen after opening. Check permissions/channel settings without adding full-screen intent permissions.
5. Disconnect internet, perform the synthetic cancellation, reconnect and resume. Assert own-list recovery even with no push, once per immutable event. Resend the same hint and reopen: no repeated screen or speech.
6. Cancel while Accept is in progress; delay its response to simulate a network uncertainty. Verify final server assignment/cancellation state, cancelled active work removal, no success-only UI from an unconfirmed response and no cancellation screen dismissed by a late Accept for that same booking.
7. Check EN/HI/TE; normal acceptance overlay/sound/Reject and Start/End OTP remain intact on a separate valid synthetic booking. Check another account never receives or authorizes Worker A's cancellation.
8. Measure commit-to-device-receipt and commit-to-display separately. Only certify the 1–2-second normal-online target from actual repeated physical runs; offline and OS restrictions are separate outcomes.

| Scenario | Automated evidence this turn | Physical / actual FCM |
|---|---|---|
| Customer / Admin / system | Contract fixtures passed | NOT RUN |
| Instant / scheduled | Schedule and acceptance fixtures passed | NOT RUN |
| Foreground red alert | Isolated multilingual screen check passed | NOT RUN |
| Background / another app / locked | Existing native activity preserved; revised transport not compiled | NOT RUN |
| Offline reconnect / missed push | Authenticated recovery fixtures passed | NOT RUN |
| Cancellation during Accept | Race retry + acceptance regressions passed | NOT RUN |
| Exactly-three voice / vibration | Three synthetic speech requests; no audible/vibration measurement | NOT RUN |

## Essential external gates
1. Admin-provisioned isolated staging with installed snapshot/list RPCs, coordinated sender, synthetic accounts and test Firebase; separately approved sending. Historical 15 cancellations remain an Admin-owned, separately approved evidence repair, not replayed here.
2. Existing authorized signing configuration, Play version/certificate evidence and Android release toolchain. No replacement key or new listing is assumed.
3. A dedicated physical Android testing environment for actual FCM, audible speech, vibration, OS-state matrix and measured delivery latency.

Nothing published, deployed, charged, cancelled on production or force-updated; live dispatch was not resumed.
