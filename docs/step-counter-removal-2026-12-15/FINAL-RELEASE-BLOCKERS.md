# Step-counter retirement — final release blocker preparation

**Superseded by `FINAL-PRODUCTION-APPROVAL-PACKAGE.md`: the owner has now approved the combined score policy and 45-minute/6-hour diagnostic thresholds, and the OTP discrepancy root cause is confirmed as the Admin override.**

Date: 15 December 2026. Continuation of eae68867, preserving Worker removal, cb0ed929 payout navigation and prior security/cancellation fixes.

## Decision and boundaries

**NO-GO for production release.** Safe preparation is complete; production retirement, heartbeat-policy approval, deployed Edge parity, an observed OTP exception and signed/device certification remain blockers. PASS below means the specific check passed, not that production was changed.

Only package/test/documentation changes were made this turn. No Worker tracking removal was repeated. No production migrations, score/availability changes, endpoint deployment, payment requests, provider changes, publication or Play upload occurred. All production queries were SELECT-only; none invoked mutating functions. External Admin edits were applied solely to disposable copies, not its actual project.

## Blocker matrix

| Blocker | Status | Actual evidence / remaining action |
|---|---|---|
| Latest Admin patch preparation | PASS | Latest accessible snapshot remains 7fd5e01f. Final patch dry-run succeeds on all four booking surfaces, five module removals and new lifecycle tests. |
| Admin frontend regressions/build/types | PASS | Disposable patched copy: 92 Vitest files / 807 tests, 26 Bun tests, full Vite build and supported `oj typecheck -b --noEmit` pass. Large-bundle warning is not a failed build. |
| Complete Admin Edge regression suite | FAIL | 128 pass, 1 fail, 5 ignored. `cashfree-beneficiary_test.ts:34` expects GET/POST/GET; actual mocked sequence contains an extra GET. Failure independently reproduced on untouched baseline; source/test are unchanged by this patch. Payment fixes are outside approval. |
| Admin merge and authenticated screens | PENDING | This chat cannot modify/merge the other project. Apply reviewed patch there; validate real Admin booking screens without inferring failure from telemetry absence. |
| 000 read-only preview | PASS | Executed SELECT-only projection and anonymized aggregates; updated figures below. No score corrections applied. |
| 001 baseline/legacy shield preparation | PASS | Live fingerprints match guarded baselines. Offline tests retain history/genuine incidents and block movement-trigger penalties from legacy inserts/updates. |
| Production movement retirement | FAIL | Live movement trigger remains enabled and emitting penalties: 321 identifiable historical events, versus 320 in previous report. 001 is not installed. |
| 002 correction preparation | PASS | Added post-retirement definition guard; offline replay and wrong-order refusal tests. No live correction execution. |
| 003 connectivity proposal logic | PASS | Offline tests preserve availability and priority while exercising age/token/permission/ACK branches. Live function fingerprint matches proposal. |
| 003 sufficient for release-wide fairness | FAIL | Only changes compute_worker_reachability; does not alter 3/10-minute priority bonuses, other health consumers or guarantee Android delivery. Thresholds are a proposal, not measured reliability. |
| Optional heartbeat fairness remedy | PENDING | Separate 004 candidate removes only heartbeat-age bonus equally, leaving all other score terms. Tested offline; explicit Admin/owner score-policy approval and private recalculation required. Not activated. |
| Manual availability/dispatch evidence | PASS | Live auto_offline_stale_heartbeat_workers is a no-op; connection freshness limit=0, strict reachability=off. Neither prepared 003 nor retained Worker heartbeat toggles manual availability. This verifies inspected rules, not delivery. |
| Deployed Start OTP database enforcement | PASS | Config ON; session-derived worker, booking lock, assignment/state/code checks; enabled INSERT/assignment guards. All 34 recent bookings are flagged, covering four service/type combinations. |
| Universal observed Start→End evidence | FAIL | One recent scheduled Maid completion is `completion_source=otp`, `completed_by=worker`, but lacks started_at and verified Start record. No Admin Start release rows. Cause not proven; must investigate private booking timeline/actual endpoint version. |
| Closing OTP database transaction | PASS | Live verifier locks booking and attempt row, checks current worker/Start/code/limits, completes under that lock. Only service_role/postgres EXECUTE. No movement dependency. |
| Deployed closing Edge/heartbeat parity | PENDING | Admin source differs materially from old Worker edge copies. Filtered logs returned no confirming closing entries. Tools here did not provide deployed Edge source/hash. Database definitions do not prove which Edge version callers use. |
| Older-client and reassignment production behavior | PENDING | Live Start assignment guard reissues for current worker; legacy/unflagged/Admin exceptions preserved. Offline regressions pass, but no real old-app/reassignment/OTP transaction executed. |
| Repository-wide lint | FAIL | Final rerun remains 240 errors / 32 warnings; no new preparation-scope errors. Relevant active files include booking alerts, Worker heartbeat and OTP reminders; details below. No unrelated refactor. |
| Worker regressions/build/asset synchronization | PASS | 157 files / 1,557 tests passed; production build passed, then Capacitor sync and Android permission/asset guard passed. Final targeted verification after optional package additions recorded below. |
| Android native compilation/merged manifest/signing | PENDING | No JDK/SDK/upload key/device here. Source permission/asset guard is not Gradle compilation or final merged manifest. |
| Locked/killed/offline/reboot delivery | PENDING | Retained best-effort WorkManager/event paths exist; real-device matrix required. Force-stop must be distinguished from normal swipe-away. |

