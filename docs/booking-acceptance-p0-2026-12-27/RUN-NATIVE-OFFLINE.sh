#!/usr/bin/env bash
# Plain JVM native tests with a loopback HTTP fixture, no device/SMS/live calls.
set -euo pipefail
JARS=${JARS:-/tmp/acceptance-native-tools/jars}
OUT=$(mktemp -d /tmp/didi-accept-native.XXXXXX)
CP="$JARS/json.jar:$JARS/junit.jar:$JARS/hamcrest.jar:$JARS/android.jar"
SRC=android/app/src/main/java/app/didisnow/worker
TEST=android/app/src/test/java/app/didisnow/worker
javac -d "$OUT" -cp "$CP" "$SRC/OfferAcceptRules.java" "$SRC/OfferAcceptanceContract.java" "$SRC/AlertPresentationRules.java" "$TEST/OfferAcceptRulesTest.java" "$TEST/OfferAcceptanceDeadlineTest.java" "$TEST/OfferAcceptanceContractTest.java" "$TEST/AlertPresentationRulesTest.java"
# The same test under plain JVM uses the real JSON jar, not Android stubs.
grep -vE '^import org.junit.runner.RunWith|^import org.robolectric|^@RunWith|^@Config' "$TEST/OwnOfferPreflightTest.kt" > "$OUT/OwnOfferPreflightTest.kt"
kotlinc -cp "$CP:$OUT" "$SRC/OfferV2.kt" "$SRC/OwnOfferPreflight.kt" "$SRC/BookingAcceptText.kt" "$OUT/OwnOfferPreflightTest.kt" -include-runtime -d "$OUT/native.jar"
java -Xmx256m -cp "$CP:$OUT:$OUT/native.jar" org.junit.runner.JUnitCore app.didisnow.worker.OwnOfferPreflightTest app.didisnow.worker.OfferAcceptRulesTest app.didisnow.worker.OfferAcceptanceDeadlineTest app.didisnow.worker.OfferAcceptanceContractTest app.didisnow.worker.AlertPresentationRulesTest
