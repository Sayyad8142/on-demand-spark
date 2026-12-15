# Coordinated step-counter retirement — preparation only

No production migration, score correction, function deployment, Admin edit, payment, publication or Play upload is authorized by this package. Worker source removes tracking; production retirement is incomplete until Admin applies the approved backend package.

Final continuation evidence is in `FINAL-RELEASE-BLOCKERS.md`. Its refreshed production preview supersedes the earlier figures below. Admin's latest accessible snapshot is still 7fd5e01f; the complete patched Admin checks have now been exercised. Optional `004_heartbeat_priority_fairness_OPTIONAL.sql` is a separate scoring-policy decision, not part of the approved production policy. Correction 002 now refuses unrecognized scoring definitions, accepting only 001 or the explicitly approved optional 004 result.

## Application changes

Remove `stepMonitoring.ts`, `activityRecognition.ts`, `MovementStatusCard.tsx`, `StepCounterPlugin.kt`, `MovementTrackingService.kt`, their registration/callers, activity-only onboarding and movement-only translations. Remove ACTIVITY_RECOGNITION and FOREGROUND_SERVICE_HEALTH. Keep active booking/acceptance state, cancellation and reassignment verification, update safety, OTP alarms, earnings, commission, bank/payout policy and all genuine app-inactivity diagnostics.

No movement-specific npm dependency exists: StepCounter was a custom plugin. Do not remove @capacitor/device/core/android/ios, WorkManager or LocalBroadcastManager merely because the removed feature used them; other consumers remain. No iOS native target exists here.

## Database package and approval order

1. Admin must review exact current function definitions, permissions and the proven historical origin signature. `database/baseline/` captures functions read on 15 December; SQL 001/003 refuses a changed baseline rather than overwriting another fix.
2. `000_read_only_preview.sql` reports anonymized score groups at one timestamp. It reads raw tables only: no mutating RPC, payout, secret or personal record output. Stored scores can differ from a recomputation due to scheduled refresh/time-dependent terms. Do NOT add the correction to a clamped stored score; 002 reruns the unchanged score function with only the step-event filter corrected.
3. Apply `001_retire_step_penalties.sql` after separate migration approval. Keep the legacy movement trigger installed as a no-op. Existing endpoint/direct-table legacy submissions can no longer create automatic reach incidents through that trigger. The current priority function excludes only `source='auto' AND note LIKE 'auto-detected: %'` events, the exact observed movement-trigger signature. Keep customer/Admin and unrelated automatic incidents, late-start penalties, faults, acceptance, completion, rating, online-hours, heartbeat bonuses and all existing weights unchanged.
4. Existing historical rows, all three movement tables/columns, RLS and record retention remain unchanged. No DELETE/UPDATE of reach history or table drop occurs. The signature can still identify events whose original movement rows were removed by reassignment.
5. After separate production score-correction approval, apply `002_recalculate_affected.sql`. It privately captures before/after score/reason/counts in the transaction output, invokes the existing score function for affected workers in deterministic order and retains all incident history. Correction is replay-safe, but time-dependent scoring can legitimately change between runs.
6. Review and separately approve `003_connectivity_thresholds.sql` before release. It reuses existing WorkManager/push/boot/resume connectivity, aligns age-only reachability assessment with existing 45-minute/6-hour Worker diagnostic windows, and leaves tokens, permission and missing ACK deductions intact. It changes neither manual availability nor priority-score heartbeat bonus thresholds. This is a proposed shared contract, not silently activated.
7. Review/apply `admin/retire-movement-ui.patch` to the exact Admin snapshot or rebase the focused patch. Four surfaces stop querying/streaming step data; five movement-only modules are removed. The new display reads existing status, Start flag, actual acceptance and start timestamps. No assignment timestamp is treated as acceptance, and missing start time is labelled unavailable. Completed/cancelled wins over stale tracking. Existing genuine reach/complaint information remains.
8. Optionally deploy `legacy-endpoints/` after separate function approval. Both endpoints authenticate as before; booking updates still validate current assignment. They return a backward-compatible 200 receipt (`ok`, `success`/`step_count` where previously used) plus `retired`, but make no telemetry/incident writes. 001 alone is required protection even when an old client writes movement rows directly; endpoint retirement reduces stale live feeds/API write overhead. Do not edit the auto-deploy folders during preparation.
9. Review all Admin/source consumers outside the accessible snapshot and the actual deployed endpoint code. The snapshot is `7fd5e01f`, not proof of today's deployed Admin binary. Never interpret missing movement records as no-show after this rollout.

## Historical impact — read-only snapshot, 15 December 2026

320 automatic movement-signature events across 25 workers. Five in the seven-day score window across three workers. No production scores changed.

| Workers | Recent step events | Stored score | Recomputed before | Projected after | Step-only correction |
|---:|---:|---:|---:|---:|---:|
| 1 | 2 | 49.55 | 44.55 | 54.55 | +10.00 |
| 1 | 2 | 54.15 | 59.15 | 69.15 | +10.00 |
| 1 | 1 | 21.65 | 29.65 | 34.65 | +5.00 |

Projected values are read-only calculations using the inspected score terms at one statement timestamp, not confirmed post-migration values. Current stored versus recomputed differences are not attributed to steps alone. The actual private transaction output of 002 is the authoritative before/after record. All 25 historically affected workers are included in correction selection; only three had active-window step penalties at this snapshot.

