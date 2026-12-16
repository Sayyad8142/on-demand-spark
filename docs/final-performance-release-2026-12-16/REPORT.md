# Didi Now Partner — final performance verification and release readiness

Historical verification snapshot for `484577d8`. Current candidate behavior, tests and asset hashes are documented in `docs/reliability-hardening-2026-12-16/REPORT.md`; use that report for the hardened release. The results below describe the earlier accepted candidate, not a new verification of current assets.

Date: 16 December 2026. **Release recommendation: NOT READY for Play release.** The accepted Phase 1 and Phase 2 source is preserved. Missing release evidence is listed explicitly; automated tests and source inspection are not proof of physical notification delivery.

## Release identity and scope
- Accepted Phase 1: `61e525b9`; accepted Phase 2: `a227f221`; approved pre-performance functionality from `67b49e98` remains in ancestry.
- Candidate source version: **10.0.10 (110), provisional**. Highest Play upload has not been verified. The workspace connections contain no Google Play access; an old confirmed maximum is not adequate current evidence.
- Final verification commit: see the accompanying commit in the closing message. It adds evidence/checklists and an authentication-refusal regression, not runtime changes.
- Signed APK/AAB: **not produced or verified**. No upload key or Android SDK/physical device is available here. Pure JVM rule compilation is not a full Gradle build.
- No production migration, data write, Edge deployment, Play publication or Mandatory Update activation occurred in this verification.
- Diagnostic uploads remain **OFF** in both web and Android. This does not disable existing operational notifications/ACKs or heartbeat/token repair.

## Fresh checks
| Check | Result |
|---|---|
| Full regression suite, including latest community warm-up and added auth-refusal test | **182 files / 1,765 tests passed**, 187.13 s |
| Platform type checks after latest edits | **build OK**; no reported type errors |
| Production Vite build | **Passed**, 4.58 s; large-chunk warning remains (not an error) |
| Capacitor Android synchronization | **Passed** |
| Permission/approval/OTP markers and full dist comparison | **Passed** |
| Native observation/activity rules | **24 checks passed** |
| Native session/heartbeat/background-auth rules | **28 checks passed** |
| Native bank-scan layout rules | **10 checks passed** |
| Browser signed-out Auth startup/reopen | **Passed**, no page errors or YouTube requests; not authenticated Home timing |
| Live signed-out/invalid-token active-reader requests | **401 refused**, passed |
| Unknown highest-Play-code release guard | **Refused as intended**; current Play maximum remains pending |
| Full Android Gradle/Robolectric, signed APK/AAB, device checks | **Not run / pending**, not passed |

No unexpected failed automated checks remain. The release guard is intentionally blocked without store evidence. A read-only independent review found no confirmed new business-rule change; its reliability caveats are included below.

## Production `get_my_active_booking` verification
Fresh read-only inspection of the deployed function and policies:
- No parameters; identity comes from `auth.uid()`, not supplied worker/booking IDs. Signed-out identity is rejected.
- `SECURITY INVOKER`, `STABLE`, pinned search path `public, pg_temp`. Existing workers/bookings RLS is enabled.
- Explicit EXECUTE ACL: owner, authenticated, service_role; no PUBLIC or anon grant. HTTP signed-out and invalid-token calls each returned **401** in this turn.
- The workers own-read policy requires `user_id = auth.uid()::text` and `deleted_at IS NULL`; separate Admin privileges remain unchanged. Booking selection additionally filters `worker_id` to the resolved own worker.
- Explicit booking columns exclude `completion_otp`; the deployed definition contains no `b.completion_otp` selection. The parser strips extra fields and checks returned booking worker/status.
- Function fingerprint (MD5 of deployed definition): `5572a311264d801fdb9bc8f6fe559c6c`. Normal dependent-object count: **0**.
- At verification: **0 active booking rows**, **0 workers with multiple active records**. No production fixtures or worker sessions were fabricated.

