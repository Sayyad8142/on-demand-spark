# Android 10.0.07 / 107 preparation

- Android `versionName` is `10.0.07` and `versionCode` is `107`; the app configuration matches. These values were already present and were not changed.
- The existing public Admin `get_app_update_decision` remains the update authority. Its existing `_app`, `_platform`, `_build` arguments are unchanged. The actual installed native version and build are additionally sent in Supabase's supported `x-client-info` metadata header; no unsupported RPC argument or duplicate backend was added.
- A real signed-out browser request with version `10.0.07` and build `107` succeeded against the configured Admin service, which echoed installed build `107` and returned `none`. This checks service compatibility, not an installed Android device.
- Booking, payment, login, dispatch, native alerts, OTP and update enforcement behavior were not edited.
- The owner confirmed the highest Google Play upload as `10.0.06` / `106`. Release checks and the release planner passed with that confirmed value: `107 > 106`. Existing safeguards also reject unknown history and any highest uploaded code at or above `107`.
- All 93 focused release/update/installed-version tests passed across six files; the supervised preview build reported OK, and `git diff --check` passed.

## Release blockers

Google Play upload-history confirmation is satisfied by the owner's answer (`106`); it was not independently queried from Play Console. Keep the existing release guard supplied with the confirmed highest code when packaging.

No APK/AAB was packaged, synced, uploaded or published. Production web assets, Android signing/toolchain and physical-device upgrade verification remain required for final packaging through the existing guarded release process.