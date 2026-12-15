# Step-counter removal implementation report

## Result and approval boundary

Worker source preparation is complete: active/passive step tracking, timers/listeners/reporting, custom native sensor/service, movement UI and activity-only onboarding are removed. Native booking/OTP/heartbeat services, manual availability, all money logic and prior cancellation/security/payout navigation fixes are preserved. Shared production behavior is NOT changed: Admin patch, legacy-compatible endpoints and guarded SQL remain separate preparation packages. No deployment, migration, score write, bank edit, payout, publication or Play upload occurred.

## Files modified and removed

Removed:
- src/lib/stepMonitoring.ts
- src/lib/activityRecognition.ts
- src/components/profile/MovementStatusCard.tsx
- android/app/src/main/java/app/didisnow/worker/StepCounterPlugin.kt
- android/app/src/main/java/app/didisnow/worker/MovementTrackingService.kt
- src/lib/__tests__/movementStop.test.ts (retired implementation; replaced by retirement/compatibility regressions)

Modified:
- src/App.tsx: remove tracking effects and activity setup only; preserve useActiveJob, acceptance hold/release, cancellation/reassignment, update/OTA work safety and native push initialization.
- src/components/PermissionOnboarding.tsx: notifications + optional popups only, real permission refresh and hooks retained.
- src/lib/permissions.ts and setupGate.ts: remove step plugin/activity APIs; preserve notification/channel, overlay and battery handling.
- src/lib/bookingActions.ts: remove obsolete tracking comment only.
- MainActivity.kt: remove step plugin registration only.
- AndroidManifest.xml: remove two sensor-specific permissions and movement service only.
- en/hi/te locale JSON: remove movement-only keys; preserve generic 'Steps' help and genuine app inactivity/notification diagnostics.
- useWorkerHeartbeat.ts / workerHeartbeat.ts: correct stale cadence comments only, no heartbeat behavior change.
- setup tests: retire activity-only scenarios; add old-client, scoring, connectivity, native preservation and onboarding scenarios.
- Four old release assertions updated to the already-approved 10.0.09/109; release/payout functionality and version files unchanged. First full suite exposed five stale 108 expectations, not step-removal regressions.
- eslint.config.js: exclude the dev-server cache; touched setup/permission code passes scoped lint.
- AGENTS rules, roadmap and current Android synchronized web assets.

New package: docs/step-counter-removal-2026-12-15 contains exact captured baseline functions, read-only impact preview, guarded retirement/correction/connectivity SQL, authenticated no-write legacy endpoints, Admin unified patch, approval instructions, rollback boundaries and full design/readiness notes. CHANGED-FILES.txt records tracked changed paths.

## Required database/Admin changes — not applied

001 replaces the movement-event trigger with a no-op and adds one exact historical-origin predicate to the existing priority calculation. It leaves all other weights/rules intact. Old direct movement-table submissions cannot create new reach penalties through the retired trigger. Identify history using the proven source='auto' / note='auto-detected: …' signature; retain all historical rows and genuine user/Admin or unrelated automatic incidents.

002 privately captures before/after and recalculates all historically affected workers through the existing function. No records are deleted. 003 prepares connectivity-age compatibility, using existing 45-minute/6-hour diagnostic windows without touching availability or priority rules. Exact baseline fingerprints were matched against current read-only live definitions; changed Admin baselines make the package fail closed.

No movement tables, columns, RLS or historical data are dropped. Optional legacy endpoints keep authenticated success receipts without writes; they are outside auto-deployment paths. The Admin patch stops movement reads/subscriptions/badges/debug panels on four surfaces, removes five movement-only modules and adds a display-only booking-state badge. It uses actual state/Start flag/acceptance/start evidence; missing tracking is never failure.

## Historical impact — projections, not executed corrections

320 identifiable movement-origin events / 25 historical workers. Five active-window events / three workers at the read-only snapshot.

| Workers | Recent events | Stored before | Recomputed same-time before | Projected after | Step-only difference |
|---:|---:|---:|---:|---:|---:|
| 1 | 2 | 49.55 | 44.55 | 54.55 | +10.00 |
| 1 | 2 | 54.15 | 59.15 | 69.15 | +10.00 |
| 1 | 1 | 21.65 | 29.65 | 34.65 | +5.00 |

Do not add 5/event to stored scores: time-based bonuses, caps and scheduled recalculation matter. The exact correction reruns the existing function and retains other penalties. Actual before/after output requires separate approval to execute 002; no live score changed here.

## Heartbeat findings

Remaining mechanisms: authenticated >=15-minute network-constrained WorkManager, push/boot recovery, native launch/resume and JS mount/resume + 30-minute interval. No replacement background service or tight polling added. The removed 60-second ticker existed for the finite native sensor service; its cadence is not reproduced.

