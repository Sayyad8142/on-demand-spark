#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
javac -d "$OUT" android/app/src/main/java/app/didisnow/worker/ReconnectReminderRules.java android/app/src/main/java/app/didisnow/worker/NativeAccountLifetime.java scripts/connectivity-rules-check/ReconnectCheck.java
java -Xmx128m -cp "$OUT" ReconnectCheck
