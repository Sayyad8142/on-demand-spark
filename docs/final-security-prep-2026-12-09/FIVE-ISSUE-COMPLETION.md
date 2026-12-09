# WORKER-MASTER-FIX-0912 — remaining five issues

## Newly completed source work

- **Reassignment safety:** Android `MyFirebaseService.java` now validates the booking ID and removes the pending offer only. Reassignment pushes no longer release active-booking locks or stop Start OTP alarms. `src/lib/bookingReassign.ts` verifies the server booking state before emitting the reassignment event or displaying confirmation. Offline/failed verification is not a confirmed reassignment.
- **Heartbeat patch prepared, NOT deployed:** `docs/heartbeat-ownership-2026-12-09/heartbeat_enforce.ts` and `index.patch.md` provide session/own-worker enforcement and notification-token gating. No production function was edited.
- **Profile protection prepared, NOT applied:** `docs/worker-profile-guard-2026-12-09/` contains a protected-field trigger, rollback and Admin compatibility notes. The app-side protected-field filter was expanded. Approval, blocking, payout verification, ratings, scores and linkage remain server-owned.
- **Full-screen intent:** source inspection found no remaining `setFullScreenIntent` call. The manifest explicitly removes the permission during merging; normal overlays, tray notifications and OTP alarm functionality remain intact. The neutral native booking-update notice now has English, Hindi and Telugu text selected from the persisted worker language.
- **Dependencies/lint:** compatible dependency updates and focused typing/error cleanup were saved in `81392377`; the voice plugin stop-method correction is `367030ab`. Customer-cancellation wording from `4502d6c6` was preserved, not reimplemented.

## Verification

| Check | Result |
|---|---|
| Full regression suite, rerun after `367030ab` | **150 files, 1,519 tests passed**, 562.23 seconds |
| Focused reassignment/heartbeat/profile regression rerun | **3 files, 19 tests passed** |
| Type check | Passed in completed verification run |
| Production web build | Passed in completed verification run |
| Capacitor Android sync | Passed; updated bundled assets retained |
| Android permission/bundle verification | Passed; notification, approval and OTP markers and bundle parity confirmed |
| Lint | **263 errors / 34 warnings → 243 errors / 34 warnings**; lint still fails globally |
| Dependency audit | **Not clean:** 12 package names, 48 advisory entries: 2 critical, 24 high, 21 moderate, 1 low; entries are not distinct exploitable production defects |
| Native Android compilation/JUnit/signed AAB | Not run: Java and Android SDK unavailable here |
| Real-device/real authenticated booking flow | Not verified; no live booking, payout, availability or bank mutation performed |

The earlier full run started before the final voice typing correction; the later complete 1,519-test rerun explicitly covers the final source state. The Android-focused source tests are not a substitute for executing native JUnit or testing a phone.

## Remaining security findings and Admin dependencies

1. **Heartbeat remains vulnerable in production until Admin integrates and deploys enforcement.** `observe` mode permits existing writes; `token` mode still permits unauthorized heartbeat/device-field writes while withholding token repair. Only `full` mode rejects all unverified or mismatched-worker writes. Neither observation nor token-only mode is a security-completion state. Admin must review authenticated worker resolution and audit availability, integrate the patch before every write/RPC, and test missing/invalid sessions, worker mismatch, verifier outage and expired sessions.
2. **Token uniqueness is a separate transactional backend requirement.** Restrict `repair_worker_push_health` to the intended server role; remove the same notification token from a previous worker atomically when assigning it to the current verified worker. Review all alternate token writers and own-row RLS; the staged profile trigger does not itself establish token uniqueness.
3. **Profile trigger needs shared-schema review and explicit migration approval.** Admin must confirm its actual admin-role predicate (`public.is_admin()` is a compatibility placeholder), exact protected column inventory including tier fields, INSERT protections, own-row RLS and all privileged RPC paths. The staged UPDATE trigger deliberately trusts server execution and does not independently prove every SECURITY DEFINER function is authorized. Offline tests prove the staged fixture, not deployed schema protection.
4. **Dependencies remain unresolved where compatible updates were insufficient.** Critical findings are in `tinypool` test tooling; `cross-spawn` is no longer listed. Remaining audit package names: `@vitest/mocker`, `esbuild`, `glob`, `i18next`, `minimatch`, `postcss-selector-parser`, `react-router`, `tar`, `tinypool`, `vite`, `vitest`, `zod`. Tooling advisories are not shipped Android runtime code, but still affect trusted build/test environments. i18next, router and Zod are runtime dependencies; actual exploitability depends on their use. Major-version migrations/parent dependency compatibility and regression work remain; no claim of a clean audit or lint pass.
5. **Hosted cancellation/Start OTP transaction and score exclusion remain Admin-owned.** Preserve the confirmed `cancel_source=user` contract. Admin must verify atomic cancellation-versus-Start locking, no pre-start cancellation earnings/visit fee/payout writes, and exclusion of customer cancellations from worker-fault metrics. This source work did not change financial or ranking rules.
6. **Native release required.** The reassignment safety and notice translations do not reach installed workers until a new signed Play release. Current source is versionName **10.0.08**, versionCode **108**; verify all Play tracks have a lower uploaded versionCode before packaging or uploading. No publication is authorized.