Live compute_worker_reachability uses 2/5-minute age deductions, inconsistent with deferred WorkManager. 003 prepares a separately approved threshold reconciliation. Existing priority heartbeat bonuses at 3/10 minutes remain unchanged; their fairness/device-state effect remains a release gate. Worker UI already tolerates 45-minute heartbeat freshness. The health-watchdog cron is OFF. Active stale/busy healers depend on authoritative bookings, not step/heartbeat age, and do not switch manual availability OFF. Real deployed heartbeat source/auth-token patch parity still needs Admin confirmation.

## OTP findings — no policy change

Live Start config is ON; booking INSERT/assignment/Start/closing guard triggers are enabled. Last seven days: 20 instant Maid, 3 instant Bathroom, 8 scheduled Maid, 2 scheduled Bathroom; all 33 flagged for Start OTP. Current assignment and verified OTP control server Start transition. Completion guards/transactional verifier are independent of movement.

Legacy exceptions: old/unflagged rows; explicit Admin Start release (zero observed); trusted Admin/service completion override; OTP V2 client remains OFF. Existing legacy Edge source verifies closing code before the later update rather than under one booking-row lock; deployed locked-gateway parity/older-device concurrency remains Admin verification, not silently changed. No OTP reset/start/complete call was made.

## Permissions / native readiness

Removed ACTIVITY_RECOGNITION and FOREGROUND_SERVICE_HEALTH; no other app/plugin consumers found. Retained notifications, optional overlays, shared FOREGROUND_SERVICE, media playback for Start OTP alarms, wake locks, exact alarms, boot/network/battery functionality. No iOS target exists here. Capacitor sync regenerates local dependency paths; sync again on the Mac before Gradle.

Current version remains 10.0.09/109. No Java/Android SDK/signing key/device is available here: native JUnit/Gradle compilation, final merged release manifest, signed AAB and real locked/background/reboot behavior remain unverified. Full Mac commands/device checklist are in README. A new signed Worker Android release is required; verify highest uploaded code before packaging. Upload remains owner-only.

## Verification

- Full regression suite after removal and stale release-test correction: 157 files / 1,551 tests passed; final post-hook-cleanup recheck recorded below.
- Isolated PostgreSQL: movement retirement/history/real incidents/idempotent correction/baseline drift refusal; connectivity assessment preserving availability/priority. No production database writes.
- Simulated legacy endpoints: authenticated zero-step receipt, absent login/cross-worker/reassignment refusal; no writes/payments.
- Real onboarding browser fixtures: English/Hindi/Telugu, notification-blocked continuation and successful permission refresh; no page errors. Rendered current component, no production sign-in or availability mutation.
- Admin patch applied cleanly to an isolated exact snapshot; six changed/new modules pass syntax transpilation and lifecycle rules pass tests. Admin full build/UI remains pending in its own project.
- Production build, Capacitor sync and Android permission/asset guard passed. Final sync following hook cleanup recorded below.
- Automatic type validation: build OK after final edits; final read recorded below.
- Scoped removal/setup/security lint passed. Repository lint remains failing at 240 errors / 32 warnings (previous consolidated baseline 243 / 34); no clean-repository-lint claim.
- No real registration, booking, OTP, payout or phone operation exercised. Full automated tests cover existing registration/approval/slots/acceptance/OTP/cancellation/reassignment/earnings/commission/first-ten/daily scheduling displays/notification rules with isolated mocks; this does not certify actual provider/FCM/device delivery.

## Risks, rollback and release decision

NOT READY FOR PRODUCTION RELEASE until Admin reviews/applies approved shared protections, captures actual correction evidence, verifies deployed OTP/heartbeat parity, runs Admin tests and completes signed native/device checks. Worker-only rollout would remove telemetry but leave old-app penalties and short heartbeat thresholds in production.

Rollback Worker source from 82b13fbf with a fresh higher release code, rebuild/sync/sign/test. Retain the no-op movement trigger and filtered priority rules; never restore wrongful penalties or delete audit history. Endpoint/threshold rollback requires separate reviewed backups; baseline files are not automatically safe rollback instructions. Preserve existing payout/security/cancellation fixes and do not alter payment flags.

## Final verification after the last source change

157 test files / 1,551 tests passed again. Production build passed after the final setup hook/type cleanup; its current assets were copied and synchronized to Android, and android:verify-permissions passed again. Latest automatic type validation is build OK. Scoped removal/setup/security lint passed; repository lint remains 240 errors / 32 warnings. Admin patch dry-run/application to an isolated source copy and six-module syntax transpilation passed again. Three-language browser checks passed after the last source changes. No native compilation/signing or production validation was performed.
