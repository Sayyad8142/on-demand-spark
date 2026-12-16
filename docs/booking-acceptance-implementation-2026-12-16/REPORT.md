# Worker booking acceptance implementation — consolidated report

**Superseded release-readiness status:** use `docs/final-worker-release-readiness-2026-12-16/REPORT.md` and the final readiness commit, which also includes e592aaf4. New native/network batches are held OFF pending authenticated hosted ingestion; existing ACKs remain active. The earlier package is not the latest consolidated release.

Date: 16 December 2026. Approved audit: 48042073. Pre-request source: 57787935 (working OCR 42f6a949 and bank redesign preserved). Candidate: **10.0.10 / 110**. This is implemented Worker source and Android release preparation, not another proposed audit. Mobile publication, Mandatory Update, shared SQL and Edge deployment were not performed.

## Corrections implemented

| Audit concern | Implemented correction / authority boundary |
|---|---|
| Acceptance intent versus success | Capture Accept observation before asynchronous checks; retain exact installed server RPC/preflight/deadline/claim paths. Only existing successful server response changes acceptance. No client-created accepted event or altered booking rules. |
| Manual rejection | Existing confirmed-success rejection contract retained; taps remain intent. Diagnostic classifier refuses to label a rejected row manual without confirmed-response provenance. No questionnaire or dispatch call added. |
| Expiry/no response | Supplementary classifier separates generation-matched sufficient-exposure no-response, unverified expiry, technical failure, withdrawal and assigned elsewhere. No missing ACK means failed delivery; server event/denominator correction remains Admin-owned. |
| FCM receipt versus tap/display | Actual FCM callback keeps original receipt observation; notification-tap routing explicitly cannot produce a new FCM receipt. Realtime/poll remain non-FCM sources. Popup evidence remains only from actual render/visible native paths. |
| Original observation time/state | Web and native queues persist initial timestamp and app state; delayed retries do not recreate them. Unknown legacy observation time is not fabricated. Server receive time remains authoritative. API-24-safe UTC formatter avoids adding java.time dependencies to new paths. |
| Dispatch generations / duplicates | Numeric offer-v2 generation is preserved from payload/token/exact request separately from favorite-v1 UUID. ACK identity includes request, generation and original deadline. Different rounds remain distinct; exact duplicate first observations win. Old unbound observations cannot adopt a later alias token. |
| Negative ACK success | Skipped, negative, unlogged, stale or unapplied 2xx responses are not delivery confirmations. Generation-aware 400 cannot silently downgrade to unattributed legacy events. Identity refusals remain final; signed-token fallback remains delivery-only. |
| Native diagnostic synchronization | Bounded 50-event sanitized queue; maximum 12 original native observations accompany existing authenticated ACK/heartbeat metadata. Offer batches match exact request/generation. Stages include received, tray post attempt, popup requested/visible/blocked, interaction, server response category and ACK/network failure. No new service, polling or separate upload delay. |
| Watchdog attribution / retries | Watchdog unique identity includes request, numeric generation and original token-expiry key. Exact-key cancellation survives expired-token session fallback by carrying original deadline independently from HTTP credentials. One timeout body is queued once; WorkManager never recreates its timestamp on each retry. Queue duplicate insertion preserves first body and attempt budget. |
| Network diagnostics | Existing missed-report endpoint gets bounded account-scoped retries (20 entries, five attempts, 24 hours); original time/generation/deadline preserved. Poll recovery and watchdog timeout are explicitly unverified, not accusations of delivery failure. Native auth queue and logout share account epoch isolation. |
| Activity | Token registration/version synchronization and profile reads no longer write client-clock app-open/activity times. Actual foreground-open evidence is separate from interval/boot/FCM contact. Existing verified-open RPC remains unchanged. |
| Permissions | Web heartbeat sends supported top-level granted/denied aliases only when known; unknown never becomes denied. Native metadata includes global permission and channel configuration where supported; neither channel sound configuration nor a tray post proves audible playback/human attention. |
| FCM refresh | Existing session-owned registration/refresh and repair paths retained; no delivery/availability claims added. Native platform is reported correctly; unknown installed version does not overwrite known version. |
| Last-known availability | Existing server-profile cache state and cache observation time piggyback on heartbeat, explicitly labelled last-known. No additional reads, schedule edits, availability OFF or eligibility changes. |
| Version/build | Existing installed-version helper and native package metadata retained; delayed native ACK includes original app version/build, not merely the version installed at upload time. Both release version files advanced together. |
| Withdrawn/assigned elsewhere/completion | Existing authenticated own-request realtime and server-confirmed cancellation/reassignment/work-release paths retained. Push remains an unverified cleanup hint. Completion/Start/End OTP remain authoritative and unchanged, not extra acceptance opportunities. |

## Files/functions

- `bookingAck.ts`: body builder, account epoch, initial-token resolution freeze, generation-aware dedupe, first-observation queue, terminal-result parsing.
- `offerObservation.ts`: numeric generation parsing/registry and conservative display-only classification. It does not create an Admin percentage engine or decide eligibility.
- `fcm.ts`, `fcmOffer.ts`, `bookingAlertCoordinator.ts`, realtime/poll hooks, `nativeOverlayPayload.ts`: actual receipt/tap provenance and numeric telemetry generation through all existing presentation paths.
- `diagnosticReports.ts`, `missedBookingDiagnostics.ts`, `diagnosticsSync.ts`: finite own-account queues and opportunistic transport; general network observations use existing heartbeat metadata because a dedicated receiver is absent.
- `workerHeartbeat.ts`, heartbeat/profile/FCM hooks, `pushToken.ts`, `App.tsx`: installed build, true activity provenance, top-level permission aliases and last-known availability.
- Native `ObservationRules`, `AckQueue`, `AckRetryWorker`, `AckWatchdogWorker`, `BackendSync`, `NotificationDiagnostics`, `PendingAuthCalls`, FCM/overlay bridges: original provenance, bounded batches, exact watchdog identity and account isolation.
- New focused tests, updated version fixtures and native rule script/Java queue cases. No OCR, bank form, payment or payout implementation was edited.