| Requirement | Evidence/status |
|---|---|
| Worker gets only own active booking | Deployed identity/filter/RLS inspected; isolated offline two-worker tests cover it. **Actual authenticated worker call pending.** |
| No completion OTP exposed | Explicit deployed projection + parser/offline tests. No real-worker response available to inspect. |
| Deleted/no-worker accounts | Own-worker RLS excludes deleted rows; offline deleted/no-profile tests. **Actual deleted-account login pending.** Admin-specific permissions are not removed by this reader. |
| Invalid/unauthorized callers | Fresh live 401 checks passed; direct-fallback refusal regression added. |
| Existing installed clients | Additive function changed no existing reader/table/policy. New app's old-server fallback tested. **Old installed APK test pending.** |
| Multiple/unexpected active records | Same statuses, `created_at DESC LIMIT 1` as the previous reader; offline newest-active test. Equal timestamps have no tie-breaker, an inherited limitation. No production multi-active rows available. |
| Failed lookup fallback | Missing/malformed/server-coded replies use previous authenticated direct reads. Network failures remain errors with retry, not “No bookings.” |
| Fallback ownership | Same Supabase session and explicit worker/status filter, with RLS; no service-role use or auth bypass. Added test ensures refusal remains an error and no booking is returned. |
| Rollback | Existing DROP-only script remains applicable; zero dependencies detected. Offline rollback/reapply test checks removal and preservation of rows. **Not executed on production.** |

A current authorized app session could not be obtained: this user-managed backend does not allow Lovable to mint its tokens. Live own-worker, active-booking and expired/renewed-worker-session evidence must be captured by the owner with an isolated test login. No impersonation or production data changes were performed.

## Review of both accepted phases together
Read-only review compared `01e65dac..a227f221`, including changed callers. It found **no confirmed new business-rule change** in booking/dispatch/OTP/payment/payout authority. This verification changes no application runtime source.
- Availability display/status and saved-hours reads are shared; ON tap still performs its own approval, saved-hours, connectivity and notification-readiness checks and calls the existing authenticated update service.
- OTP changes in the accepted phases replace identity lookups only. Verification, reminder precedence and native reconciliation rules are retained.
- Priority/ratings safety polling changes to five minutes affect display freshness, not score calculation or dispatch scoring. Realtime, event and resume refresh paths remain.
- Home and the shell share **one active-job channel**, not “one total subscription.” Incoming booking requests, Start OTP reminders and other necessary subscriptions still exist.
- FCM receiver, notification/alarm/Accept/Reject coordinator, backup offer poller, token sync/repair and heartbeat transport are unchanged by both performance phases. The initial heartbeat starts after profile resolution rather than twice with different identifiers; its existing open/resume/30-minute triggers remain.
- Training iframe is absent until Play. A deferred poster image can still be fetched; do not equate “no video download” with “no thumbnail request.”
- Hindi/Telugu chunks are packaged locally; English remains the fallback. APK offline language switching is **pending device verification**, not inferred passed from local imports.

## Booking/notification reliability matrix
The complete automated suite includes existing offer, timer, OTP, availability, update, token and cache regressions. Native observation/session rules were compiled/exercised. These checks do **not** deliver an actual FCM offer.

| Scenario | Current evidence | Physical/live delivery status |
|---|---|---|
| Completely closed/process-dead app | Native receiver independent of web startup, source reviewed | Pending |
| Foreground | Existing coordinator/duplicate/expiry tests; source retained | Pending |
| Background/locked | Native tray/optional overlay paths reviewed | Pending |
| Returning from background | Accepted browser simulation; cleanup/refresh paths reviewed | Pending |
| Slow internet | Prior accepted mocked 800/2000 ms browser runs; request timeout tests | Pending |
| Disconnected then restored | Prior mocked error/retry checks + online recovery paths | Pending |
| Expired login | Mocked fallback/renewal/refusal and native session rules | Pending real worker |
| Availability ON | Tap authority unchanged; automated availability coverage | Pending |
| Availability OFF | Existing offer/availability rules unchanged | Pending |
| Incoming offer during Home loading | Incoming paths independent of Home display; source reviewed | Pending |

No claim is made that there are zero missed offers/duplicate alarms/delayed notifications on phones. Network-disconnected offers may expire before reconnection; stale recovery must not resurrect them. Android Settings Force stop is not normal process death and must be recorded separately.

