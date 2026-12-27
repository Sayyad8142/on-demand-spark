# Cancellation and acceptance Android build recovery

27 December 2026. Worker application baseline **416bd9d8**, exact Admin snapshot **06eefe4e**. No authentication or application-source changes. No deployment, publication, force update, SMS, customer cancellation or dispatch resumption.

## Completed recovery

- Recovered the successful existing workflow: `docs/booking-acceptance-phase2-2026-12-27/BUILD-TEST-APK.sh`, `.github/workflows/android-apk.yml`, Gradle wrapper and `scripts/android-build-aab.sh`. The earlier review builds used debug signing; they do not establish authorized release signing.
- Restored JDK 21.0.13.1, official Android SDK 36, build-tools 35.0.0 and platform-tools under `/tmp/didi-native-tools`. Gradle 8.11.1 and AGP 8.9.2 remain unchanged.
- Built current production web assets and synchronized Capacitor in a disposable `/tmp/didi-cancellation-native-build` workspace. Shared Android verifier passed, including byte-for-byte dist parity and absence of stale assets. The production-connected assets were not installed, opened on a device or used for any hosted action.
- Confirmed all application/source files in the checked scope are unchanged from 416bd9d8. Current HEAD adds only previous investigation documentation. Existing acceptance correction and cancellation integration are both included.

## Native compilation and tests

**PASS: native Kotlin/Java compilation and 75 tests in 10 selected native suites, zero failures/errors/skips.** Gradle reported BUILD SUCCESSFUL in 2 minutes 37 seconds, 186 tasks executed. Results were read from the generated JUnit XML, not inferred from a compilation exit code. This is not a physical device test.

| Native suite | Passed tests |
|---|---:|
| AlertPresentationRulesTest | 10 |
| AuthoritativeOfferClockTest | 3 |
| CancellationSignalRulesTest | 7 |
| ConfirmedCancellationTest | 6 |
| NativeAccountLifetimeTest | 1 |
| OfferAcceptRulesTest | 5 |
| OfferAcceptanceContractTest | 7 |
| OfferAcceptanceDeadlineTest | 4 |
| OwnOfferPreflightTest | 11 |
| StartOtpAlarmTest | 21 |

The Robolectric activity test exercised the existing cancellation activity and asserted three single-phrase TTS requests; this is not proof of three audible announcements on a phone. Native tests used synthetic/local evidence, not actual FCM or hosted cancellation. Compilation emitted dependency/deprecation warnings but completed successfully; no dependency changes were made. No APK assembly, signing, installation or device tests were performed.

Selected native suites: ConfirmedCancellationTest, CancellationSignalRulesTest, OfferAcceptRulesTest, AuthoritativeOfferClockTest, OfferAcceptanceDeadlineTest, OfferAcceptanceContractTest, OwnOfferPreflightTest, StartOtpAlarmTest, NativeAccountLifetimeTest and AlertPresentationRulesTest.

The existing source includes the red activity, white title, booking ID/time, vibration and three single-phrase TTS announcements, with authenticated immutable cancellation snapshots and account/event deduplication. Audible playback, OEM restrictions and visibility until acknowledgement remain physical-device checks; compilation does not certify them. No completed frontend audit or browser suite was repeated.

## Admin 06eefe4e compatibility

The read-only checkout returned exactly 06eefe4e. Its WORKER-CONTRACT.md declares the cancellation contract unchanged and already adopted by 416bd9d8. Both authenticated RPC signatures, immutable event identifiers, server `started`, object/null responses, seven-day own-list recovery and push aliases match the Worker implementation. No further Worker correction was identified by this contract comparison.

Its INSTALLATION-READINESS.md still says **HOLD installation approval**: privately captured hosted sender/configuration, backup/rollback evidence, relevant full trigger-chain rehearsal and hosted scheduler/auth/configuration verification remain Admin-owned gates. Cancellation sending must remain OFF, recovery inactive and dispatch stopped until separate approval. This source candidate is not evidence of installation.

A fresh targeted read of the connected database returned **zero** public functions named `get_my_booking_cancellation` or `get_my_booking_cancellations`. No production SQL or sender was installed. A distributable test APK must target an approved isolated environment, not this production database.

## APK/signing/version decision

No authorized installable APK is available yet. Existing release keystore configuration and all four DIDI_KEYSTORE inputs are absent. DIDI_RELEASE_REPORT_KEY is also absent, so the Admin-approved release cannot be retrieved through the existing report workflow. No replacement key, debug-certificate substitution or guessed version code is authorized.

Source metadata remains **10.0.16 / 116**, package **app.didisnow.worker**. This is not a new APK version. Earlier 117–119 bank review artifacts are different offline debug variants and must not be presented as this fix. The existing release check correctly refuses an unspecified highest Play version code.

