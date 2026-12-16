#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
kotlinc android/app/src/main/java/app/didisnow/worker/ObservationRules.kt android/app/src/main/java/app/didisnow/worker/HeartbeatRules.kt android/app/src/main/java/app/didisnow/worker/BackgroundAuthRules.kt scripts/observation-rules-check/ObservationRulesCheck.kt -include-runtime -d "$OUT/check.jar"
java -cp "$OUT/check.jar" ObservationRulesCheckKt
