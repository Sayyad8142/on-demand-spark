#!/usr/bin/env bash
# Isolated unsigned size experiments only. Never edits/syncs the production Android tree.
# DIDI_CANDIDATE_SHRINKING=true enables code/resource shrinking; DIDI_CANDIDATE_COMPRESS_NATIVE=true
# stores native libraries compressed in standalone APKs (smaller download, all architectures kept).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="${DIDI_SIZE_CANDIDATE_DIR:-/tmp/didi-worker-size-candidates}"
case "$OUT" in /tmp/*) ;; *) echo 'FAIL candidate output must remain under /tmp'; exit 1;; esac
: "${ANDROID_HOME:?Set an isolated Android SDK location}"
command -v java >/dev/null && command -v javac >/dev/null || { echo 'FAIL JDK 21 required'; exit 1; }
mkdir -p "$OUT"
export DIDI_SIZE_SOURCE="$ROOT" DIDI_SIZE_OUT="$OUT"
unset DIDI_BANK_REVIEW_BUILD DIDI_KEYSTORE_FILE DIDI_KEYSTORE_PASSWORD DIDI_KEY_ALIAS DIDI_KEY_PASSWORD
python3 - <<'PY'
import os,shutil
from pathlib import Path
root=Path(os.environ['DIDI_SIZE_SOURCE']); out=Path(os.environ['DIDI_SIZE_OUT']).resolve()
if not out.is_relative_to('/tmp') or out==Path('/tmp'): raise SystemExit('FAIL unsafe candidate directory')
stage=out/'source';stage.mkdir(exist_ok=True)
dist=stage/'dist'
if dist.is_symlink():raise SystemExit('FAIL candidate dist must not be a symlink')
if dist.exists():shutil.rmtree(dist)
android=stage/'android'
if android.exists(): shutil.rmtree(android)
shutil.copytree(root/'android',android,ignore=shutil.ignore_patterns('.git','.gradle','build','keystore.properties','local.properties','*.jks','*.keystore'))
for n in ['package.json','capacitor.config.ts']:shutil.copy2(root/n,stage/n)
(stage/'scripts').mkdir(exist_ok=True)
shutil.copy2(root/'scripts/verify-android-permission-bundle.js',stage/'scripts/verify-android-permission-bundle.js')
if not (stage/'node_modules').exists():(stage/'node_modules').symlink_to((root/'node_modules').resolve(),target_is_directory=True)
# No candidate may load production signing files or signing environment variables.
p=android/'app/build.gradle';s=p.read_text();a=s.index('// Release signing comes ONLY');b=s.index('\nandroid {',a)
s=s[:a]+'// Isolated unsigned candidate; production signing is never loaded.\ndef hasReleaseSigning = false\n'+s[b:]
# Insert after the release block so initWith reads the complete release configuration.
end="\n    }\n}\n\nrepositories {"
block="""
        sizeCandidate {
            initWith release
            matchingFallbacks = ['release']
            signingConfig = null
            debuggable false
            minifyEnabled providers.gradleProperty('candidateShrinking').map { it.toBoolean() }.getOrElse(false)
            shrinkResources providers.gradleProperty('candidateShrinking').map { it.toBoolean() }.getOrElse(false)
            setProguardFiles([getDefaultProguardFile('proguard-android.txt'), file('proguard-size-candidate.pro')])
        }
"""
if s.count(end)!=1:raise SystemExit('FAIL ambiguous Android release boundary')
s=s.replace(end,block+"\n    }\n    splits { abi { enable !providers.gradleProperty('candidateBundle').map { it.toBoolean() }.getOrElse(false); reset(); include 'armeabi-v7a', 'arm64-v8a', 'x86', 'x86_64'; universalApk true } }\n    packaging { jniLibs { useLegacyPackaging = providers.gradleProperty('candidateLegacyJni').map { it.toBoolean() }.getOrElse(false) } }\n}\n\nrepositories {")
p.write_text(s)
(android/'app/proguard-size-candidate.pro').write_text('''-dontoptimize
-dontobfuscate
-keepattributes *
-keep class app.didisnow.worker.** { *; }
-keep class com.getcapacitor.** { *; }
-keep class com.capacitorjs.** { *; }
-keep class org.apache.cordova.** { *; }
-keep class com.google.** { *; }
-keep class androidx.work.** { *; }
-keep class androidx.startup.** { *; }
-keepclassmembers class * { @android.webkit.JavascriptInterface <methods>; }
-keepclasseswithmembernames,includedescriptorclasses class * { native <methods>; }
''')
# Preserve all app-owned/dynamically resolved notification, overlay, OCR and icon resources.
(android/'app/src/main/res/raw/keep.xml').write_text('<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@drawable/*,@raw/*,@layout/*,@xml/*,@mipmap/*" />\n')
# Shared node_modules must not receive Gradle build output.
p=android/'build.gradle';p.write_text(p.read_text()+'''\nsubprojects { p ->
    p.layout.buildDirectory.set(rootProject.layout.projectDirectory.dir(".candidate-build/${p.name}"))
}\n''')
(android/'local.properties').write_text('sdk.dir='+os.environ['ANDROID_HOME']+'\n')
PY
# Build with the normal production configuration, never the offline-review mode.
(cd "$ROOT" && bun run build -- --outDir "$OUT/source/dist")
(cd "$OUT/source" && "$ROOT/node_modules/.bin/cap" sync android && node scripts/verify-android-permission-bundle.js)
(cd "$OUT/source/android" && bash ./gradlew --no-daemon --max-workers=2 \
  -Dorg.gradle.jvmargs='-Xmx1536m -XX:MaxMetaspaceSize=512m' \
  "-PcandidateShrinking=${DIDI_CANDIDATE_SHRINKING:-false}" \
  "-PcandidateLegacyJni=${DIDI_CANDIDATE_COMPRESS_NATIVE:-false}" \
  :app:assembleSizeCandidate)
# AAB owns device splits; standalone APK splits must not confuse AGP's shrunk resource selection.
(cd "$OUT/source/android" && bash ./gradlew --no-daemon --max-workers=2 \
  -Dorg.gradle.jvmargs='-Xmx1536m -XX:MaxMetaspaceSize=512m' \
  "-PcandidateShrinking=${DIDI_CANDIDATE_SHRINKING:-false}" -PcandidateBundle=true \
  :app:bundleSizeCandidate)
python3 "$ROOT/scripts/check-android-size-artifacts.py" "$OUT/source/android/.candidate-build/app/outputs" "$OUT/sizes.json"
echo "PASS unsigned isolated packaging experiment: $OUT/sizes.json; physical verification pending"