# Worker inactivity reminder and FCM connectivity corrections — 17 December 2026

## Release verdict

**NOT READY for production reminder activation or signed-store release.** Worker corrections and an additive Admin installation contract are prepared. No production migrations, Edge deployments, scheduler repairs, real-worker reminders, publication or Mandatory Update activation occurred. Device-registration-v2 and both diagnostic-upload gates remain OFF. The reminder server master cannot be active: its infrastructure is absent in the read-only check this turn. Client reminder capability is unchanged; it requires the new authenticated v2 server verdict before displaying anything.

## Corrected Worker issues — before and after

| Issue | Before | Candidate behavior | Boundary |
|---|---|---|---|
| Delayed activity upload | No-argument RPC stored server receipt time as opening | Original foreground observed timestamp+event ID; separate received time in staged additive ledger | Requires Admin installation; no legacy receipt-time fallback |
| Stalled/open retries | No request bound, reconnect retry count not a true finite cap |6s request bound, two2s/5s retries, original time/ID retained; online/auth/foreground recovery | Pending observation is memory-only; app death can lose unacknowledged evidence |
| Background/unknown activity | Background paths existed alongside legacy activity fields; missing opening could become eligible after rollout | New hook only visible foreground; unknown openings are excluded from confirmed inactivity | Admin scheduler must adopt new ledger; never backfill |
| Out-of-order opens | Server receipt could refresh inactivity for an old opening | Additive SQL advances only newer actual observation, duplicate request retains original receipt | Staged SQL tested offline, not deployed |
| Token-on-open short circuit | Healthy server row could skip retrieving phone's actual current token | Current Firebase token retrieved on every genuine open/resume; unchanged healthy registration not rewritten | Firebase retrieval is not delivery evidence |
| Overlapping token work | Independent refresh/repair paths could overlap writes | Shared account/token single-flight and serialized writer; current-token comparison; compare-and-swap | Cross-device lease requires Admin all-writer plan |
| Token retrieval failure | Long register polling and periodic rechecks |6s bound, two finite retry delays, event-driven reconnect/auth/resume; no new continuous polling | Existing unrelated heartbeat/health schedules preserved |
| Repeated registration callbacks | Could schedule overlapping/recursive repairs | Same rotation token callback deduped; one queued rerun during in-flight synchronization | Real new rotations can trigger a fresh finite burst |
| Invalid cached token | Sync could mark any returned token active | Same server-invalid token is not resurrected merely because Firebase returns cached copy | Confirmed invalid-token reacquisition needs coordinated backend/Firebase verification |
| Logout entry points | Profile and successful deletion bypassed shared cleanup; broad storage clear erased preferences | Both use existing Auth signOut; immediate account invalidation, native association clear and bounded remote cleanup | Existing one-worker global logout behavior retained; old-device conditional lease logout pending Admin |
| Pending token clearing | A late clear could remove a newly rotated pending token | Clear only if pending token equals the token actually synchronized | Does not delete Firebase registration |
| Late account requests | Pending writes could outlive cache clear | Startup scopes now expose abort signal; token requests canceled/discarded on account change | An already committed request cannot be undone; RLS/own-user checks unchanged |
| Late native session refresh | In-flight refresh could restore token stores after logout | Shared native epoch/lock and latest-refresh-token comparison before persisting | Android integration compilation/device test pending |
| Late native rotation callback | Background send could run under changed login | Captured account+epoch and current Firebase token checked before existing boot/heartbeat sends | Native all-writer device fencing still pending Admin |
| Web language labels | Raw `Reconnect_Title` etc displayed | Existing `worker.*` translations render en/hi/te | Browser checked with external traffic blocked |
| Reminder opening cleanup | Native genuine open removed overlay but left standard card | Genuine unlocked focused open cancels reminder-only overlay and card | Never cancels booking/OTP notices |
| Notification taps | Cold-start event could occur before React listened; click not separately recorded | Account-scoped intent captures click, queues navigation through page readiness and persistent-in-page pending event | Actual cold/warm Android test pending |
| Dismissal evidence | No delete-intent tracking | Explicit non-exported reminder receiver records dismissal separately | Device event can be lost on process death/force-stop |
| Reminder lifecycle timestamps | Fire-and-forget legacy events used receipt time; no device binding | Bounded account queue keeps reminder/event/installation IDs and original observed time; v2 verdict requires matching installation | Backend ingestion/order/device lease and later ACK correlation pending |
| Booking/OTP priority | Existing final native checks | Preserved; reminder also yields its card, and reminder navigation refuses Start/End/auth-OTP routes | No booking action/status/timing/OTP changes |

## Modified files and functions

