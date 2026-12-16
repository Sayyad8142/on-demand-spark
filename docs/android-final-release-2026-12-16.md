# Final Worker Android release kit — 16 December 2026

Source baseline: `8b227ec9`. This kit adds instructions and an Admin handoff, not application behavior.
The production score migrations are **already completed**. Never run them again during Android packaging.
The Admin OTP migration remains **on hold** until the actual Admin Panel is ready and its restricted emergency
permission has been approved. No Edge deployment or publication is part of these instructions.

## New release checks

- Active Worker TypeScript and native source have no step sensor/plugin, movement timer/uploader or movement
  service. Historical generated database types and retirement tests intentionally retain table/symbol names.
  Two obsolete Home comments mention the removed lifecycle; neither is executable code.
- App manifest has no `ACTIVITY_RECOGNITION`, `FOREGROUND_SERVICE_HEALTH` or movement service. Keep notification,
  overlay, boot, wake-lock and Start OTP media-playback permissions/services unchanged.
- Existing Android asset verifier passed: bundled web assets match local production `dist` byte-for-byte.
  Bundled assets contain none of the removed plugin/service/uploader identifiers.
- Read-only production compatibility check matches the installed score policy `f3fcdfaf14d2b4a2e215764d1838ed8f`,
  movement penalty shield `21d24f7ff617b572000635f3737e46f9` and diagnostic reachability
  `0d832b19c0a33f33a84afd351cfb03e8`. No database writes or score correction were performed.
- Version files agree on **10.0.09 / 109**, package `app.didisnow.worker`, min SDK 24, target/compile SDK 36.
  Release planner/check passed with a synthetic maximum of 108; this is **not** Play Console clearance.
- Final offline suite passed sequentially: **160 files / 1,582 tests**. The initial two-worker run had two
  PostgreSQL setup timeouts; rerunning with one worker passed without changing tests, timeouts or app logic.
  The documented manifest verifier also passed isolated positive/forbidden-service/forbidden-permission fixtures.
- Java, Android SDK, upload keystore and physical phones are unavailable in this sandbox. Native compilation,
  merged manifest, signing and device results must be obtained on the Mac. No signed AAB is included in this kit.

## 1. Prepare the Mac and confirm the Play code

Use the current Worker repository containing `8b227ec9` and this release handoff. Do not reuse an old ZIP or
old Android assets. Install Android Studio, Android SDK platform 36/build tools, JDK 21 and Bun. Keep the
existing Firebase `android/app/google-services.json` and production web environment; do not replace either.
The wrapper pins Gradle 8.11.1 and the project pins AGP 8.9.2; do not upgrade them for this release.

In Play Console, open the app's App bundle explorer and inspect **all tracks and draft uploads**. Record the
highest uploaded versionCode. The last historical confirmation is not sufficient for a new upload.

Open Terminal and start a Bash shell so the commands below use the same syntax:

```bash
bash
set -euo pipefail
cd /absolute/path/to/current-worker-repository
git log -1 --oneline
git merge-base --is-ancestor 8b227ec9 HEAD
export JAVA_HOME="$(/usr/libexec/java_home -v 21)"
export ANDROID_HOME="$HOME/Library/Android/sdk"
export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
java -version
bun install --frozen-lockfile
printf 'Highest uploaded Play versionCode (all tracks/drafts): '
read -r HIGHEST_PLAY_CODE
bun run release:plan -- --highest "$HIGHEST_PLAY_CODE"
```

If the result is `already_prepared`, keep 10.0.09 / 109. If it is `planned`, advance **both** version files using
the existing planner, then review its output. If it reports any other result, stop; do not guess a version name.

```bash
# Run only when the previous result was "planned":
# bun run release:plan -- --highest "$HIGHEST_PLAY_CODE" --write
bun run android:release-check -- "$HIGHEST_PLAY_CODE"
bun run test --maxWorkers=1
bunx tsgo -b --noEmit
bun run build
bunx cap sync android
bun run android:verify-permissions
```

Do not send Publishing Manager reports, change mandatory-update settings or publish as part of this process.

## 2. Configure the existing upload key locally

Create `android/keystore.properties` locally using the **existing Play upload key**, not a new or debug key:

```properties
storeFile=/absolute/path/outside/repository/existing-upload-key.jks
storePassword=<existing password>
keyAlias=<existing upload alias>
keyPassword=<existing key password>
```

These are placeholders, not credentials. Do not paste passwords in chat or commit signing files.

```bash
chmod 600 android/keystore.properties
git check-ignore android/keystore.properties
```

Stop if the file is not ignored. Existing environment-variable signing is also supported via
`DIDI_KEYSTORE_FILE`, `DIDI_KEYSTORE_PASSWORD`, `DIDI_KEY_ALIAS`, `DIDI_KEY_PASSWORD`.

## 3. Compile, test and generate the signed AAB

```bash
cd android
./gradlew clean testDebugUnitTest :app:processReleaseMainManifest :app:bundleRelease
cd ..
AAB="$PWD/android/app/build/outputs/bundle/release/app-release.aab"
test -s "$AAB"
jarsigner -verify -verbose -certs "$AAB"
keytool -printcert -jarfile "$AAB"
shasum -a 256 "$AAB"
```

