# Final consolidated Worker App release-readiness report

Date: 16 December 2026. App: Didi Now Partner. Android package: `app.didisnow.worker`.

## Decision

**Consolidated source is present; store release remains conditional.** The Android asset checksum manifest contains 60 files; all 58 production dist files are byte-identical in the synchronized bundle, plus the two allowed Capacitor bridge files. The packaged network-batch property is behind a verified false gate, not an unconditional upload. Keep **10.0.10 (110)** as a provisional source candidate only. Google Play's actual maximum uploaded code has not been verified, so this report does not authorize uploading code 110. No mobile publication, signing, Mandatory Update activation, database migration, Edge deployment, production booking or financial transaction was performed.

The current source includes `35c50dd8` **and** the subsequent confirmation correction `e592aaf4`. Building exactly `35c50dd8` would omit the latest approved bank-confirmation correction. Use the final readiness commit, not the earlier acceptance-only archive. The only functional readiness change is keeping new native/network diagnostic batch uploads OFF until authenticated hosted ingestion is verified; local queues and existing canonical ACKs remain in place.

## 1. Actual consolidated inclusion

Commit ancestry was checked using Git, source files were read, and OCR files were compared byte-for-byte. `SOURCE-INCLUSION.json` records the baseline revision, exact ancestry and SHA-256 hashes.

| Approved change | Included source evidence | Status |
|---|---|---|
| Worker acceptance/notification corrections | `35c50dd8`; `bookingAck`, `bookingActions`, FCM/coordinator paths and native ACK/watchdog modules | Included. Intent never becomes confirmed response without the existing server answer. |
| Original observation time/state and numeric generations | `offerObservation`, persisted ACK/report entries, native `ObservationRules`, `AckQueue`, `BackendSync` | Included. Numeric diagnostic generation is separate from favorite-v1 UUID/deadline/wave. |
| Secure bounded diagnostic queues | `diagnosticReports`, `diagnosticsSync`, `AckQueue`, `PendingAuthCalls`, `NotificationDiagnostics` | Included. Account/logout isolation, finite size/age/attempts preserved. Legacy pending-auth entries migrate only when their original owner matches a server-verified login; original body/time/attempt budget is retained. Unknown or other-owner legacy entries are not attributed to the new login. New batch upload gate is OFF. |
| Bank passbook recognition | `42f6a949`; local scanner/image/confidence/directory modules and native scanner/rules | Recognition files are byte-identical to the approved OCR commit; no OCR reimplementation. |
| Minimal bank setup/payout editing | `57787935`; shared `BankFields`, `BankDetailsForm`, Auth bank step and AccountDetails editing | Included. Scanner below fields, optional Skip and server-owned bank submission unchanged. |
| Latest confirmation auto-fill | `e592aaf4`; `scanToForm` and shared merge rules | Included. Valid extracted account fills confirmation even with review highlighting. Conflicting/absent digits remain blank; manual account changes clear it; edits during scanning win. Matching copied fields do not verify ownership. |
| Step-counter removal | `eae68867`, approved policy history `8b227ec9`, current native manifest/source and retirement tests | Included. Active step sensor/movement/health-service markers absent. Historical records/types/test fixtures remain intentionally. No score migration rerun. |
| OTP protections | Included `44f70280`, `322a0705`; existing `startOtp`, `otpV2`, `otpCompletionFlow`, safe booking column list and native alarm/response rules | Included. Start and End OTP authority, legacy compatibility and protected reads unchanged. Staged SQL packages are not claimed to be newly deployed. |
| Other completed Worker security fixes | Included `9fc6212a`, `2469ce78`, `611efd00`, `f6abf60f`; secure native tap routing, verified worker auth and own-offer missed-report protection | Included. No older backend copy substituted; no previous privacy/payment release gate silently removed. |

**No listed approved Worker implementation is missing from consolidated source.** Two remaining test fixtures still expected blank confirmation from review/partial scans; the first full regression run exposed these outdated expectations. They were updated to the owner-approved matching autofill plus manual-edit clearing, without changing OCR or financial behavior. These were test expectation failures, not timeouts or newly introduced application defects. This is not a claim that every staged shared-database proposal or remaining security finding is resolved. Current app source changes do not alter dispatch, prices/discounts, wallet, earnings, Cashfree/NEFT/payout calculations, eligibility, availability, cancellation policy, attendance or OTP.