Worker frontend:
- `src/hooks/useVerifiedAppOpen.ts`: observe/send/recover original-time opening, bounded retries and account abort.
- `src/hooks/useFCMTokenSync.ts`: verified native user association; current token event-driven retrieval; single in-flight refresh/rotation recovery.
- `src/lib/pushToken.ts`: bounded retrieval/registration, shared serialized `syncTokenToBackend`, conditional pending clear, registration readback and no invalid-token resurrection.
- `src/lib/reminderNavigation.ts`: pure authentication-settled/own-account/OTP-safe tap decision.
- `src/lib/connectivityRegistration.ts`: disabled Admin device-v2 contract, finite delays/timeout and installation identifier helper.
- `src/lib/startupSession.ts`: generation-scoped abort signal on account adoption/logout.
- `src/services/pushRepairCoordinator.ts`: account-generation scope and bounded repair/health waits; existing health/scoring semantics unchanged.
- `src/contexts/AuthContext.tsx`: immediate native cleanup and bounded existing logout requests.
- `src/pages/Profile.tsx`: common logout/account-delete cleanup, preserves language/unrelated settings.
- `src/pages/ReconnectReminder.tsx`: correct translation namespace.
- `src/App.tsx`: pending/account-scoped reminder Home navigation and OTP-route protection.
- `src/lib/reconnectReminder.ts`: confirmed known-opening eligibility and separate dismissal lifecycle vocabulary.
- `src/lib/AGENTS.md`, `roadmap.md`: current safety rules and remaining blockers.

Android:
- `AuthBridge.java`: local account/native session clearing, conditional pending token clear, installation/open/sync bridge methods, epoch-aware user association.
- `NativeAccountLifetime.java`: local epoch + shared clear/persist lock (not authentication).
- `BackendSync.kt`: stale refresh persistence guard only; existing heartbeat/booking ACK contracts preserved.
- `MyFirebaseService.java`: same-account/epoch/current-token rotation guard; existing message ordering unchanged.
- `MainActivity.kt`: actual unlocked focus observation and buffered reminder navigation.
- `ReconnectReminderNotifier.kt`: reminder-only cleanup, v2 receipt verdict, click/open/registration evidence and bounded verifier pool.
- `ReconnectReminderLifecycle.kt`: account-scoped capped original-time event queue and finite retry transport.
- `ReconnectReminderDismissReceiver.kt`, `AndroidManifest.xml`: reminder-only non-exported dismissal receiver, no new permission/service.

Tests: modified opening/token/reminder fixtures; new `useFCMTokenSync.test.tsx`, `useNativeVerifiedOpening.test.tsx`, `nativeTokenOwnership.test.ts`, `startupSessionLifetime.test.ts`, `reminderNavigation.test.ts`, `foregroundActivity.test.ts`, `NativeAccountLifetimeTest.java`, `scripts/check-connectivity-rules.sh` and pure JVM checker.

Prepared only: `001_observed_activity.sql`, `ROLLBACK.sql`, `COMPATIBILITY.md`, `ADMIN-IMPLEMENTATION-PROMPT.md`, `DEVICE-CHECKLIST.md`, `MAC-RELEASE.md`. These are not deployed functions. Existing December8 SQL is historical and must not be blindly installed.

## Exact policy and workflow

72 hours confirmed inactivity, repeat <=1/72 hours,10:00–18:00 IST, saved real slots next 7 days, approved/active/unblocked/nonsuspended/nondeleted logged-in worker, both pause controls, no active work/offer/OTP. Unknown opening -> unknown, not inactive. Missing/permanently invalid token -> deduped appropriate Admin follow-up, not repeated delivery attempts.

```text
Visible authenticated foreground observation
    -> original-time event + separate receipt (Admin additive contract)
    -> current Firebase token check -> serialized own registration
    -> Admin known-inactive selection + atomic worker/device reservation
    -> Firebase accepted (NOT delivered)
    -> device_received -> server v2 display verdict -> optional overlay OR notification
    -> button_clicked / notification_dismissed (NOT opened)
    -> actual visible authenticated app_reopened -> usable same-device registration
    -> later real same-device notification ACK -> backend connectivity_verified
```

## Verification results

Final complete regression passed **201 files / 1,883 tests** in 313.94 seconds. The earlier complete run also passed 197 files / 1,872 tests; all final additions are included in the new run. Explicit `oj typecheck -b --noEmit` and production build passed. Android sync and bundle verifier passed; 106 production files match their Android copies byte-for-byte. There are no stale extras beyond Capacitor-generated cordova.js/cordova_plugins.js. Final focused checks passed 60 tests across 10 files. Pure JVM reminder/account-lifetime rules passed 25 checks. Focused first run: 48 tests passed across 6 files (including 7 offline SQL tests). An additional ad-hoc extra-file check initially used the wrong bridge filenames; corrected to the repository verifier exceptions and passed without changing app files. A test fixture initially omitted the live helper's pinned search path; fixture corrected and rerun passed. English/Hindi/Telugu browser title/body/button and Home navigation passed with external traffic blocked and no page errors. No real notifications or hosted ingestion tests were sent.

