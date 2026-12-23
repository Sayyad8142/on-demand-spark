#!/usr/bin/env bash
# Reproducible isolated debug build; never installs, publishes or uses release signing.
set -euo pipefail
: "${JAVA_HOME:?JDK 21 required}"
: "${ANDROID_HOME:?Android SDK 36 and build-tools 35 required}"
STAGE=$(mktemp -d /tmp/didi-worker-debug.XXXXXX)
rsync -a --exclude='.git' --exclude='.oj-cache' --exclude='node_modules' --exclude='dist' --exclude='.gradle' --exclude='build' --exclude='local.properties' --exclude='keystore.properties' --exclude='*.jks' --exclude='*.keystore' ./ "$STAGE/"
cd "$STAGE"
bun install --frozen-lockfile
bun run build
bunx --no-install cap sync android
node scripts/verify-android-permission-bundle.js
printf 'sdk.dir=%s\n' "$ANDROID_HOME" > android/local.properties
unset DIDI_KEYSTORE_FILE DIDI_KEYSTORE_PASSWORD DIDI_KEY_ALIAS DIDI_KEY_PASSWORD
export GRADLE_USER_HOME="$STAGE/.gradle-home"
cd android
bash ./gradlew --no-daemon --max-workers=2 -Dorg.gradle.jvmargs='-Xmx1536m -XX:MaxMetaspaceSize=512m' :app:assembleDebug :app:testDebugUnitTest
printf 'Debug APK: %s/android/app/build/outputs/apk/debug/app-debug.apk\n' "$STAGE"
