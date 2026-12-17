# Final release candidate — signing Mac

No publish/mandatory-update command is included. Run from the current approved source containing this correction, reliability `4d878aff`, performance phases and staged OTP recovery `e9bdbf12`. Do not execute staged SQL as part of a mobile build.

1. Confirm the highest uploaded versionCode across all Play tracks/drafts. 10.0.10 (110) is provisional, not certified until greater than that maximum. Do not invent the maximum.
2. Use the existing upload key outside the repository and the established Mac signing configuration. JDK 21, Android SDK/target 36, existing Capacitor 7 configuration.

```bash
bun install --frozen-lockfile
bun run test --maxWorkers=1
bun run android:release-check -- "$CONFIRMED_HIGHEST_PLAY_CODE"
bash scripts/check-session-rules.sh
bash scripts/check-observation-rules.sh
bash scripts/check-passbook-rules.sh
bun run build
bunx cap sync android
bun run android:verify-permissions
cd android
./gradlew test assembleRelease bundleRelease
```

Do not supply a guessed `CONFIRMED_HIGHEST_PLAY_CODE`. Inspect generated APK/AAB, signing certificate, permissions and asset hashes; run the full physical checklist before release approval. The sandbox prepared web assets are not a signed APK/AAB. Full Gradle/physical FCM/installed-app compatibility must remain pending until exercised.

Release note draft: "Improved active-booking visibility, keeping ongoing work easy to find while upcoming scheduled bookings remain available. Improved recovery after temporary connection interruptions."

Rollback: restore the retained approved earlier source in a newly approved HIGHER versionCode; Play cannot downgrade. Server rollback is separate and approval-gated (`ROLLBACK.sql`), changes no bookings. OTP staged deployment remains independent; do not deploy it accidentally with selection.
