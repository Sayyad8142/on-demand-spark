# Worker mobile release candidate 10.0.10 (110)

**Superseded release-readiness status:** use `docs/final-worker-release-readiness-2026-12-16/REPORT.md` and the final readiness commit, which also includes e592aaf4. New native/network batches are held OFF pending authenticated hosted ingestion; existing ACKs remain active. The earlier package is not the latest consolidated release.

Source candidate advanced from 109 with the repository's release planner. **110 is not claimed to exceed the latest Play upload**: the highest code across all tracks and drafts is not available here. Confirm it before signing; use the planner to advance both version files together if required. Mandatory Update policy is unchanged.

## Android on the Mac

Install existing project prerequisites: Bun, Android Studio/SDK 36, JDK 21. Preserve Firebase configuration and the production environment. Use the existing upload key, kept outside Git; do not use a debug key. Never paste signing credentials into chat.

```bash
bash
set -euo pipefail
cd /absolute/path/to/current-worker-repository
export JAVA_HOME="$(/usr/libexec/java_home -v 21)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
bun install --frozen-lockfile
printf 'Highest uploaded Play versionCode across all tracks/drafts: '
read -r HIGHEST_PLAY_CODE
bun run release:plan -- --highest "$HIGHEST_PLAY_CODE"
# If the planner returns planned, and not already_prepared:
# bun run release:plan -- --highest "$HIGHEST_PLAY_CODE" --write
bun run android:release-check -- "$HIGHEST_PLAY_CODE"
bun run test --maxWorkers=1
bunx tsgo -b --noEmit
bash scripts/check-observation-rules.sh # needs kotlinc on PATH
bun run android:sync
cd android
./gradlew clean testDebugUnitTest :app:processReleaseMainManifest :app:assembleRelease :app:bundleRelease
cd ..
AAB="$PWD/android/app/build/outputs/bundle/release/app-release.aab"
APK="$PWD/android/app/build/outputs/apk/release/app-release.apk"
test -s "$AAB" && test -s "$APK"
jarsigner -verify -verbose -certs "$AAB"
keytool -printcert -jarfile "$AAB"
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --verbose --print-certs "$APK"
shasum -a 256 "$AAB" "$APK"
```

Set existing `android/keystore.properties` locally (ignored), using `storeFile`, `storePassword`, `keyAlias`, `keyPassword`, or existing DIDI_KEYSTORE_FILE / DIDI_KEYSTORE_PASSWORD / DIDI_KEY_ALIAS / DIDI_KEY_PASSWORD environment variables. Require the existing Play upload certificate. Gradle success without signing credentials can produce unsigned output and is not release readiness. Inspect final merged permissions and bundle verifier output. Nothing above uploads or publishes an app.

## Physical Android verification (not automated here)

Use an authorized staging backend and synthetic offers, never production bookings/payments/payouts. Check API 24/25 and a current low-end phone; app foreground/background/closed, locked screen, Doze/OEM restrictions, notifications off, channel silent/blocked, optional overlay off, token rotation/reinstall, network interruption, expired login and account switching. Check Accept/Reject remain immediate and only server-confirmed replies change outcomes. Duplicate and multiple-generation offers must not repeat responses or attribution. Confirm delayed diagnostics keep observation time/generation and unknown is shown when evidence is absent. Start/completion, bank scan/setup and payout display remain unchanged; no financial submissions. APK device results and signed AAB certificate/checksum are release gates.

## iOS

No `ios/` target exists in this repository. Installing the `@capacitor/ios` dependency is not a configured or verified iOS app. Existing Android-native ML Kit, overlay, FCM background and ACK implementations cannot be claimed to work on iOS.

A current iOS target/source project, Apple signing team and provisioning, APNs/Firebase configuration, macOS/Xcode and physical iPhone are required before an iOS archive can be prepared. If an existing iOS Worker project is supplied, integrate the common JS telemetry there, keep notification callbacks separately observable, configure CFBundleShortVersionString/CFBundleVersion consistently, then use Xcode Product → Archive → Organizer → Validate App (no distribution/upload without approval). This release does **not** add a new iOS target or claim to produce an IPA.

## Targeted rollback

Keep pre-request source commit 57787935 (which includes the working OCR and bank redesign). Roll back only this request's edited source paths, never the entire working tree or database; restore those paths from 57787935, rebuild/sync, and issue a higher store build if a released binary needs rollback. Do not restore old bundled web assets manually, redeploy obsolete ACK/heartbeat copies, rerun score/security migrations, or change Mandatory Update. No database rollback is required because this Worker change executes none.