## Backend compatibility and production checks

See `ADMIN-COMPATIBILITY.md` for the single integration handoff. Admin snapshot 00bfffe0 is read-only, not proven identical to hosted code. The snapshot ACK accepts optional client time and numeric generation; its **11 offline authorization/generation tests passed**. Live catalog confirms numeric generation/client-time columns and generation-aware ACK RPC. Live probes with nonexistent IDs: anonymous ACK 401; invalid-session ACK 403 worker_unresolved; heartbeat and diagnostic endpoint 401. These show refusal paths, not legitimate authenticated end-to-end success.

The user-managed Supabase connection cannot mint sandbox sessions. No real worker identity was borrowed or test account/booking created. Production worker success, Admin ingestion and physical OS behavior remain unverified.

`report-worker-diagnostics` is absent (404), so its direct sender remains OFF. Native/network batches travel as additive existing metadata; their ingestion into the separate Admin module is **not confirmed**. Queues are not removed based merely on an HTTP heartbeat success. Admin must normalize original event IDs/times/generations with own-worker/own-offer checks and plausible-clock handling.

Shared audit defects are deliberately not overwritten from this repository: exact lifecycle trigger mappings, receipt inference in legacy health timestamps, direct statistic-timestamp mutation guard, and foreground-only hosted activity attribution. The secure own-offer missed-diagnostic protection from the earlier security work is preserved. Backend corrections and legacy-client rollout belong to the separately implemented Admin package; no competing migrations, obsolete ACK copy or heartbeat replacement were deployed.

## Verification

**Final complete sequential regression: 176 files / 1,722 tests passed, exit 0, 275.58 seconds (16:05:36 UTC start). No test failures or environment timeouts.**

Completed checks:
- Focused Worker provenance/queue/heartbeat, legacy/server action and release tests pass. Final suite result above is authoritative; earlier intermediate full run passed 175 files / 1,716 tests but preceded final additions.
- Native pure rules: **15 observation/activity checks passed**, including API-24-safe UTC, generation/expiry identity, expired-token watchdog cancellation identity, finite queue age/attempts and foreground-only opening. Existing native session/heartbeat/background-auth rule script passed.
- Actual `AckQueue`, `PendingAuthCalls`, `NotificationDiagnostics` and `BackendSync` compile together against disposable Android fixtures. An initial minimal API-16 fixture lacked modern PackageInfo and a dependent stub; correcting only the disposable fixtures resolved it. This is not full Android compilation or OS testing.
- Java/Robolectric tests added for preserved time/generation, separate generations at equal deadlines, first-body native auth queue, logout clearing and negative ACK replies. **Not executed here**: full Android SDK/Gradle dependencies are unavailable.
- Production Vite build passed (**5.04 seconds**), with existing large-chunk advisory; no unrelated architecture/dependency change made. Capacitor Android sync passed. Android permission/bundle verifier passed with web assets matching current `dist`. Candidate consistency check passed against previous **source** code 109, not verified Play maximum.
- Running browser: startup/signup and 360px layout passed with all app-service requests mocked and no transactions. Original bank scan functionality is protected by unchanged source and full regressions; no new bank-image upload/service was introduced.
- Independent review found two delayed-native issues (lost original watchdog key after token expiry and recreated watchdog observation/body). Both corrected and covered by pure/queue fixtures; no unresolved review finding intentionally ignored.
- Latest platform build entry reports build OK. No failed application regression is claimed to be a timeout; exact final results appear above.

## Release / intervention requirements

Android web assets and source package are ready for **Mac compilation and signing**, not certified as a signed store artifact. Java exists for isolated checks, but Android SDK, upload keystore and physical phone are unavailable. No APK/AAB was fabricated; exact commands and signer/hash verification are in `RELEASE.md`.

Confirm the highest uploaded Play versionCode across every track/draft before signing; 110 is the next source candidate only. Use the existing planner if Play requires a higher code. Do not activate Mandatory Update or publish without owner approval.

No iOS target exists here. A configured iOS Worker project, Apple team/provisioning, APNs/Firebase setup, Xcode/Mac and physical iPhone are needed. This project does not add an iOS target or claim an IPA; instructions describe preparation after an existing target is supplied.

One consolidated physical-device gate: API 24/25 and current low-end Android, foreground/background/closed/locked/Doze, silent/denied channels, optional overlay off, token rotation, offline/reconnect, expired sessions/account switching, duplicates/multiple generations, real server-confirmed Accept/Reject/start/completion on authorized staging offers, bank camera/keyboard smoke, and Admin event ingestion. No production bookings, payments, refunds or payouts.

## Preservation / rollback / repository

Dispatch, response deadlines, prices, earnings, wallet, payouts, OTP, cancellation, eligibility, attendance, availability policy, retired step tracking and bank OCR remain unchanged. No database, Edge deployment, mobile publication, paid service or real financial operation occurred.

Targeted rollback uses pre-request commit 57787935 for only this request's edited source paths, then fresh build/sync with an appropriately higher store code. No database/full restore or old bundled assets. Preserve working OCR/bank redesign and all unrelated security fixes.

All changes are focused on this request, including regenerated Android web assets. Pre-request working tree was clean on main at 57787935; unrelated work was preserved. The platform manages repository transport, so no fetch, branch switch, merge or direct push was attempted. Commit identity is supplied in the closing message; no mobile publication or PR merge occurred.
