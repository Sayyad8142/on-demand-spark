# Worker Android release candidate 10.0.09 (109)

Base: `cb0ed929`. Only version metadata and release documentation change; no payout, booking, OTP or backend behavior changes. Both `android/app/build.gradle` and `src/config/version.ts` move from 10.0.08 / 108 to 10.0.09 / 109, retaining the existing two-digit patch naming convention.

109 is a **candidate**, not a verified available Play code. Before packaging, inspect every Play Console track and draft upload and record the highest uploaded versionCode. If it is 109 or greater, use the existing release planner below to advance both files together. Do not report a guessed store maximum or send an Admin release report without actual evidence.

## Mac prerequisites

- JDK 21, Android Studio/SDK with Android platform 36, Bun and the project's existing Firebase configuration.
- The existing Play upload keystore and its passwords/alias. Do not create a replacement key, commit signing material, or share passwords in chat.
- Current source containing cb0ed929 and this version bump. Existing Admin security/deployment gates remain separate; packaging does not prove their completion.

## Checks completed here

- 39 focused tests passed: release planner (20), installed-version loading (4), payout success handling (12), simulated Admin payload routing (3).
- Automatic type/build validation reported `build OK`; production Vite build passed.
- Capacitor Android sync and `android:verify-permissions` passed with current 10.0.09 assets.
- Baseline cb0ed929 is preserved; release shell scripts pass Bash syntax checks.
- JDK, configured Android SDK, signing material and physical device are unavailable here. Native Gradle tests/build and signed-AAB verification remain pending. The latest all-track Play maximum has not been supplied, so store-code clearance remains pending.

## Generate the signed AAB

Run from the repository root. Replace the first path and supply the actual highest Play code when prompted:

```bash
cd /path/to/worker-app
export JAVA_HOME="$(/usr/libexec/java_home -v 21)"
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
java -version
bun install --frozen-lockfile

printf 'Highest uploaded Play versionCode across all tracks and drafts: '
read -r HIGHEST_PLAY_CODE
bun run release:plan -- --highest "$HIGHEST_PLAY_CODE"
# Only if the planner says "planned", advance both version files:
# bun run release:plan -- --highest "$HIGHEST_PLAY_CODE" --write
bun run android:release-check -- "$HIGHEST_PLAY_CODE"

bun run test --maxWorkers=2
bunx tsgo -b --noEmit
bun run build
bunx cap sync android
bun run android:verify-permissions
```

Configure `android/keystore.properties` locally (it is ignored by Git):

```properties
storeFile=/absolute/path/outside/repository/existing-upload-key.jks
storePassword=<existing keystore password>
keyAlias=<existing upload alias>
keyPassword=<existing key password>
```

The values above are placeholders, not credentials. Restrict this file to your own account (`chmod 600 android/keystore.properties`). Signing can alternatively use the existing `DIDI_KEYSTORE_FILE`, `DIDI_KEYSTORE_PASSWORD`, `DIDI_KEY_ALIAS`, `DIDI_KEY_PASSWORD` environment variables. No signing material should be committed.

```bash
cd android
./gradlew testDebugUnitTest :app:processReleaseMainManifest bundleRelease
cd ..
AAB=android/app/build/outputs/bundle/release/app-release.aab
test -s "$AAB"
jarsigner -verify -verbose -certs "$AAB"
keytool -printcert -jarfile "$AAB"
shasum -a 256 "$AAB"
```

Require `jar verified` and compare the signer's SHA-256 fingerprint with **the upload certificate** in Play Console App integrity (not the Play app-signing certificate). Gradle can succeed with an unsigned bundle when signing configuration is absent; a successful `bundleRelease` alone is insufficient.

With Google's bundletool JAR downloaded locally, use its actual path:

```bash
export BUNDLETOOL_JAR=/absolute/path/to/bundletool-all.jar
java -jar "$BUNDLETOOL_JAR" validate --bundle="$AAB"
java -jar "$BUNDLETOOL_JAR" dump manifest --bundle="$AAB" --module=base > /tmp/didi-worker-release-manifest.xml
grep -E 'package=|versionCode=|versionName=|targetSdkVersion=' /tmp/didi-worker-release-manifest.xml
if grep -q 'android.permission.USE_FULL_SCREEN_INTENT' /tmp/didi-worker-release-manifest.xml; then
  echo 'STOP: full-screen intent permission present'
  exit 1
fi
```

Confirm package `app.didisnow.worker`, expected version 10.0.09 / 109 (or the higher pair produced by the planner) and target SDK 36. Keep the checksum and certificate output as release evidence. The final file for your manual upload is `android/app/build/outputs/bundle/release/app-release.aab`.

## Real-device gate before production upload

Use simulated Admin-format payout notifications, never a real payment: foreground, background and closed-app taps must open Payout History directly once; confirm amount/date/time, en/hi/te and duplicate suppression. Also check normal booking notifications and optional overlays, Start OTP alarms, cancellation/reassignment verification, offline/reconnect, sign-out/account switch and app update handling on supported Android versions. Force-stopped apps may not receive FCM until reopened; do not equate force-stop with an ordinary closed process.

No signed AAB, native Gradle result, certificate verification or physical-device result is claimed from the sandbox without JDK/SDK/signing/device evidence. Nothing is uploaded, published, deployed or migrated by these instructions.