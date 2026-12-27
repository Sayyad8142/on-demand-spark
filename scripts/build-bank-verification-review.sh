#!/usr/bin/env bash
# Mock-only review; no changes to the production Android project or release keys.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$PWD"
OUT="${DIDI_BANK_REVIEW_DIR:-/tmp/didi-bank-verification-review}"
case "$OUT" in /tmp/*) ;; *) echo 'FAIL review build must remain under /tmp'; exit 1;; esac
: "${ANDROID_HOME:?Set Android SDK location}"
mkdir -p "$OUT"
export DIDI_BANK_REVIEW_BUILD=offline
export DIDI_REVIEW_SOURCE="$ROOT" DIDI_REVIEW_OUT="$OUT"
python3 - <<'PY'
import os,shutil
from pathlib import Path
root=Path(os.environ['DIDI_REVIEW_SOURCE']); out=Path(os.environ['DIDI_REVIEW_OUT'])
if (out/'android').exists(): shutil.rmtree(out/'android')
shutil.copytree(root/'android',out/'android',ignore=shutil.ignore_patterns('.git','build','.gradle','google-services.json','keystore.properties','*.jks','*.keystore','local.properties'))
shutil.rmtree(out/'android/app/src/main/assets/public',ignore_errors=True)
for name in ['package.json','capacitor.config.ts']: shutil.copy2(root/name,out/name)
(out/'scripts').mkdir(exist_ok=True);shutil.copy2(root/'scripts/verify-android-permission-bundle.js',out/'scripts/verify-android-permission-bundle.js')
if not (out/'node_modules').exists(): (out/'node_modules').symlink_to(root/'node_modules',target_is_directory=True)
p=out/'android/app/build.gradle';s=p.read_text().replace('versionCode 116','versionCode 118').replace('versionName "10.0.16"','versionName "10.0.18-bank-review"');p.write_text(s)
p=out/'android/app/src/main/AndroidManifest.xml';s=p.read_text().replace('<uses-permission android:name="android.permission.INTERNET" />','<uses-permission android:name="android.permission.INTERNET" tools:node="remove" />');s=s.replace('<application','<application',1).replace('android:name=".FreshWorkerApplication"','android:name=".FreshWorkerApplication"');
# Remove Firebase auto-init from the merged manifest and disable background entry points.
s=s.replace('<!-- Firebase Messaging Service -->','<provider android:name="com.google.firebase.provider.FirebaseInitProvider" android:authorities="${applicationId}.firebaseinitprovider" tools:node="remove" />\n        <!-- Firebase Messaging Service -->')
s=s.replace('android:name=".MyFirebaseService"','android:name=".MyFirebaseService" android:enabled="false"').replace('android:name=".BootReceiver"\n            android:enabled="true"','android:name=".BootReceiver"\n            android:enabled="false"');p.write_text(s)
# Offline review must not enqueue heartbeats/ACKs from a previously installed worker account.
p=out/'android/app/src/main/java/app/didisnow/worker/MainActivity.kt';s=p.read_text();s=s.replace('HeartbeatWorker.schedule(this)','// offline review: heartbeat disabled').replace('BackendSync.sendHeartbeatAsync(this, "open")','// offline review: heartbeat disabled').replace('AckRetryWorker.flushOpportunistic(this, "open")','// offline review: ack disabled');s=s.replace('try { BackendSync.sendHeartbeatAsync(this, "foreground") } catch (_: Exception) {}','// offline review: heartbeat disabled').replace('try { AckRetryWorker.flushOpportunistic(this, "resume") } catch (_: Exception) {}','// offline review: ack disabled');p.write_text(s)
(out/'android/local.properties').write_text('sdk.dir='+os.environ['ANDROID_HOME']+'\n')
PY
bun run build -- --mode bank-verification-review --outDir "$OUT/dist"
# Embed official downloaded logos in this offline review only; production uses asset pointers.
mkdir -p "$OUT/logos"
for app in phonepe gpay paytm; do
  lovable-assets get --file "$ROOT/src/assets/bank-apps/$app.asset.json" --output "$OUT/logos/$app.svg" --overwrite
done
python3 - <<'PYLOGOS'
import os,json,base64
from pathlib import Path
root=Path(os.environ['DIDI_REVIEW_SOURCE']);out=Path(os.environ['DIDI_REVIEW_OUT'])
for app in ['phonepe','gpay','paytm']:
    pointer=json.loads((root/f'src/assets/bank-apps/{app}.asset.json').read_text())
    data='data:image/svg+xml;base64,'+base64.b64encode((out/f'logos/{app}.svg').read_bytes()).decode()
    for js in (out/'dist/assets').glob('*.js'):
        text=js.read_text()
        if pointer['url'] in text: js.write_text(text.replace(pointer['url'],data))
PYLOGOS
(cd "$OUT" && "$ROOT/node_modules/.bin/cap" sync android && node scripts/verify-android-permission-bundle.js)
(cd "$OUT/android" && ./gradlew --no-daemon --max-workers=2 -Dorg.gradle.jvmargs='-Xmx1536m -XX:MaxMetaspaceSize=512m' assembleDebug)
APK="$OUT/android/app/build/outputs/apk/debug/app-debug.apk"
"$ANDROID_HOME/build-tools/35.0.0/aapt" dump badging "$APK" > "$OUT/APK-IDENTITY.txt"
"$ANDROID_HOME/build-tools/35.0.0/apksigner" verify --print-certs "$APK" > "$OUT/APK-SIGNATURE.txt"
if grep -q "uses-permission: name='android.permission.INTERNET'" "$OUT/APK-IDENTITY.txt"; then echo 'FAIL review APK has network permission'; exit 1; fi
grep "package: name='app.didisnow.worker' versionCode='118' versionName='10.0.18-bank-review'" "$OUT/APK-IDENTITY.txt"
sha256sum "$APK" > "$OUT/APK-SHA256.txt"
echo "PASS offline mock-only APK: $APK (not a signing-compatible production update)"
