# Mac signing preparation — no publishing

First confirm server/Panel integration and complete the isolated device checklist. Preserve the existing upload key. Never paste signing credentials into source or a report.

```bash
bun install --frozen-lockfile
bun run test --maxWorkers=2
bun run build
bunx cap sync android
bun run android:verify-permissions
# Replace the number with the confirmed highest versionCode uploaded on EVERY Play track, including drafts.
bash scripts/android-release-check.sh "$HIGHEST_UPLOADED_PLAY_CODE"
# JDK 21 and Android SDK 36 must be installed on the signing Mac.
cd android
./gradlew assembleRelease bundleRelease
```

Use the project's existing signing setup/environment. An unsigned Gradle output is not a release-ready signed APK/AAB. Verify APK with `apksigner verify --verbose` from installed Android build tools and AAB with `jarsigner -verify -verbose -certs`; check the signer matches the existing upload key and the bundle embeds the current synced web assets. Run `cap sync android` on the Mac to regenerate machine-local plugin paths. Do not reuse this sandbox's generated settings paths blindly.

Candidate source metadata is 10.0.10 (110), provisional. If 110 has already been uploaded, stop and obtain an approved new version; do not silently increment it. No Play upload or Mandatory Update activation is authorized.

Suggested short release notes after actual release approval: “Clearer OTP attempts and retry countdowns, support access for locked bookings, and more reliable recovery after network interruptions.”