## Heartbeat findings and release gate

- Retain authenticated `BackendSync`, `HeartbeatWorker` (network-constrained >=15-minute periodic WorkManager, retries, ACK flush), boot/FcmBootSync recovery, MainActivity launch/resume, Firebase-triggered beats and `useWorkerHeartbeat` (mount/resume plus 30-minute JS interval). No new Android background service or physical activity permission is introduced.
- The removed service had a 60-second ticker for the five-minute native booking sensor window, not a durable always-on guarantee. Remaining paths provide connectivity, but do not reproduce that cadence.
- Worker display is connected through 45 minutes; native WorkManager may be deferred. Live `compute_worker_reachability` currently deducts age points above 2/5 minutes: 003 prepares the compatibility fix (45 minutes/6 hours). Live priority scoring grants conditional heartbeat bonuses at 3/10 minutes; these remain untouched and can vary with ordinary heartbeat cadence. Admin must verify fair device-state behavior before rollout.
- `worker-health-watchdog` cron is disabled. Active `auto-heal-stale-workers` calls `auto_heal_stale_worker_busy`, which clears busy only without active bookings; it does not depend on step counts or heartbeat age. `heal_stuck_busy_workers` similarly uses authoritative assignments/offers. No step removal changes those functions or manual availability.
- Checked-in worker-heartbeat source writes both last_heartbeat_at and last_seen_at, but deployed source parity and the previously staged worker/token authentication patch still require Admin confirmation. Do not deploy the old project copy.
- Preserve missing-token/notification/ACK truth. A stale connection is not proof of manual OFF, no-show or a dead phone. No unnecessary tight polling or replacement health/media service is warranted.

## OTP verification and explicit exceptions

Live database: start_otp_config.enabled=true; Start guard/issue-on-assignment and completion lock triggers are installed/enabled. New INSERTs set the flag from config. The last seven days contained 33 bookings: instant Maid 20, instant Bathroom 3, scheduled Maid 8, scheduled Bathroom 2; all flagged. Assignment/reassignment issues codes for the current worker. verify_start_otp authenticates, locks the booking, requires current assignment/allowed status and verifies OTP before setting started_at/status. Completion guards protect client writes, while the transactional closing verifier requires Start on flagged bookings and the closing code. No movement input appears in those contracts.

Exceptions retained, not altered: old/unflagged bookings; Admin-approved Start releases (zero release rows observed); trusted service/Admin completion override; OTP V2 client remains OFF. Existing legacy completion Edge source verifies code outside a booking-row lock, while the guarded DB path is transactional; deployed gateway usage/parity and concurrency across all creation paths need Admin/device verification. Table triggers cover insert paths regardless of service/type, but aggregate observations alone do not exercise every creator or older app. New SQL does not change OTP rules, issue codes or complete bookings.

## Rollout and rollback

Apply backend penalty protection first, then compatible Admin UI/connectivity contract, approved private correction, optionally no-op endpoints, and only then the signed Worker release. Do not force update during active work. Older apps remain tolerated without step penalties; keep endpoint/table compatibility until retirement is separately approved.

Application rollback: use the known prior source `82b13fbf` (retains `cb0ed929`, `cb79a53f` and Phase 1 history) and a new higher versionCode, rebuild/sync/sign/test. Retain 001's no-op trigger and exclusion filter even if an older tracking app is restored; otherwise rollback would reintroduce wrongful penalties. Admin UI can keep lifecycle display. Restore an endpoint's reviewed backup only while the penalty shield remains active. Do not restore historical negative scores or erase correction evidence. Connectivity rollback must be separately reviewed against the real device evidence; baseline definition is provided but not an automatic safe production rollback.

## Mac native/device verification (no automatic publication)

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
bun install --frozen-lockfile
bun run test --maxWorkers=2
bunx tsgo -b --noEmit
bun run build
bunx cap sync android
bun run android:verify-permissions
cd android
./gradlew testDebugUnitTest :app:processReleaseMainManifest bundleRelease
```

Use the existing upload signing configuration; do not put passwords into shell history. Current source version remains 10.0.09/109: confirm highest uploaded code before packaging and increment through the existing planner only if necessary. Check the generated merged release manifest for absence of ACTIVITY_RECOGNITION, FOREGROUND_SERVICE_HEALTH and MovementTrackingService, with notification/overlay/OTP/boot/media services retained. Verify the AAB signer matches Play's upload certificate. No Java/Android SDK/signing key/physical phone was available in this sandbox, so no signed AAB or final merged-manifest claim is made.

Real device: install over the older tracking version; check no movement notification/sensor prompt; sign in/register with Skip bank, set real slots/manual ON, receive simulated notifications while foreground/background/locked/swiped/rebooted, verify acceptance and both OTP screens, cancellation/reassignment and duplicate/offline/reconnect recovery. Check instant and 8 PM payout displays/notifications using simulated/server-fixture data only, no transfers. Confirm Admin lifecycle UI, no old-client penalty generation and acceptable heartbeat freshness without manual OFF/score changes from stale sensor absence. Force-stop is not equivalent to normal closed-app delivery and must be reported separately.

## Verification summary

The implementation report records exact results and limitations. Repo source and shared production state are deliberately different: Worker tracking is removed here; Admin/database protections are staged and must be approved before rollout. No payment, OTP V2 or dispatch switch is activated.