## 2. Admin hosted compatibility — actual current results

Admin read-only source snapshot remains `00bfffe0`. Production catalog now contains `admin_worker_performance` and its detail wrapper, backed by `admin_private.wpa_*` functions. Their presence is production evidence; it does not establish end-to-end Admin UI success or equality with the snapshot.

| Check | Actual verification | Remaining gate |
|---|---|---|
| Hosted ACK | Invalid-session/nonexistent-request probe returned **403 worker_unresolved**. Existing source contract accepts optional `client_event_at` and numeric `offer_generation`. | Legitimate own-worker success, exact hosted function version and stale-generation refusal must be exercised in authorized isolated staging. No obsolete Worker ACK deployment. |
| Heartbeat ownership | Invalid-session/nonexistent-worker probe returned **401 Unauthorized**. | Authenticated own-worker/other-worker and actual native permission/version fields remain unverified live. |
| Secure missed-report endpoint | Invalid-session/nonexistent-request probe returned **401 Unauthorized**; live RLS binds own worker and matching booking/request. | Verify real-session success, another worker/offer refusal and delayed reports without production test bookings. |
| Native/network batch receiver | `report-worker-diagnostics` still returns **404 NOT_FOUND**; neither Admin snapshot handler consumes `native_observations`/`diagnostic_observations`. | **OFF.** Web flag `DIAGNOSTICS_SERVER_SYNC_ENABLED=false`; native flag `ObservationRules.DIAGNOSTIC_BATCH_UPLOAD_ENABLED=false`. No batch API or metadata upload until actual contract is verified. |
| Client observation time | Live event trigger drops times later than server +5 minutes or earlier than server −1 day; server `occurred_at` remains separate. | Verify delayed legitimate observations and incorrect-clock handling using authenticated staging fixtures. |
| Numeric generation | Live `record_offer_ack_v2` checks current request generation; Worker keeps original generation through retries. | Legacy enforcement is switch-dependent; do not turn generation-required on or disable old clients. Current Admin aggregation does not group exposure events by generation. |
| Server lifecycle mappings | Live trigger now maps `timed_out`, cancellation, failed/delivery_failed, expired_unsent, unreachable and not_delivered separately. | Corrected by the separately managed Admin backend; no repeat migration from Worker. |
| Acceptance/rejection/no-response | Live `wpa_opportunities` counts confirmed row/server response outcomes, separates technical/withdrawn/unverified expiry, requires receiver display evidence for no-response, and labels observed versus inferred receipt. | Exposure aggregation is per request, not request+generation, and uses server receive time rather than original client observation; delayed/multi-round cases need Admin verification. Legacy row-only rejection provenance remains a limitation. |
| Legacy receipt inference / tamper prevention | Live acceptance transition still fills `device_received_at`/`device_opened_at` on acceptance; direct offer-write guard does not protect all statistic timestamps. | Do not treat these inferred fields as actual FCM receipt. Admin must verify/complete analytics provenance and legacy-client-safe protection separately. Worker cannot fix a shared server authorization gap by client code alone. |

No production data writes occurred during probes. Zero/nonexistent IDs and invalid tokens were used; no real booking, FCM send or payment was created. Legitimate authenticated testing cannot be performed here: the user-managed Supabase connection does not permit sandbox session minting. No worker account was borrowed.

### One remaining Admin integration action

In the already separately implemented Admin package, verify/deploy its actual native/network ingestion contract and test it with real authorized staging worker/Admin/customer sessions. Confirm identity/offer ownership, original observation timestamp, numeric generation, immutable IDs, size/age bounds, dedupe, explicit batch acceptance and backward-compatible legacy absence. Confirm technical claims never erase a confirmed response or penalize a worker, and make no-response exposure generation-correct. Supply the deployed endpoint name/version and authenticated fixture results. Only then enable the two Worker batch flags together and rerun build/sync/regression before signing. Endpoint existence, snapshot code or an HTTP heartbeat success alone is not sufficient; do not discard local queued evidence as uploaded until explicitly acknowledged.

