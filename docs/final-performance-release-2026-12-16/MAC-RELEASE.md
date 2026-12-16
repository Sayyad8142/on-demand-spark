# Final Android build and signing — Mac

Preparation only. No command below publishes, sends a release report, or changes Mandatory Update. Requires the owner-approved source including `a227f221`, Bun, JDK 21, Android SDK platform 36/build-tools 36.0.0, the **existing** upload key, and the confirmed highest Play versionCode. Do not generate another key. No signed APK/AAB is supplied by this verification.

## 1. Source and version gate
In Google Play Console, inspect App bundle explorer and every track/draft upload for `app.didisnow.worker`. Record the highest uploaded code, not only the currently published production code. There is no Google Play connection available in this workspace. 10.0.10 (110) remains provisional. If the maximum is 110 or greater, stop and obtain approval for a higher source version before packaging.

```bash
bash
set -euo pipefail
cd /absolute/path/to/current-worker-repository
export JAVA_HOME="$(/usr/libexec/java_home -v 21)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
git status --short
git log -1 --oneline
git merge-base --is-ancestor a227f221 HEAD
git merge-base --is-ancestor 67b49e98 HEAD
bun install --frozen-lockfile
printf 'Confirmed highest uploaded Play versionCode (all tracks and drafts): '
read -r HIGHEST_PLAY_CODE
bash scripts/android-release-check.sh "$HIGHEST_PLAY_CODE"
# This guard rejects missing/invalid values and any maximum >= 110.
bun run test --maxWorkers=2
bunx --package @typescript/native-preview tsgo -b --noEmit
bash scripts/check-observation-rules.sh
bash scripts/check-session-rules.sh
bash scripts/check-passbook-rules.sh
bun run android:sync
bun run android:verify-permissions
```
The three native rule scripts require `kotlinc` on PATH. `android:sync` regenerates icons from the existing master, builds production web assets, copies them into Android, and runs the byte-for-byte guard. If source/version changes, repeat the entire test/build/sync sequence and record new hashes.

## 2. Existing signing material
Keep the key outside the repository. Supply the existing local `android/keystore.properties` (ignored) with these four keys: `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. Alternatively use existing `DIDI_KEYSTORE_FILE`, `DIDI_KEYSTORE_PASSWORD`, `DIDI_KEY_ALIAS`, `DIDI_KEY_PASSWORD` environment variables. Never put values in chat, reports, logs or commits.

```bash
chmod 600 android/keystore.properties
git check-ignore android/keystore.properties
# Stop if this file is not ignored. Do not print it.
```

## 3. Full native build and signatures
```bash
cd android
./gradlew --no-daemon --max-workers=2 clean testDebugUnitTest \
  :app:processReleaseMainManifest :app:assembleRelease :app:bundleRelease
cd ..
APK="$PWD/android/app/build/outputs/apk/release/app-release.apk"
AAB="$PWD/android/app/build/outputs/bundle/release/app-release.aab"
test -s "$APK" && test -s "$AAB"
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --verbose --print-certs "$APK"
jarsigner -verify -verbose -certs "$AAB"
keytool -printcert -jarfile "$AAB"
shasum -a 256 "$APK" "$AAB"
```
Require a signed APK, not `app-release-unsigned.apk`; APK verification must pass and AAB output must say `jar verified`. Match signer SHA-256 against the existing Play **upload** certificate. Compare the final merged release manifest with the approved permission set. Do not mistake fixture compilation or web sync for this full native build.

## 4. Install and test
```bash
adb devices
adb install -r "$APK"
adb shell dumpsys package app.didisnow.worker | grep -E 'versionCode=|versionName='
adb shell dumpsys meminfo app.didisnow.worker
```
A Play-installed app can have a different app-signing certificate from the upload-signed APK. On mismatch, use a dedicated test phone; do not uninstall an active worker's app. Complete DEVICE-CHECKLIST.md before any release recommendation becomes READY. Neither artifact is uploaded by these commands.

## Rollback (owner approval required before execution)
- Server: the existing `docs/startup-performance-phase2-2026-12-16/001_rollback.sql` drops only `get_my_active_booking()`. Latest inspection found no dependent objects. New app detects the missing reader and uses its previous authenticated, ownership-filtered reads. No data, dispatch, payout or OTP changes are needed.
- App: retain the previous signed release and source. Phase-1-only baseline is `61e525b9`; pre-performance baseline is `01e65dac`. Do not attempt a Play downgrade using versionCode 110 or lower. Prepare an approved higher-code rollback release using the existing key, then test/build/sync/sign again. Test devices can use the retained earlier artifact as their signing/data constraints permit.
- No Mandatory Update activation, server rollback or Play rollout is authorized by this document.

## Short Play Store release notes
Faster app opening and reopening. Improved recovery on slow or interrupted connections. Training videos now start only after you press Play. Lighter language loading with English, Hindi and Telugu support.