## Heartbeat audit and fairness

### Retained Worker mechanisms

- `HeartbeatWorker.kt`: unique KEEP periodic work, 15-minute minimum, CONNECTED constraint, retry after failed authenticated beat, opportunistic ACK flush. This is best-effort scheduling, not an exact maximum interval under Doze/OEM policies.
- `BackendSync.kt`: fresh own-login JWT, same-account refresh, one auth refresh retry; legacy public-key identity fallback OFF. Missing/failed login cannot invent connectivity.
- `MainActivity.kt`, `BootReceiver.kt`, `FcmBootSyncWorker.kt`, `MyFirebaseService.java`: launch/resume, boot, push receipt and token-refresh check-ins. No new foreground service or polling introduced.
- `useWorkerHeartbeat.ts` / `workerHeartbeat.ts`: mount/login/resume plus 30-minute interval while JS executes. It is not a killed-app scheduler.

### Production consumers verified this turn

- `compute_worker_reachability(uuid)` still deducts age points at 2/5 minutes. Prepared 003 instead uses 45 minutes/6 hours, retaining token, no-ACK and permission deductions. At 46 minutes with valid token/permission and no misses it remains healthy at 75; beyond six hours it is risky at 50. This tolerates ordinary 15/30-minute check-ins but does not prove an indefinitely sleeping phone can receive offers.
- `auto_offline_stale_heartbeat_workers()` returns 0 and does not update availability. `dispatch.heartbeat_auto_offline_enabled=off`; the health-watchdog cron is inactive. Busy healing is based on authoritative bookings, not movement.
- Live `worker_connection_fresh` and `get_dispatch_eligible_workers` use `dispatch.connection_freshness_hours=0`, so heartbeat age currently does not exclude an otherwise eligible worker. Eligibility still requires active, manually available, not busy/blocked, token, community/service and a selected slot.
- Admin `dispatch-pending-bookings/index.ts` base pool similarly uses these work/token criteria; its optional reachability branch does not hard-block heartbeat age. Live strict filter is OFF. Inspected ranking has uniform ranking ON in live settings; that path sorts by offer age rather than heartbeat-dependent scores. This reduces current ordering exposure in that path, but does not erase stored-score unfairness or establish every deployed caller uses it.
- `recompute_worker_notification_health` independently uses last app open (24h), missed ACKs, token, recent push/ACK evidence. Admin `workerReadyStatus.ts` uses configurable connection freshness for status and a separate 30-minute display warning. These consumers are not changed by 003.
- Live priority function still grants +8 if heartbeat age <3 minutes, +3 if <10 minutes, otherwise +0. A best-effort 15-minute native/30-minute JS cadence cannot consistently earn those bonuses. At the aggregate snapshot, active workers were 2 in +8 band, 3 in +3 band and 42 in +0 band; this does not prove individual device delays caused any specific score.

