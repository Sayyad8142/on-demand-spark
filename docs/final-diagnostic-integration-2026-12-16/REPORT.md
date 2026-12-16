# Final Worker App diagnostic integration and release preparation

Date: 16 December 2026. App: Didi Now Partner (`app.didisnow.worker`). Admin Panel contract read from commit `1a894eb3` (read-only snapshot). This report supersedes sections 2, 3 and 8 of `docs/final-worker-release-readiness-2026-12-16/REPORT.md`; its Mac signing steps (section 5), device checklist (section 6) and iOS note (section 7) remain valid and are repeated or extended below.

## Summary

| Item | Result |
|---|---|
| Hosted diagnostic endpoint available | **YES** — `report-worker-diagnostics` answers (was 404). |
| Authenticated diagnostic ingestion verified | **NO** — no worker login is available here that the receiver resolves to a worker. |
| Admin compatibility verified | **PARTLY** — contract, bounds and refusals verified; stored ingestion not observed. |
| Diagnostic uploads | **OFF** (web and Android), unchanged. |
| App version / versionCode | **10.0.10 (110)** — still provisional until the Play maximum is confirmed. |
| Regression tests | **177 files / 1,727 tests passed**. |
| Android asset synchronization | **In sync** — 58 of 58 build files byte-identical in Android assets (plus 2 Capacitor bridge files). |
| Signed APK / AAB | **Not produced** — no Android SDK, signing key or Mac here. |
| Published / deployed / Mandatory Update | Nothing published or deployed; Mandatory Update untouched. |

## 1. Hosted backend — what was actually checked

Live calls to the production `report-worker-diagnostics` function:

| Check | Result |
|---|---|
| No login | 401 `unauthorized` |
| Malformed bearer, public key used as bearer | 401 `unauthorized` |
| Valid login that owns no worker profile | 403 `worker_unresolved` for every body, including one naming another worker's id — nothing stored |
| 51 events | 400 `invalid_request` (limit 50) |
| Body over 128 KB | 413 `payload_too_large` |
| GET | 405 `method_not_allowed` |
| `ack-booking-delivery` without login | 401 |
| `worker-heartbeat` with empty body | 400 `invalid_request` |

Read-only database checks: `worker_diagnostic_events` and `worker_diagnostic_status` exist with row security on and **no** direct write access for app logins (only an Admin read policy), so diagnostics can only be written by the hosted functions; unique key is worker + event id; `upsert_worker_diagnostic_status` and `record_offer_ack_v2` exist; `booking_requests.offer_generation` exists. **`worker_diagnostic_events` currently holds 0 rows** — no device has ever ingested through this path.

Offline contract check (`admin-contract-check.test.ts.txt`, 5 tests, all passed) feeding the Worker App's real event shapes through the Admin validator at `1a894eb3`:

- Web network events built by the app's own builder are accepted with their original observation time.
- Every stage name the Android source records (13 stages, 44 call sites) is an accepted stage.
- Native event for the worker's own offer with the matching generation is stored once with its original time; a replay through another transport is deduplicated; the stored worker comes from the login, and the row is labelled `device_reported_unverified`.
- Another worker's offer, a stale generation, a wrong booking or a missing generation are refused and never stored.
- A native event with no offer reference is accepted.

Not run: the Admin project's own Deno tests (dependency resolution failed in this sandbox; not a product finding).

### Why authenticated ingestion is still unverified

The only test login available to this project is the built-in store-review demo login. It signs in successfully, but it has **no worker profile**, so the receiver correctly answers 403 and stores nothing. Minting a login for a real worker with elevated credentials would be impersonation and was not done. No worker row, booking or offer was created or changed. Zero test rows were written.

Because stored ingestion was not observed, the ACK batch path (which needs a real offer) and the heartbeat batch path were not exercised live either.

## 2. Diagnostic uploads — kept OFF, prepared for a safe switch-on

Both switches remain false: `DIAGNOSTICS_SERVER_SYNC_ENABLED` (web) and `ObservationRules.DIAGNOSTIC_BATCH_UPLOAD_ENABLED` (Android). Canonical booking ACKs are unchanged and active.

One gap found while reading the deployed contract was closed now, behind the OFF switch:

