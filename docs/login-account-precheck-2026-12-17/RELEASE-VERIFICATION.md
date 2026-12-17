# Worker login — final release verification

Date: 17 December 2026  
Base: `26d96e46637a01a7828c49ff2f6bffccd22b58fe`

## Decision: NO-GO for Google Play release

The registered-worker login repair is working with the installed production functions. Real OTP authentication, Home navigation, the authenticated own-session recheck and the legacy verified-phone check are confirmed. Final Android compilation and synchronization passed.

Release remains blocked on physical-device SMS-autofill confirmation, isolated real account switching/logout, an older installed build, the highest Google Play versionCode across every track/draft, and signing with the existing upload key.

## Confirmed live results

| Check | Evidence |
| --- | --- |
| Real registered-worker OTP | The reported account's Auth `last_sign_in_at` is `2026-12-17 20:28:51 UTC`; the number remains masked in delivered evidence. |
| Home navigation | The signed-in live preview responded from `/home`. Published-app page analytics do not include native/editor activity, so their empty result was not used as evidence. |
| Own-session eligibility | A real signed-in call returned `{contract_version:1,status:"eligible"}` with no error. No token or session credential was read or recorded. |
| Legacy verified-phone compatibility | The existing authenticated `worker_phone_exists` call returned `true` for the same account with no error. Its server contract was not replaced. |
| Installed native app after login | The worker row recorded a verified foreground app open and heartbeat at `20:34:44 UTC`, reporting app version `10.0.10`. Device manufacturer/platform fields were empty, so this is not presented as a physical-model or SMS-autofill certification. |
| Duplicate prevention | One Auth user, one live worker row and one distinct account link exist for the reported normalized phone. There are 51 live workers and zero duplicate normalized live-phone groups. |
| Offline initial attempt | Simulated connection loss produced one inline “Unable to check your account. Please try again.” message with Retry and zero OTP requests. |
| Initial recovery | Retry used the real live eligibility function, received HTTP 200 eligible and opened Verify OTP. OTP transport was intercepted, so no additional real SMS was sent. |
| Offline resend and recovery | Simulated resend failure sent zero additional OTP and remained retryable. Retry repeated the real eligible check, recovered and restarted the 30-second timer. |
| Earlier real SMS evidence | Initial send and resend returned HTTP 200, incorrect OTP was refused, and live unregistered/restricted accounts generated zero OTP attempts. English, Hindi and Telugu handoffs passed previously against the live backend. |

The recovery browser test combined real eligibility calls with simulated network failures and intercepted OTP responses. It did not send another real SMS and is not described as real-SMS verification.

## Android build, synchronization and signing

- Production web build and Capacitor synchronization passed.
- Android permission/bundle verification passed.
- **108/108** production files are byte-identical in the Android bundle; the only two additional files are the expected Capacitor bridge files.
- Native JVM/Robolectric result: **20 suites / 156 tests passed; 0 failures, 0 errors, 0 skipped**. Four new tests cover six-digit SMS parsing boundaries.
- `assembleRelease` and `bundleRelease` completed successfully with Java 21 and Android SDK 36.
- APK metadata: package `app.didisnow.worker`, versionName `10.0.10`, versionCode `110`, target/compile SDK 36.
- The APK and AAB were explicitly checked as **unsigned**. No signing key or `DIDI_KEYSTORE_*` configuration is available in this environment.
- Inspected unsigned-artifact SHA-256 values:
  - APK: `ec002b9a4da2aaa7ccb9d998de3def75b1119a7d60536bc2b105e1acef2ac85f`
  - AAB: `d9ce116925cf26e51e9c5b0b976e7494a9d2cddcd1f33307e28907058952e540`
- The release guard and planner correctly refused to grant Play clearance without the highest uploaded versionCode. Source build 110 remains provisional; no store maximum was guessed.

The generated packages were inspected locally and are not represented as signed or uploaded releases.

## SMS privacy correction

The native SMS review found that the full incoming SMS was written to Android logs and forwarded to the web layer. That content includes the login secret. The native receiver now records only a generic receipt event and forwards only the extracted six-digit code. Parsing behavior is unchanged and covered by four new native tests. Static source inspection confirms the full-message log and forwarding were removed.

This source correction requires a newly signed Android binary before installed phones receive it. Physical SMS Retriever delivery/autofill remains unverified.

## Account switching, logout and installed versions

Existing automated isolation tests cover account-scoped cleanup, obsolete request cancellation and native-token protection. A real two-account switch/logout was not performed because doing so through the normal worker flow changes that worker's availability and notification registration. Use isolated authorized test workers for the remaining device check.

The additive login functions and unchanged legacy verified-phone response preserve the server contract used by older versions. The live `10.0.10` native app opened after login, but no older installed APK was available for a physical compatibility run. Server/source compatibility is not presented as an older-device pass.

## Final checks

The final complete frontend regression passed: **210 test files / 1,957 tests**, exit code 0, completed at approximately 20:41 UTC. Native checks passed **20 suites / 156 tests**. Type checks, production build and Android synchronization passed. The latest automatic platform build entries report `build OK`; there are no preview runtime errors.

The source, SMS privacy correction and synchronized Android assets are committed at `e2d4742af92a94ed3b13ff6161e615d4e3ca2cad`. This final regression-result update is a documentation-only follow-up; its commit is recorded in the delivered report.

## Remaining release gates

1. On a physical Android phone, confirm whether the real six-digit SMS fills automatically; also check manual entry and resend.
2. With isolated authorized test workers, exercise logout and switching between two accounts without restoring the previous identity or native token.
3. Install at least one older supported Worker App build and repeat registered login against the unchanged legacy contract.
4. Supply Google Play's highest uploaded versionCode across all tracks and drafts. Keep 110 only if that maximum is below 110.
5. Build and sign on the owner's release environment using the existing upload key; verify the signer before any upload.

No additional SQL, worker-record repair/relinking, Auth configuration change, app publication, Mandatory Update activation or Play upload occurred in this continuation.