## Mac verification commands

Use JDK 21 and Android SDK Platform 36, the existing upload key outside the repository, and the project's existing signing configuration. Do not paste signing passwords into commands or reports.

```bash
export JAVA_HOME=$(/usr/libexec/java_home -v 21)
export ANDROID_HOME="$HOME/Library/Android/sdk"
bun install --frozen-lockfile
bun run test --maxWorkers=2
bun run lint
bunx tsgo -b --noEmit
bun run build
bunx cap sync android
bun run android:verify-permissions
cd android
./gradlew testDebugUnitTest :app:processReleaseMainManifest bundleRelease
cd ..
jarsigner -verify -verbose -certs android/app/build/outputs/bundle/release/app-release.aab
```

Lint is expected to remain nonzero until the listed remaining errors are resolved. `bundleRelease` needs the existing release-signing properties configured correctly; a successful task alone does not prove an AAB is signed. Confirm the expected signer certificate against the Play upload certificate. Inspect the merged release manifest (the exact output subdirectory varies with AGP) and verify `USE_FULL_SCREEN_INTENT` is absent. Inspect the AAB manifest with Google's bundletool and confirm package, versionCode/versionName and permissions; do not upload as part of these checks.

### Required device matrix

- Foreground, background, locked, killed process, offline and reconnect: deliver an isolated reassignment signal for an active booking; locks and legitimate Start OTP audio must remain until the server confirms reassignment.
- Delayed, duplicate, malformed/wrong-ID and wrong-account signals; completed and started bookings; no interruption or false confirmation. An unavailable server must not be interpreted as ended work.
- Confirmed reassignment: only the corresponding offer/booking clears; another booking and manually saved availability remain unchanged. Test expired login and account switch before reconnect.
- Confirm stale notification Accept/Start is rejected by the authoritative server after reassignment/cancellation.
- Normal booking tray/optional overlay, Accept/Reject, Start OTP alarm playback/stops, notification permission refusal, reboot recovery and background restrictions without full-screen permission.
- Persist each language, kill/reopen, then inspect the native booking-update notice in English, Hindi and Telugu.
- On an isolated backend only: cross-worker heartbeat and token writes refused in full mode; token handoff unique; protected profile updates rejected while authorized ordinary updates and Admin operations still work.

## Release decision and rollback

**NO-GO for production release:** staged backend protections are not deployed, dependency/lint findings remain, and signed native/device verification is outstanding. Admin deployment/migration, credential rotation and publication each require separate explicit approval. No server deployment, migration, refund/payout or credential rotation occurred.

Preserve `9fc6212a`, `cb79a53f` and subsequent fixes. If a source regression occurs, prepare a narrowly scoped forward correction rather than discarding the security baseline. Admin may use the staged profile rollback only under approved incident procedures; disabling heartbeat enforcement reopens the vulnerability and is not a safe steady-state rollback.