The four existing isolated-stage inputs are absent: DIDI_STAGING_URL, DIDI_STAGING_ANON_KEY, DIDI_STAGING_GOOGLE_SERVICES and DIDI_STAGING_SAFETY_EVIDENCE. The existing `docs/booking-acceptance-phase3-2026-12-27/PREPARE-ISOLATED-TEST.py` refuses these missing inputs and prevents using production as staging.

## Exact owner/operator actions

1. On the original authorized Android release computer or approved CI environment, locate the **existing** release keystore and alias. Do not create a replacement or send the keystore/passwords in chat.
2. In Play Console, open the existing Didi Now Partner app and confirm package `app.didisnow.worker`. Under App integrity/App signing, record the public app-signing and upload certificate SHA-256 values. Inspect Latest releases and bundles and every production/testing/draft track; provide the highest uploaded version code, not only the current public version.
3. With JDK keytool on the signing computer, run `keytool -list -v -keystore /absolute/path/to/existing-keystore -alias EXISTING_ALIAS` and enter the password interactively. Compare its public certificate with the registered upload certificate (or the original app-signing certificate if Play App Signing is not used). Stop on mismatch. An upload-key-signed local APK may not update a Play-signed installation; never uninstall an active worker's app to bypass this.
4. Configure the existing key privately through `DIDI_KEYSTORE_FILE`, `DIDI_KEYSTORE_PASSWORD`, `DIDI_KEY_ALIAS`, `DIDI_KEY_PASSWORD`, or ignored local `android/keystore.properties` with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`. Use an absolute keystore path outside the repository. Supply only public certificate/max-code evidence and confirmation of configuration back to this conversation.
5. Have the Admin staging operator provide the four DIDI_STAGING inputs privately: a distinct HTTPS backend with both cancellation RPCs and matching acceptance contract installed; its publishable key; separate staging Firebase google-services.json registering the same package; verified safety JSON for that exact URL. Provide two synthetic workers/bookings and dedicated phones. Block payments, payouts, customer notifications and real SMS, disable copied jobs, remove production credentials and allow only controlled test FCM. Do not copy production tokens/accounts into staging.
6. On that controlled computer, set Java 21 and SDK 36/build-tools 35; run the existing PREPARE-ISOLATED-TEST.py from the repository. Apply the approved version plan only in the staged source using `node scripts/release-plan.js --highest CONFIRMED_MAX` as a dry run, then `--write` after approving its output. Run the existing release checker with the real maximum. No example maximum is supplied because it must not be guessed.
7. Build/sync the staged source, run the shared verifier and native tests, then `assembleRelease` with the existing verified signing configuration. Inspect APK signature, package/version, endpoint/Firebase isolation and SHA-256 before distribution. An unsigned artifact is not an installable signed test APK. Do not upload to Play or activate updates/dispatch.

## Physical-device matrix — all NOT RUN

adb reports no connected devices. Actual FCM receipt, audible three-time speech, vibration, acknowledgement persistence and 1–2 second delivery have not been measured.

Use two dedicated staging phones with approved synthetic accounts. For each test record synthetic booking/request/generation, immutable cancellation event, server cancellation time, sender outcome/message ID, device receive time, verification completion, display time, three audible utterances and acknowledgement. Record device/OEM/Android/WebView and APK signature/hash; redact JWTs, FCM tokens and private data.

| Scenario | Required physical result |
|---|---|
| Foreground | Verified full-screen red alert; white title, booking ID/time, vibration, exactly three audible announcements; stays visible until acknowledgement. |
| Background / another application | Same verified presentation when Android allows; otherwise prominent cancellation notification and verified screen on app open. |
| Locked screen | Allowed screen/notification path without new full-screen-intent permission; verify actual OEM behavior and acknowledgement. |
| Offline then reconnect | Own-list recovery of the confirmed cancellation without requiring a push; no duplicate screen/speech. |
| Cancellation during Accept | Server cancellation wins presentation; late/unknown Accept never shows an unconfirmed assignment or hides the verified cancellation. |
| Customer / Admin / system; instant / scheduled | Same owned snapshot result and correct scheduled time; active booking/timer/actions clear, history reflects cancellation. |
| Duplicate event / account switch / second worker | No repeated speech for the same event; no alert or authorization for another worker. |
| Valid acceptance alongside cancellation | Separate valid offers still accept/reject correctly; authoritative deadlines and Start/End OTP remain unchanged. |

Installation and signing are external inputs, not reasons to repeat the completed frontend restoration. Authentication, worker identities, scores, earnings, payouts and bank details are unchanged.