## Remaining known risks
1. On an uncached start, the first heartbeat waits for worker-profile settlement. A hanging profile can delay it. Independent FCM/native mechanisms remain, but real-phone connectivity/token-repair evidence is required.
2. Without a resolved worker ID, identity refresh recovery explicitly listens to `online`, not visibility alone. After a timeout with nominal connectivity, Retry/remount may still be needed.
3. Shared identity initialization can wait for an existing profile read without an internal deadline. Native Start OTP reconciliation remains independent, but JS reminder subscription timing needs the startup-offer/device matrix.
4. Logout clears maps/account cache, but already-running reads can settle afterward and repopulate an **account-keyed** entry. No demonstrated cross-account disclosure; two-account switching with a delayed read is a required device check.
5. Inherited multiple-active selection chooses newest creation time, without an equal-time tie-breaker. A newer scheduled assigned booking outside its display window can hide an older active booking. Do not silently change this booking-selection rule at release time.
6. Five-minute score/rating safety refresh can leave display values stale longer if realtime is lost; scoring authority is unchanged.
7. Uncached offline web language/page chunks differ from packaged Android assets; web fallback/retry is not a device pass.
8. Actual mobile data, native memory, low-end cold startup and end-to-end FCM latency have not been metered here.

These are disclosed limitations, not instructions to continue architectural optimization. Preserve the accepted implementation and resolve release evidence first.

## Performance comparison — historical accepted lab results, not new phone measurements
Harness: mocked Supabase responses, fixed request latency, 4× CPU slowdown, mobile viewport. Not representative hardware timing.

| Metric | Before performance work / Phase 1 | Accepted Phase 2 |
|---|---|---|
| Home/navigation visible | Phase 1 lab 0.41–0.66 s | No new hardware measurement |
| First open/uncached identity, normal 150 ms replies | Phase 1 0.99–1.03 s | 0.70–0.75 s |
| First open, 800 ms replies | Phase 1 2.22 s | 1.34–1.38 s |
| First open, 2000 ms replies | Phase 1 4.77 s | 2.80 s |
| Warm/reopen, normal replies | Original 0.67 s; Phase 1 0.48 s | 0.42 s |
| Active booking first open, 800 ms replies | Phase 1 about 2.2 s | About 1.34 s |
| Resume requests | Phase 1 12/7 | 9/7; browser page reload count 0 |
| Startup requests | Original 27–28; Phase 1 first/reopen 24/23 | First/reopen 17/15; 9 essential first-wave reads |
| Main application JS | Original 1,092,542 bytes; Phase 1 720,084 | 724,137 bytes in accepted build |
| Language JSON code | 422,970 bytes for three locales | English 200,902; hi 104,437 / te 118,722 on demand |
| Web package | Original 8.6 MB | Phase 1 about 3.8 MB; fresh build manifest/checksum attached in repository |
| Browser JS memory after Home | Phase 1 7.3–9.9 MB | 6.6–10.4 MB, no meaningful improvement |
| Database | Identity then booking round trips | One RPC; prior live inner query about 0.06 ms, existing index |
| Mobile data | Not metered | Fewer requests/code loads; no measured byte-saving claim |
| True first login/low-end cold launch/phone resume | Not measured | Pending |
| Notification/booking reliability on phones | Not measured | Pending |

No further startup-request reduction was attempted. Fresh production artifacts may have different hashes/minor build sizes; use ASSET-CHECKSUMS.json and the build output rather than old filenames.

## Fresh production package measurements
- 107 production files are byte-identical to their Android copies; SHA-256 for each is recorded in ASSET-CHECKSUMS.json.
- Total web content: 3,484,538 bytes (not APK/AAB size).
- Fresh main App chunk: 701,675 bytes. It differs from historical lab output; no runtime source was changed during this verification.
- Hindi/Telugu chunks are present in the package and independently hashed.
- No native launcher/icon source was changed; regenerating unrelated native assets was unnecessary. A subsequent version/source change requires repeating build/sync/checks.

## Release recommendation and handoff
**NOT READY** until the owner confirms the current Play maximum, completes full native Gradle tests/build and existing-key signature checks, and passes the physical checklist with isolated worker/offer evidence. No APK/AAB has been signed here.

Documents:
- `DEVICE-CHECKLIST.md`: simple phone matrix; every physical box starts pending.
- `MAC-RELEASE.md`: guarded source/version check, full build/sign/install commands, rollback and short Play notes.
- `ASSET-CHECKSUMS.json`: fresh byte-level production/Android comparison (generated after final sync).
- Server rollback remains `docs/startup-performance-phase2-2026-12-16/001_rollback.sql`; app rollback uses an approved higher-code release from retained earlier source, not a Play downgrade.

No GitHub PR was opened: this environment permits agent commits but leaves branch switching/fetch/push/merge to the platform, and no GitHub PR tool is available. No merge or publishing approval is implied.