## 3. Verification completed here

**Final full sequential Worker suite: 176 files / 1,722 tests passed, exit 0.** The first run had two outdated confirmation expectations (not application defects or timeouts); both fixtures were aligned with the latest owner-approved autofill behavior and the entire suite rerun. No failed regression remains.

Additional current checks:
- Git ancestry and current recognition-source byte comparison passed; no listed Worker change omitted.
- The original authorized SBI image again filled exact holder, account, IFSC, bank, branch **and confirmation** in real registration Gallery, shared setup Camera-file-selection and editing Gallery paths. Account shown only as **••••9302** in reports. Timings: 5.11 / 6.69 / 7.79 seconds. Review warnings retained; a manual account change cleared confirmation; no OTP or bank submission occurred. Camera file selection in Chromium is not physical Android camera capture.
- Running startup/signup smoke and 360px layout passed with app-service calls mocked. Browser startup success is not authenticated device verification.
- **20 native observation/activity/legacy-owner rule checks passed**, plus **38 existing session/background-auth and OCR rule checks**. The actual native transport/queue/diagnostics modules compile against isolated SDK fixtures; this is not full Gradle/Android compilation. The **11 offline Admin ACK contract tests passed**.
- Focused gate/ACK/queue/bank tests passed, preserving local events while gated, existing permissions/version/availability metadata, manual matching rules and negative ACK refusal.
- Final production web build passed in **4.81 seconds**; Capacitor Android sync and byte-for-byte bundle verifier passed. Asset hashes and a packaged false-gate check are included in the release evidence. Current platform typecheck reports **build OK**; existing bundle-size warnings remain advisory, with no unrelated refactoring.
- Production read-only checks above establish current mappings, policy predicates and timestamp behavior without repeating the unrelated security audit or changing the database.
- The release-gate review identified stale packaged assets before final sync and a legacy pending-auth migration gap. Final sync now proves the packaged heartbeat uses a false gate; legacy records migrate only after a server-verified original-owner match and disabled batches are stripped. Unknown legacy ownership remains excluded, never invented.
- Signing properties, upload-key environment and Android SDK environment are absent here. No signed APK/AAB, Android Gradle application build, Robolectric run or physical-device result is claimed.

## 4. Version and Google Play gate

No accessible Google Play connection or publishing credential is available. The connected Search Console/Sheets/Twilio services do not provide Play track/versionCode clearance. The Admin release-report credential is absent. Public Play listing text cannot confirm the highest code in internal/closed/open/production tracks or draft uploads.

**Owner action:** in Google Play Console for `app.didisnow.worker`, inspect App bundle explorer plus every track and draft upload and provide the highest uploaded/accepted versionCode. Keep 10.0.10 (110) only when that maximum is **less than 110**. A highest *published* code alone is insufficient if a higher draft/testing code already exists. If maximum is ≥110, use the existing release planner to advance both source version files together, then rebuild/sync and reverify. No version or Mandatory Update is changed based on a guess. The local release check passes against prior **source** code 109 only; that check is explicitly not Play clearance.

## 5. Exact Mac terminal steps — signed APK and signed AAB

Use the **final readiness revision** in the Worker repository. Keep existing Firebase settings and production configuration unchanged. Install Bun, Android Studio/SDK platform 36/build-tools 36.0.0, JDK 21, and Kotlin compiler if running the pure native rule scripts. Existing wrapper/AGP/Kotlin project versions are retained.

### A. Validate source/version and run checks