- The hosted functions reply with a per-batch count (`diagnostics: {accepted, rejected}`), not event ids. Previously neither side removed a sent batch, so once switched on the Android heartbeat would have re-sent the same oldest 12 events for 24 hours while newer ones waited.
- Now a sent batch is removed **only** when the reply counts a final answer (stored or refused) for every event sent. A missing count (older receiver), a partial count or any failure keeps the events for the next existing ACK or heartbeat. Duplicate ids are not sent twice in one batch.
- No new timer, polling, service or retry loop was added. Batches still ride only on existing ACKs and heartbeats; every diagnostic step is wrapped so it cannot affect notifications, Accept/Reject, startup, availability, OTP, earnings or payouts.
- Limits unchanged: 50 events / 24 hours on the phone, 12 per batch; cleared on logout.

Files: `src/lib/diagnosticsSync.ts`, `src/lib/workerHeartbeat.ts`, `NotificationDiagnostics.kt`, `ObservationRules.kt`, `BackendSync.kt`.

### Exact steps to verify and switch on safely

1. In the Admin Panel, create or nominate **one dedicated test worker** (not a real worker) that can sign in, and give it one test offer in an isolated community with no customer and no payment.
2. Sign in as that worker and send to `report-worker-diagnostics`: one network event dated two hours earlier; the same event again; one native event for its own offer with the right generation; one with a wrong generation; one for another worker's offer.
3. Confirm in the Admin database: exactly one row per accepted event id, `observed_at` equal to the original time (not arrival time), `worker_id` equal to the test worker, and the three bad events listed as rejected with `generation_mismatch` / `not_own_offer` and not stored.
4. Send one heartbeat and one ACK for the test offer carrying a batch; confirm the reply contains `diagnostics` counts and the rows appear once.
5. Confirm the Worker Acceptance Rate screen still treats these rows as supplementary and does not count them as delivery or a response.
6. Only then set both switches to `true`, update the two tests that assert they are false (`diagnosticBatchSettle.test.ts`, `ObservationRulesCheck.kt`), rerun tests, rebuild, sync and rebuild the signed APK/AAB.

Switching on is a new build; phones on 10.0.10 with the switch off simply keep diagnostics local.

Two points for the Admin side to confirm during step 3–4 (observations, not Worker changes): the earlier finding that an acceptance fills `device_received_at`/`device_opened_at`, and that exposure is grouped per request rather than per request and generation, were not rechecked in this pass.

## 3. Preserved work

All commits previously verified (`35c50dd8`, `e592aaf4`, OCR, bank redesign, step-counter removal, OTP protections, payouts) remain ancestors of this revision; none of those files were touched in this pass except the diagnostic transport listed above. Confirm Account Number still fills from the scan and clears after a manual account change; matching autofilled fields are **not** bank account verification and are not presented as such.

The two sign-in tab labels changed by visual edit after `67b49e98` ("Login to your account", "Create new account") are included. Eight sign-up tests looked the tab up by its old name and failed on the first full run; the lookup was updated and all pass. This was a test fixture, not an app defect.

## 4. Verification run here

- Full suite: **177 files / 1,727 tests passed** (first run 1,719 + 8 outdated tab-name lookups, fixed and fully rerun).
- New tests: 5 for batch settlement (`diagnosticBatchSettle.test.ts`), 4 native rule checks.
- Type check: passed. Production build: passed. Capacitor sync and Android permission/bundle verifier: passed.
- Native rule scripts: **24** observation/activity checks, session rules and passbook rules passed.
- Changed Android transport (`BackendSync`, `NotificationDiagnostics`, `ObservationRules`, `AckQueue`, `PendingAuthCalls`) compiled against isolated stand-ins — **not** a full Gradle/Android compilation.
- Packaged bundle: the heartbeat adds a diagnostic batch only when the batch is non-empty, and the batch is empty while the switch is false (`ASSET-VERIFICATION.json`, `ANDROID-ASSET-SHA256.json`).

Not performed: full Android compilation, Robolectric unit tests, signing, physical-device testing, Play versionCode lookup, iOS.

## 5. Version

No Google Play access exists in this project, so the highest uploaded versionCode across tracks and drafts **could not be checked**. Keep 10.0.10 (110) only if the Play Console maximum (App bundle explorer, every track and every draft) is below 110; otherwise use the release planner in step A.

## 6. Exact Mac commands