### Prepared remedy, not a silent scoring change

`004_heartbeat_priority_fairness_OPTIONAL.sql` removes the heartbeat-age bonus for every worker rather than pretending that a six-hour-old heartbeat proves reachability. It checks the exact post-001 function fingerprint and exact block before replacing it. ACK bonuses, acceptance, completion/rating/online-hour weights, genuine incidents, missed ACK and late-Start deductions remain unchanged. No score or availability update is executed by preparing this file.

An isolated test reproduces an 8-point difference for identical workers with fresh versus delayed heartbeat, then confirms equal score across 0/5/30-minute/8-hour ages under the candidate, with a genuine Admin incident retained. This is an explicit proposed policy decision: it removes bonuses from fresh-phone workers too. Approval/recalculation are required. Do not silently disable the whole reachability boost setting: it also controls unrelated ACK/acceptance/push terms.

## Database preparation and refreshed impact

Live baseline fingerprints on this turn:

- priority: `4597a6b4ddce3e0ab8ac3baa745153d3`
- movement trigger function: `b7db28f21d2d682535b60b04a3a5c87a`
- reachability: `ebe60f2793da36d3f87ee7f50b3d60e9`

These match 001/003 guards. SQL 002 now requires either the exact post-001 score definition (`b6cda0f8b725ae55b0fc65b8175613a9`) or separately approved post-004 definition (`f3fcdfaf14d2b4a2e215764d1838ed8f`); an unknown or pre-retirement function fails closed.

Historical classifier remains exactly `source='auto' AND note LIKE 'auto-detected: %' AND reach_outcome='not_reached'`. Live function search finds movement references only in the automatic movement trigger and live-step touch function. The movement trigger inserts reach events, not authoritative customer/Admin arrival fields. No movement tables/columns/history are dropped and no genuine incidents are excluded.

Updated aggregate: **321 events across 25 historical workers; 5 recent events across 3 workers**. Read-only 000 projection, at one statement timestamp:

| Workers | Recent events | Stored before | Recomputed before | Projected after step exclusion | Isolated correction |
|---:|---:|---:|---:|---:|---:|
| 1 | 3 | 38.45 | 38.45 | 53.45 | +15.00 |
| 1 | 1 | 29.65 | 21.65 | 26.65 | +5.00 |
| 1 | 1 | 52.15 | 52.15 | 57.15 | +5.00 |

Do not add corrections to stored scores: time-based bonuses/caps and scheduled refresh can differ. These projections exclude steps only, not optional fairness 004. Actual before/after output and any fairness-wide impact require approved private recalculation. No live worker score changed.

After 001, old clients may still submit movement rows but the trigger is a no-op and the score function ignores the exact step-origin signature, including a late historical event of that signature. Prepared authenticated no-write legacy endpoints retain compatible receipts. Old clients cannot recreate step penalties through the inspected movement paths after installation; other uninspected external automations cannot be certified by this package.

## OTP production verification and discrepancies

Last-seven-day read-only sample:

| Type / service | Bookings | Start required | Completed missing Start |
|---|---:|---:|---:|
| Instant Maid | 21 | 21 | 0 |
| Scheduled Maid | 8 | 8 | 1 |
| Instant Bathroom | 3 | 3 | 0 |
| Scheduled Bathroom | 2 | 2 | 0 |

`verify_start_otp` derives worker from auth.uid, locks the booking, refuses wrong assignment/invalid state, locks the issued code and verifies before status/started_at update. Assignment/reassignment trigger issues a code for the current worker. Old/unflagged rows and explicit Admin overrides remain separate exceptions; Start release table currently has zero rows. No codes were read, issued, reset or submitted.

Live `_closing_otp_verify_and_complete` now implements the locked transaction found in the staged closing package. It checks worker, state, required Start evidence, four-digit code, 3-second spacing, 5-wrong/15-minute lock and 10-lifetime lock. The previous separate-read/separate-update concurrency concern is **resolved in the inspected DB verifier and latest Admin source**, but not certified for deployed Edge/old-client routing.