```bash
bash
set -euo pipefail
cd /absolute/path/to/current-worker-repository
export JAVA_HOME="$(/usr/libexec/java_home -v 21)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
java -version
git status --short
git log -1 --oneline
git merge-base --is-ancestor 35c50dd8 HEAD
git merge-base --is-ancestor e592aaf4 HEAD
bun install --frozen-lockfile
printf 'Verified highest uploaded Play code across all tracks and drafts: '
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

Do not proceed if an ancestor check, test, version check or asset verifier fails. On the Mac, Capacitor sync regenerates plugin paths for that machine; never copy sandbox `persist/node_modules` paths into a Mac project. `android:sync` builds the latest web source and verifies the synchronized bundle; native Gradle preBuild also invokes the same bundle verifier.

### B. Use the existing upload key only

Place `android/keystore.properties` **locally**, using the existing Play upload key:

```properties
storeFile=/absolute/path/outside/repository/existing-upload-key.jks
storePassword=<existing password>
keyAlias=<existing upload alias>
keyPassword=<existing key password>
```

These placeholders are not credentials. Do not paste passwords in chat or commit them. Existing environment-variable signing is also supported by `DIDI_KEYSTORE_FILE`, `DIDI_KEYSTORE_PASSWORD`, `DIDI_KEY_ALIAS`, `DIDI_KEY_PASSWORD`; use one existing approach, never generate a replacement key.

```bash
chmod 600 android/keystore.properties
git check-ignore android/keystore.properties
# Stop if this does not report that the file is ignored.
# If using the existing environment-variable approach instead:
# test -n "${DIDI_KEYSTORE_FILE:-}" && test -s "$DIDI_KEYSTORE_FILE"
```

### C. Compile, test, sign and verify artifacts

```bash
cd android
./gradlew --no-daemon --max-workers=2 clean testDebugUnitTest \
  :app:processReleaseMainManifest :app:assembleRelease :app:bundleRelease