Requirements: Bun, JDK 21, Android SDK platform 36 + build-tools 36.0.0, the existing upload key. Never create a new key.

### A. Source, version and checks

```bash
bash
set -euo pipefail
cd /absolute/path/to/current-worker-repository
export JAVA_HOME="$(/usr/libexec/java_home -v 21)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
git status --short
git log -1 --oneline
git merge-base --is-ancestor 67b49e98 HEAD
bun install --frozen-lockfile
printf 'Highest uploaded Play code across all tracks and drafts: '
read -r HIGHEST_PLAY_CODE
bun run release:plan -- --highest "$HIGHEST_PLAY_CODE"
# ONLY if the planner reports planned rather than already_prepared:
# bun run release:plan -- --highest "$HIGHEST_PLAY_CODE" --write
bun run android:release-check -- "$HIGHEST_PLAY_CODE"
bun run test --maxWorkers=1
bunx tsgo -b --noEmit
bash scripts/check-observation-rules.sh
bash scripts/check-session-rules.sh
bash scripts/check-passbook-rules.sh
bun run android:sync
bun run android:verify-permissions
```

### B. Existing upload key only

`android/keystore.properties` (local, never committed):

```properties
storeFile=/absolute/path/outside/repository/existing-upload-key.jks
storePassword=<existing password>
keyAlias=<existing upload alias>
keyPassword=<existing key password>
```

```bash
chmod 600 android/keystore.properties
git check-ignore android/keystore.properties   # stop if not ignored
```

(The existing `DIDI_KEYSTORE_FILE`, `DIDI_KEYSTORE_PASSWORD`, `DIDI_KEY_ALIAS`, `DIDI_KEY_PASSWORD` variables are the alternative; use one approach.)

### C. Full compilation, signed APK, signed AAB, signature verification

```bash
cd android
./gradlew --no-daemon --max-workers=2 clean testDebugUnitTest \
  :app:processReleaseMainManifest :app:assembleRelease :app:bundleRelease
cd ..
APK="$PWD/android/app/build/outputs/apk/release/app-release.apk"
AAB="$PWD/android/app/build/outputs/bundle/release/app-release.aab"
test -s "$APK" && test -s "$AAB"
APKSIGNER="$ANDROID_HOME/build-tools/36.0.0/apksigner"
"$APKSIGNER" verify --verbose --print-certs "$APK"
jarsigner -verify -verbose -certs "$AAB"
keytool -printcert -jarfile "$AAB"
shasum -a 256 "$APK" "$AAB"
```

Require `app-release.apk` (not `-unsigned`), a passing APK verification, `jar verified` for the AAB, and a signer SHA-256 equal to the existing Play **upload** certificate.

### D. Install on a dedicated test phone

```bash
adb devices
adb install -r "$APK"
adb shell dumpsys package app.didisnow.worker | grep -E 'versionCode=|versionName='
```

A certificate mismatch means the phone has the Play-signed app: use a dedicated test phone, never uninstall a worker's app. None of these commands uploads to Play.

## 7. Physical-device testing

Use the checklist in section 6 of `docs/final-worker-release-readiness-2026-12-16/REPORT.md` (login, startup, sound, foreground/background/closed notifications, Accept/Reject, expired/withdrawn offers, network interruption, Start/End OTP, passbook camera/gallery, bank confirmation, payout screen, en/hi/te, low-end Android), with safe fixtures only. Additions for this build:

- [ ] With uploads OFF: Accept, Reject and delivery confirmations work normally; airplane mode during an offer and reconnect do not delay or duplicate anything.
- [ ] Sign-in screen shows "Login to your account" and "Create new account" without overflow in en/hi/te at small widths.
- [ ] Logout then login as another account: no earlier account's local diagnostics remain.

## 8. Genuine remaining blockers

1. **Play versionCode** — confirm the maximum across all tracks and drafts (owner, Play Console).
2. **Mac build and signing** — full compilation, native unit tests, signed APK/AAB with the existing key (section 6).
3. **Physical-device checklist** (section 7).
4. **Authenticated ingestion evidence** — a dedicated test worker login and one isolated test offer (section 2). This does **not** block releasing 10.0.10 with uploads OFF; it blocks only switching uploads on.
5. **Publishing approval** — after 1–3.

iOS: no iOS project exists in this repository; unchanged.