Automated/native results must be distinguished from physical Android: pure JVM rules do not exercise Firebase, Android permission/notification APIs, WebView readiness, OEM power policy or signing. Native Android SDK compilation and device tests remain pending unless separately evidenced below.

## Battery and performance impact

Removed the token hook's 30-minute polling and standalone version-update request; current token checking rides mount/resume/auth/reconnect/rotation. No new continuous background service, continuous polling, token delete/regeneration, wake lock, full-screen intent or permission prompt. Existing critical heartbeat/booking subscriptions/alarms and health schedules remain unchanged. Two finite JS retry delays; native evidence max 200 events / 7 days / 3 attempts, bounded thread queues and 3-second HTTP limits. No low-end physical-device battery/CPU/RSS/startup benchmark was possible here. Largest JS asset: 740,054 bytes before -> 741,308 bytes after (+1,254 bytes, about 0.17%); total dist 3,637,707 bytes / 106 files. Production build 4.92 s. These are sandbox bundle/build measurements, not physical performance measurements. The existing >500kB chunk warning is unchanged in character; no additional splitting/optimization was introduced.

## Remaining backend dependencies and risks

1. Admin installation/approval of additive activity and lifecycle infrastructure, authenticated sending/reservation, OFF scheduler and real HTTP/function health. Placeholder keepalive endpoint remains unmodified in production.
2. Server-issued device leases coordinated across **all** native/web/Admin/legacy token writers, including conditional old-device logout. The client-only compare-and-swap is not permanent cross-device fencing. v2 flag stays false.
3. Backend device-specific subsequent notification ACK correlation. No existing delivery-health/scoring semantics were changed; aggregate worker timestamps cannot prove restored connectivity.
4. Existing invalid token cannot receive a reminder; Firebase cached invalid token is not silently marked active. Recovery requires a usable current registration on a later authenticated opening and coordinated provider handling.
5. The native reminder verifier intentionally fails closed when identity/display verdict is unavailable; evidence may retry but it does not re-present a suppressed reminder. A later authorized reminder depends on the server cooldown/scheduler. Force-stop, denied notifications/overlay, offline network, absent PlayServices and OEM deep sleep cannot be reliably bypassed. Android restrictions may prevent reminders and acknowledgement. No stronger guarantee is claimed.
6. Event queues and pending observations are finite/best-effort and can be lost on logout/reinstall/process death; unknown evidence remains unknown. Original client observation is not tamper-proof security authorization.
7. New Android opening attestation requires the new native bridge method; an OTA-only web update on an older APK cannot supply that new evidence. A signed native release is required. Real FCM ingestion, authenticated Admin compatibility, installed-old-client/native compilation, Samsung / Redmi / Realme / Oppo / Vivo matrix and low-end benchmarks remain pending. Physical status is **not tested**.
8. Source 10.0.10 (110) remains provisional pending Play maximum; no signing key/store access or signed APK/AAB. Approved performance/OTP/active-booking changes retained; their separate production gates remain unchanged.

Implementation stops after this focused correction and verification. Proceed only to coordinated Admin installation, authorized physical testing and existing-key signing; do not resume optimization or activate/publish without approval.

## Independent review
The first review identified one medium cold-start navigation issue (tap consumed before authentication settled). Corrected by retaining pending intent until sign-in settles, with three explicit navigation regressions. Completion review read previously uncovered native/contracts/tests/SQL/docs and reported clean, zero findings; lint passed on its snapshot. Review could not read automatic build logs; explicit type checks passed separately. Later narrow native genuine-opening/acknowledgement guards were covered by focused fixtures/source verification, not a new whole-review invocation.

## Repository workflow limits
The platform manages branch synchronization/push; prohibited fetch/branch switches/merges were not attempted. No pull request was opened: this environment exposes no GitHub pull-request connection, and branch switches/fetch/merge are platform-managed. The final local commit is the candidate reference; signing/store and coordinated Admin execution remain owner/environment actions.

## Final candidate reference
The final commit for this request is the Git commit named “Correct worker reminder connectivity and prepare coordinated Admin installation”. Its hash is provided with the delivered report. Source version remains10.0.10(110), provisional; signing and physical/native SDK verification pending.
