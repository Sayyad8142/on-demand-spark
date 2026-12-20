#!/usr/bin/env bash
# Rehearsal only. Never edits the production Android tree or installs/publishes.
set -euo pipefail
ROOT="$(pwd)"
STAGE="${SMART_STAGE:-/tmp/smart-payout-android}"
SDK="${ANDROID_HOME:?Set ANDROID_HOME to an installed Android SDK}"
if [ -e "$STAGE/android" ]; then echo "Use a fresh SMART_STAGE; never merge into an existing Android tree." >&2; exit 1; fi
mkdir -p "$STAGE"
cp -R android "$STAGE/android"
cp -R scripts "$STAGE/scripts"
mkdir -p "$STAGE/docs"
cp -R docs/smart-payout-2-candidate "$STAGE/docs/"
cp package.json capacitor.config.ts "$STAGE/"
ln -s "$ROOT/node_modules" "$STAGE/node_modules"
cp -R /tmp/smart-payout-build "$STAGE/dist"
python3 - "$STAGE" <<'PY'
from pathlib import Path
import sys
import xml.etree.ElementTree as ET
p=Path(sys.argv[1]); build=p/'android/app/build.gradle'
s=build.read_text().replace('applicationId "app.didisnow.worker"','applicationId "app.didisnow.worker.smartpayoutcandidate"')
s=s.replace("'scripts/verify-android-permission-bundle.js'","'docs/smart-payout-2-candidate/verify-candidate-bundle.js'")
start=s.index('try {\n    def servicesJSON')
s=s[:start]+'// Candidate only: Firebase provider configuration is deliberately absent.\n'
build.write_text(s)
(p/'android/app/google-services.json').unlink(missing_ok=True)
strings=p/'android/app/src/main/res/values/strings.xml'
strings.write_text(strings.read_text().replace('Didi Now Partner','Didi Payout Preview').replace('<string name="custom_url_scheme">didinow</string>','<string name="custom_url_scheme">didipayoutpreview</string>'))
manifest=p/'android/app/src/main/AndroidManifest.xml'
a='{http://schemas.android.com/apk/res/android}'
t='{http://schemas.android.com/tools}'
ET.register_namespace('android','http://schemas.android.com/apk/res/android');ET.register_namespace('tools','http://schemas.android.com/tools')
r=ET.fromstring(manifest.read_text()); app=r.find('application')
app.set(a+'allowBackup','false')
for node in list(app):
 if node.tag in ['service','receiver']:
  node.set(a+'enabled','false')
 if node.tag=='activity' and node.get(a+'name')=='.MainActivity':
  for f in list(node.findall('intent-filter')):
   if any(x.get(a+'name')=='android.intent.action.VIEW' for x in f.findall('action')): node.remove(f)
ET.SubElement(app,'provider',{a+'name':'com.google.firebase.provider.FirebaseInitProvider',a+'authorities':'${applicationId}.firebaseinitprovider',t+'node':'remove'})
manifest.write_text(ET.tostring(r,encoding='unicode'))
# Keep the production native implementation intact; only this staging copy skips heartbeat/OTA.
m=p/'android/app/src/main/java/app/didisnow/worker/MainActivity.kt'
s=m.read_text().replace('handleOtaBootHealth()','if (BuildConfig.APPLICATION_ID == "app.didisnow.worker") handleOtaBootHealth()',1)
s=s.replace('HeartbeatWorker.schedule(this)','if (BuildConfig.APPLICATION_ID == "app.didisnow.worker") HeartbeatWorker.schedule(this)')
s=s.replace('BackendSync.sendHeartbeatAsync(this, "open")','if (BuildConfig.APPLICATION_ID == "app.didisnow.worker") BackendSync.sendHeartbeatAsync(this, "open")')
s=s.replace('BackendSync.sendHeartbeatAsync(this, "foreground")','if (BuildConfig.APPLICATION_ID == "app.didisnow.worker") BackendSync.sendHeartbeatAsync(this, "foreground")')
s=s.replace('AckRetryWorker.flushOpportunistic(this, "open")','if (BuildConfig.APPLICATION_ID == "app.didisnow.worker") AckRetryWorker.flushOpportunistic(this, "open")')
s=s.replace('AckRetryWorker.flushOpportunistic(this, "resume")','if (BuildConfig.APPLICATION_ID == "app.didisnow.worker") AckRetryWorker.flushOpportunistic(this, "resume")')
# Install only the explicitly local synthetic focus harness in this staging copy.
s=s.replace('registerPlugin(PassbookScannerPlugin::class.java)', 'registerPlugin(PassbookScannerPlugin::class.java)\n        registerPlugin(SmartPayoutSyntheticAlertPlugin::class.java)')
from shutil import copy2
copy2(p/'docs/smart-payout-2-candidate/phase4/native/SmartPayoutSyntheticAlertPlugin.java', m.parent/'SmartPayoutSyntheticAlertPlugin.java')
m.write_text(s)
PY
cd "$STAGE"
rm -rf android/app/src/main/assets/public
bunx cap sync android
node docs/smart-payout-2-candidate/verify-candidate-bundle.js
cd android
printf 'sdk.dir=%s\n' "$SDK" > local.properties
chmod +x gradlew
./gradlew --no-daemon --max-workers=2 -Dorg.gradle.jvmargs='-Xmx1536m -XX:MaxMetaspaceSize=512m' testDebugUnitTest assembleDebug
