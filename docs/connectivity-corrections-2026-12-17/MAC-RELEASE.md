# Final candidate commands — do not publish/activate

Use the existing upload key and the owner's Mac/JDK21/AndroidSDK. Confirm Play's highest uploaded versionCode before deciding whether source10.0.10(110) remains valid. No signed APK/AAB has been produced here.

```bash
bun install --frozen-lockfile
bun run test --maxWorkers=1
# Use the repository-supported type checker when installed; do not use tsc.
oj typecheck -b --noEmit
bun run build
bunx cap sync android
bun run android:verify-permissions
bash scripts/check-connectivity-rules.sh
bash scripts/check-session-rules.sh
bash scripts/check-observation-rules.sh
bash scripts/check-ota-rules.sh
bash scripts/check-passbook-rules.sh
cd android
./gradlew --no-daemon --max-workers=2 :app:lintRelease :app:testDebugUnitTest :app:assembleRelease :app:bundleRelease
```

Review merged manifest: no full-screen-intent permission, no new foreground service, new dismissal receiver exported=false, booking notification priority unchanged. Verify copied Android web assets match dist through the shared verifier. Confirm build contains this request plus approved4d878aff/OTP/active-booking changes; do not revert those packages or run their production SQL implicitly.

Complete DEVICE-CHECKLIST.md after coordinated Admin installation with reminders OFF for real workers. Verify client+native device-lease compatibility before enabling v2 registration, then request separate controlled activation approval. Do not upload to Google Play or enable Mandatory Update as part of these commands.

Rollback: keep master OFF; stop only the new scheduler; retain token/activity/evidence ledgers; use targeted Admin recorded baselines; restore previous reviewed signed Worker build if required, respecting version-code/store constraints. Do not delete shared function/config/history or clear every worker token.