Admin `complete-booking-with-otp/index.ts` calls that verifier and only reads existing payouts. The old Worker `supabase/functions/complete-booking-with-otp/index.ts` still contains separate code read/completion update and payout creation; it must not be deployed. No auto-deploy file was edited. Admin `worker-heartbeat` includes `_shared/worker-owner-auth.ts` ownership verification; Worker copy remains recovered/watch-only older source. Ownership helper accepts verified same-worker login or internal service caller; deployed code/token-repair parity remains unverified. Recent filtered logs supplied no confirming proof. Do not infer success from absent errors.

**Observed discrepancy:** one flagged completed scheduled Maid booking has OTP completion evidence, but neither started_at nor verified Start OTP row. Its current issued worker matches assignment. This is not explained by an observed Admin Start release. A private Admin event/deployment timeline is required; the aggregate cannot identify the caller, prove a bypass mechanism or distinguish later data changes. Do not weaken/change OTP policies to mask it. V2 completion dependency `verify_booking_completion_otp_hash` is absent and Worker V2 flag remains OFF.

## Lint relevance, without unrelated refactoring

Existing repository lint: 240 errors / 32 warnings; 211 explicit-any, 16 banned TS comments, 2 empty blocks, 2 empty-object types, 2 prefer-const, 5 regex escapes, 1 control regex, 1 require import. Location totals: src 116/29, supabase 37/0, docs 86/3; one remaining error outside those groups.

Relevant active files include `workerHeartbeat.ts` (native bridge suppression / any), `missedBookingDiagnostics.ts` (TS suppression), `useOtpReminderEscalation.ts`, `native/bookingAlert.ts`, `bookingAlertCoordinator.ts`, `Bookings.tsx`, `BookingDiagnostics.tsx`, and related security tests. Old Edge copies also contain lint findings. The live manual availability/payment frontend files are not shown as failing by filename in this run; this is not a payment audit.

`useUpdateDecision.ts:82` has an empty storage-write catch, intentionally continuing with in-memory snooze after storage failure; this lint finding is not evidence of a booking/OTP authorization bypass. No react-hooks errors were reported in this lint inventory. Type/any/suppression failures reduce assurance but do not, by themselves, establish a runtime defect. Dated backup/doc failures are not current app execution. No suppression, broad exclusion or unrelated refactor was added.

## Execution order — separate approval required

1. Confirm current Admin baseline, reviewed backups, deployed endpoint identity/source, private OTP exception timeline and approved heartbeat-fairness policy. Stop on drift or unresolved OTP discrepancy.
2. Run 000 and current fingerprints again immediately before approved production work; store private evidence.
3. Apply approved 001 first (penalty shield + exact history filter), preserving all history. Never roll out Worker-only retirement while old apps can still penalize workers.
4. Apply separately approved 003; if Admin approves the neutral heartbeat-bonus policy, apply optional 004 after 001 and before correction. Do not execute 004 implicitly.
5. Execute separately approved 002 for historically step-affected workers. If 004 is adopted, optional 005 prepares a separately approved all-worker recalculation through the existing score function, not just the 25 step-history workers; it requires the exact post-004 fingerprint and retains private before/after evidence. It includes the step-history cohort, so a separate second correction is unnecessary. Retain private audit output and do not publish worker identities.
6. Merge/test the Admin UI patch in its project; resolve inherited payment regression through its own approval scope. Deploy compatible no-write movement endpoints only with separate endpoint approval and verified backups.
7. Certify retained authenticated heartbeat/FCM/OTP behavior on old/new devices. Only then package the Worker signed release; owner uploads to Play.

## Android checklist and exact Mac procedure

