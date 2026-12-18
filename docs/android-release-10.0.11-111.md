# Android release candidate 10.0.11 (111)

Prepared on 18 December 2026. Source preparation commit: `72babf44`.

## Scope

- Android versionName: `10.0.11`; versionCode: `111`.
- App fallback metadata is aligned with the installed package.
- Existing Admin `get_app_update_decision` request is retained: installed build in `_build`, installed version and build in `x-client-info`.
- No booking, payment, login or dispatch implementation was changed. Synchronized web assets reflect the metadata rebuild.
- No publication, mandatory-update activation, backend deployment or production data changes.

## Verification

- Focused version/update regressions: 105 passed, including `_build: 111` and `didi-now-worker/10.0.11 (android; build=111)` request metadata.
- Full frontend regressions: 214 files / 2,064 tests passed with two workers. An earlier uncapped run had setup timeouts; the capped rerun passed.
- TypeScript check, production build, Capacitor sync and permissions verification passed.
- Native clean release compilation: `testDebugUnitTest assembleRelease bundleRelease`, 638 Gradle tasks, successful.
- Native tests: 22 suites / 163 tests, zero failures, errors or skips.
- APK manifest and AAB manifest confirm build 111; APK confirms version 10.0.11, package `app.didisnow.worker`, minimum SDK 24 and target SDK 36.
- Both archives passed ZIP integrity checks; 109 packaged web files in each match the synchronized Android source byte-for-byte.
- Bundletool validation passed. Both artifacts are unsigned, not install-ready or Play-upload-ready.
- Physical Android and live Admin update-response behavior were not exercised in this release task.

## Artifacts

Delivered in Files as unsigned release candidates:

- `Didi-Now-Partner-10.0.11-111-release-unsigned.apk`, 55,084,731 bytes; SHA-256 `c249950db5673ef9a3b4f0e16a54456fb5676e1edebc7d787ccbd3088d316ac7`.
- `Didi-Now-Partner-10.0.11-111-release-unsigned.aab`, 30,446,193 bytes; SHA-256 `eb4a2906f662de9b06367ad1d9b484688a07f8305077e022c83b6ba763adf68f`.

## Remaining release gates

1. Confirm the highest versionCode ever uploaded in Google Play Console across all tracks and drafts. This environment has no verified Play history. If the maximum is 111 or higher, 111 must not be uploaded; a higher owner-approved code and rebuild are required.
2. Sign with the existing authorized upload key in the owner's signing environment; no release signing key was available here. Never substitute a newly generated key.
3. Complete required physical-device release smoke tests and obtain publication approval.

Status: source and unsigned compilation complete; Play release blocked on history verification, existing-key signing and device checks. The release guard correctly refuses to certify an unconfirmed Play maximum.