cd ..
APK="$PWD/android/app/build/outputs/apk/release/app-release.apk"
AAB="$PWD/android/app/build/outputs/bundle/release/app-release.aab"
test -s "$APK" && test -s "$AAB"
APKSIGNER="$ANDROID_HOME/build-tools/36.0.0/apksigner"
test -x "$APKSIGNER"
"$APKSIGNER" verify --verbose --print-certs "$APK"
jarsigner -verify -verbose -certs "$AAB"
keytool -printcert -jarfile "$AAB"
shasum -a 256 "$APK" "$AAB"
```

Require a signed `app-release.apk` (not `app-release-unsigned.apk`), successful APK signature verification and `jar verified` for the AAB. Compare the signer SHA-256 with **the existing Play upload certificate**, not Google's Play app-signing certificate. Record the final code/name, source revision, checksum and Gradle/unit-test results. Inspect the merged manifest: target SDK 36, correct package, retained notification/OTP media permissions, no step/activity/health-service permissions. Missing credentials may produce an unsigned AAB despite successful Gradle; do not call that ready.

### D. Install only on a dedicated test phone

```bash
adb devices
adb install -r "$APK"
adb shell dumpsys package app.didisnow.worker | grep -E 'versionCode=|versionName='
```

A Play-installed app can have a different signing certificate from the upload-key-signed APK. If installation reports a certificate mismatch, do not uninstall a worker's production app or lose its data; use a dedicated test phone. Do not initiate staging booking flows until both native and web endpoints/auth are confirmed to use an authorized isolated environment. Changing `.env` alone does not redirect all native endpoints.

All four Mac/ADB command blocks passed `bash -n` syntax validation here; this does not mean they were executed on a Mac or produced signed artifacts. Nothing in these commands uploads to Play, merges a PR, activates Mandatory Update or initiates a financial transaction. Hold the signed AAB until device/backend checks pass and explicit publishing approval is given.

## 6. One physical-device checklist

Use synthetic fixtures in an **authorized isolated environment** with worker/Admin sessions and all financial sending disabled. Record phone model/RAM, Android version, source revision, app code/name and each result. No real customer booking/payment/refund/payout or beneficiary registration.

- [ ] Worker login and session resume; expired login/account switch cannot upload another account's evidence.
- [ ] Cold startup, foreground resume and home screen open promptly; no new loading delay.
- [ ] Booking channel and actual notification sound/vibration; silent/blocked/global-denied settings reported as last-known, not fake audible success.
- [ ] Foreground offer appears once; tray, optional popup and actual receipt/display remain separate observations.
- [ ] Background and locked-screen offer behavior; optional overlay denial preserves tray/tap behavior.
- [ ] Closed/swiped-away app behavior; separately test force-stop/Doze/OEM battery restriction without claiming guaranteed delivery.
- [ ] Accept succeeds only after server confirmation; network error permits only existing safe retry behavior within the original deadline.
- [ ] Reject requires server `confirmed`; expiry is not a manual rejection, and no questionnaire appears.
- [ ] Expired, withdrawn and assigned-elsewhere offers close correctly; delayed pushes do not clear a still-active booking without server confirmation.
- [ ] Duplicate dispatch and multiple generations: no duplicate opportunity/response, deadline extension or stale attribution.
- [ ] Network interruption/reconnect retains original time/generation; no client failure claim becomes confirmed delivery failure.
- [ ] Diagnostic synchronization only after hosted compatibility is verified: exact IDs/generation and original time arrive, duplicates acknowledged, wrong worker/offer refused. While gates are OFF, local evidence remains local and booking ACKs still work.
- [ ] Incorrect client clock handled as untrusted/unknown; no early/late authorized acceptance based on diagnostic time.
- [ ] Start and End OTP retain existing server protections, active-work/alarm priority and completion behavior.
- [ ] Original passbook Camera and Gallery scans accurately fill holder/account/confirm/IFSC/bank/branch; warnings remain when uncertain.
- [ ] Account correction clears confirmation; manual edits during scanning survive; mismatch prevents submission. Never claim matching autofill verifies ownership.
- [ ] Payout setup/edit/view screens and existing Skip/Cancel paths; use read-only/synthetic outcomes, no bank provider or payout transaction.
- [ ] English, Hindi and Telugu: login, notification/booking actions, OTP, bank fields/warnings and payout screens readable without overflow.
- [ ] Low-end Android and API 24/25 plus a current phone: keyboard, background battery behavior, OCR timing, network recovery and no UI freezes; no continuous GPS/new service.

## 7. iOS

There is **no tracked `ios/`, Xcode project or workspace** in this repository. The installed `@capacitor/ios` dependency is not a native iOS app. No iOS target, IPA or signing result is claimed or created.

If an existing Worker iOS project lives elsewhere, supply that project's exact name/repository/source. It needs macOS/Xcode, the existing Apple team/signing certificate/provisioning, correct bundle ID, APNs/Firebase setup and physical iPhone notification tests. Preserve its existing code and perform Product → Archive → Organizer → Validate App only after integration; no App Store upload without approval. Android ML Kit/overlay/background implementations are not automatically iOS-compatible. This is a genuine unavailable target, not routine work left undone.

## 8. Remaining actions required from the owner

1. **Store evidence:** highest uploaded Play code across all tracks/drafts. Until then 110 is provisional.
2. **Existing Mac signing/build:** existing upload key and local environment above; return native unit/build results, signed APK/AAB certificate and checksums. Keep secrets local.
3. **Admin/staging evidence:** separately managed deployment completion and authenticated native/network batch/ownership/time/generation/classification results. The receiver is currently absent; keep both Worker batch gates OFF until verified.
4. **Dedicated phones:** complete the single checklist safely, including low-end Android and actual Camera/background/sound cases. No production customer/financial tests.
5. **Publishing approval:** only after those gates pass. Mandatory Update remains unchanged/off-by-no-new-activation throughout this task.
6. **iOS only if required:** identify the existing native project and its signing environment; no unrelated project is created.

No missing approval is requested for routine source preparation. There is no remaining Worker implementation gap identified among the listed approved changes; genuine outstanding gates are store access, hosted authenticated ingestion, native build/signing, devices and the absent iOS target.

## 9. Preservation and rollback

Restore only this readiness task's batch-gate paths from `e592aaf4` if needed; do not restore the whole database or revert the latest confirmation/acceptance/OCR corrections. Existing batch flags are OFF by design; enabling them requires verified receiver compatibility and a newly rebuilt/synchronized candidate. Earlier acceptance/bank corrections stay intact. No shared function replacement, SQL replay, price/payout correction or mandatory-update change is part of this report.

Final commit identity will be supplied in the closing message. Readiness changes include only the requested diagnostic compatibility hold, safe legacy-queue migration, corresponding tests, regenerated Android assets and this report; no unrelated implementation repeated. No direct fetch/merge/push or publication was performed.