Current version remains 10.0.09 / 109. Confirm highest uploaded Play code across all tracks and drafts; do not assume 109 is unused. Keep signing key/passwords out of repository and reports. Configure the existing upload key using local `android/keystore.properties` as documented in `docs/android-release-10.0.09-109.md`.

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
bun install --frozen-lockfile
# Enter the actual confirmed highest uploaded code, not an example:
read -r HIGHEST_PLAY_CODE
bun run release:plan -- --highest "$HIGHEST_PLAY_CODE"
# If planner reports a required increment, review then rerun with --write.
bun run android:release-check "$HIGHEST_PLAY_CODE"
bun run test --maxWorkers=2
oj typecheck -b --noEmit
bun run build
bunx cap sync android
bun run android:verify-permissions
(cd android && ./gradlew testDebugUnitTest :app:processReleaseMainManifest bundleRelease)
AAB=android/app/build/outputs/bundle/release/app-release.aab
jarsigner -verify -verbose -certs "$AAB"
keytool -printcert -jarfile "$AAB"
shasum -a 256 "$AAB"
```

Use the supported tsgo validator if oj is not installed on the Mac. `jar verified` is necessary but not enough: compare certificate fingerprint with Play's upload certificate. With the official bundletool jar available locally:

```bash
java -jar "$BUNDLETOOL_JAR" validate --bundle="$AAB"
java -jar "$BUNDLETOOL_JAR" dump manifest --bundle="$AAB" --module=base > /tmp/didi-release-manifest.xml
if grep -E 'ACTIVITY_RECOGNITION|FOREGROUND_SERVICE_HEALTH|MovementTrackingService|USE_FULL_SCREEN_INTENT' /tmp/didi-release-manifest.xml; then
  echo 'FAIL: removed movement/full-screen capability remains'; exit 1
fi
```

Also inspect the final manifest for retained FCM/overlay/Start OTP media/boot/network/wake-lock services and permissions. An asset/source guard does not replace this merged-manifest check.

Real device: upgrade over old tracking app; foreground/background/locked/swiped/reboot/force-stop separately; network loss/reconnect; expired-login refresh; missed-offer recovery; simulated booking/payout pushes and direct payout-history taps; controlled instant/scheduled Maid/Bathroom Start/End OTP, reassignment/cancellation/duplicate races using approved test bookings. No real transfers. Check manual ON and saved slots persist; observe server check-ins without forcing availability/score writes. Retain low-end/OEM battery-restriction results separately, not assumed.

## Rollback

Rollback Worker source to the reviewed previous release baseline with a fresh higher code and new signed package, retaining Phase 1/cancellation/payout navigation fixes. Keep 001's no-op trigger/history filter even if an old tracking binary is restored. Never restore wrongful movement penalties, delete history or reinstate stale stored scores.

Keep compatible endpoints/tables until separately approved retirement. Revert Admin presentation only if needed; missing telemetry must never become no-show. 003/004 rollback requires reviewed saved definitions and separately approved recalculation; do not blindly restore old 2/5-minute rules or overwrite newer scoring changes. Capture correction evidence privately. No rollback executed here.

## Final Worker verification

Full Worker suite: **157 files / 1,557 tests passed**. Final targeted package run: **2 files / 19 tests passed**, including optional fairness/recalculation and threshold preservation. The earlier 5-file focused run passed 45 retirement/legacy/Admin/closing OTP cases. Production Vite build passed; Capacitor Android sync and permission/asset guard passed after generating current dist. The first guard attempt correctly refused missing dist; building/syncing resolved that preparation prerequisite, not a runtime defect. No tracked Android or Worker app-source changes resulted from sync.

Latest automatic type validation is build OK. Complete Admin final frontend checks: 807 Vitest tests, 26 Bun tests, production build and `oj typecheck -b --noEmit` pass. Deno remains 128 pass / 1 inherited fail / 5 ignored. No native compilation, signing, real device or production mutation was attempted. Original implementation report is retained as historical evidence; this continuation supersedes its stale counts and source-parity conclusions only where verified above.

Final repository lint rerun is unchanged at 240 errors / 32 warnings, with no errors in the modified retirement-package/test scope. Exact continuation paths are listed in FINAL-CHANGED-FILES.txt. Source changes this turn are only package guard/fairness preparation, Admin patch tests, offline regressions and reports; no Worker app behavior, Android version, provider or money code changed.