Require `jar verified` and compare the signer SHA-256 with the **upload certificate** shown in Play Console
App integrity, not Google's app-signing certificate. An unsigned bundle can be produced when the key is
missing; Gradle success alone is not proof of signing. Record Gradle results, certificate and AAB checksum.

## 4. Verify the final merged manifest inside the AAB

Use a locally downloaded official Google bundletool JAR and its actual path:

```bash
export BUNDLETOOL_JAR=/absolute/path/to/bundletool-all.jar
java -jar "$BUNDLETOOL_JAR" validate --bundle="$AAB"
java -jar "$BUNDLETOOL_JAR" dump manifest --bundle="$AAB" --module=base > /tmp/didi-final-manifest.xml
python3 - <<'PY'
import re
import xml.etree.ElementTree as ET
from pathlib import Path
a = '{http://schemas.android.com/apk/res/android}'
root = ET.parse('/tmp/didi-final-manifest.xml').getroot()
gradle = Path('android/app/build.gradle').read_text()
assert root.get('package') == 'app.didisnow.worker'
assert root.get(a+'versionCode') == re.search(r'versionCode\s+(\d+)', gradle)[1]
assert root.get(a+'versionName') == re.search(r'versionName\s+"([^"]+)"', gradle)[1]
assert root.find('uses-sdk').get(a+'targetSdkVersion') == '36'
permissions = {e.get(a+'name') for e in root if e.tag.startswith('uses-permission')}
for forbidden in ('ACTIVITY_RECOGNITION', 'FOREGROUND_SERVICE_HEALTH', 'USE_FULL_SCREEN_INTENT'):
    assert 'android.permission.'+forbidden not in permissions, forbidden
services = {e.get(a+'name', '') for e in root.findall('./application/service')}
assert not any('Movement' in s or 'StepCounter' in s for s in services), services
for preserved in ('StartOtpAlarmService', 'MyFirebaseService', 'BookingOverlayService'):
    assert any(s.endswith('.'+preserved) for s in services), preserved
print('PASS: expected package/version/target, no movement permissions/services, booking/OTP services retained')
PY
```

Keep `/tmp/didi-final-manifest.xml` with release evidence outside the repository. Raw source manifest includes
a `tools:node="remove"` full-screen permission instruction; only the **merged AAB manifest** proves removal.
Keep the existing mediaPlayback service declaration and supply Play's required foreground-service declaration
and demonstration for the actual Start OTP alarm behavior; removal of step tracking does not remove this obligation.

## 5. Physical-device release gate

Install this build using Android Studio or locally generated bundletool APKs. If using bundletool, sign the APK
set with the same existing key via local password files, never passwords in command history. For an upgrade
from a Play-installed app, use your manually uploaded **internal-test** release: the Play app-signing certificate
may differ from your local upload certificate. Do not uninstall first when testing upgrade/session persistence.

On physical Android phones (including Android 13 notification permission and Android 15/16 edge-to-edge/service
behavior), record build/device/OS and each outcome:

| Scenario | Required result |
|---|---|
| Upgrade and sign-in | Correct installed version; session/language persist; no activity-recognition prompt |
| Manual availability and slots | ON/OFF and saved slots remain worker-controlled; heartbeat age alone never switches OFF |
| Booking acceptance | One authoritative acceptance; losing/expired offers close safely; reconnect does not duplicate it |
| Start OTP | Required bookings need real verified Start; incorrect code cannot start; alarms stop on confirmed start |
| End OTP | Required Start enforced; incorrect End refused; completion once; duplicate retry does not complete again |
| Notifications/optional overlay | Foreground, background, locked screen and ordinary process death deliver/present correctly |
| Reassignment/cancellation | Server-confirmed state governs active work and alert/alarm release |
| Heartbeat | Authenticated own-worker updates survive resume/reconnect; no movement uploads or movement service |
| Earnings/commission | Existing authoritative displays unchanged; no locally invented totals |
| Simulated payout notices | Existing Admin-format fixtures open Payout History once in foreground/background/cold start |

Use isolated/non-paying test bookings and simulated payment fixtures only. Never initiate Cashfree registration,
real transfers, a production payout retry or a paid production completion to test this release. If an isolated
environment cannot be supplied, mark completion/payment scenarios pending instead of testing on live paid jobs.
Force-stop is different from ordinary process death: Android may block FCM until the app is reopened.

## Remaining release-critical gates

1. Integrate the Admin handoff in the actual separate Admin project. Existing snapshot `7fd5e01f` still uses
   movement UI/subscriptions. A read-only snapshot cannot be changed here; no disposable-copy retesting was done.
2. Its current role enum has `admin`, `worker`, `customer`, not a verified owner/super-admin tier. The existing
   staged emergency migration allows all Admins, so it is **not deployable** under the owner's newer restriction.
   Prepare a narrow server-enforced permission in the Admin project, obtain approval, and coordinate its approved
   OTP migration with the ready Admin release. Do not execute the old broad-Admin migration.
3. Confirm highest uploaded Play code; then obtain successful native build/unit tests, merged AAB manifest,
   upload-key signing evidence and physical-device results above. Worker release is not certified until these pass.

No publishing, payment change, Edge deployment or repeated score migration is authorized by this kit.