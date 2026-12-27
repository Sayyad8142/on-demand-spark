# P0 acceptance — final build inputs and integration result

27 December 2026. Worker application source remains `ecebcdc7`, previously verified at `64b16e23`. This request changes documentation only. **No new APK/AAB built. Production release: BLOCKED.**

## 1. Admin 99cd586d integration result

The read-only Dashboard checkout identifies revision **99cd586d**. Reviewed its `docs/acceptance-phase3-20261227/` consolidated SQL, Worker coordination, final release certification, sender, dispatcher and no-ACK quarantine path against the corrected Worker source.

| Item | Result and remaining action |
|---|---|
| One consolidated acceptance SQL | Source-compatible. Forward SHA-256 `2f942d38d67031d11260dd0b3591fba44ab84a6ee57b7f2877ed69c96a778ecb`; rollback `0aa8da893d3452849822c4ebbc48bafc85c887ffd75af2f80c2bf94155044b32`. Same package as the earlier Admin candidate; no Worker SQL installed or copied into deployment paths. |
| Exact generation and deadline | Worker checks the authenticated exact booking/request, numeric generation, open offer, pending/unassigned booking and scheduled opening before actionable display. It reads the stored deadline, not the push's invented expiry. |
| Configured ordinary duration of 60 seconds | Compatible: this is Admin's new-offer creation rule, not another 60 seconds granted by the phone. Worker consumes the authoritative deadline using HTTPS server time and monotonic elapsed time. No Worker TTL setting needs changing. |
| Firebase sender correction | Compatible aliases: booking_id/bookingId, booking_request_id/bookingRequestId/offer_id, numeric offer_generation and absolute expiry. Sender emits server timestamps and caps TTL to remaining offer/search lifetime; Worker still independently validates. Admin's PEM parsing correction stays Admin-owned. |
| Committed-offer-only notification | Main dispatcher uses only rows returned from successful upsert; failed/no-op inserts do not authorize sending an old conflicting row. Worker independently checks the exact row before display. |
| Unknown delivery quarantine | Sender marks uncertain outcomes `PROVIDER_OUTCOME_UNKNOWN`; no-ACK excludes them rather than blindly resending. Worker does not convert provider uncertainty into success/failure, extend expiry or initiate sender retries. |
| Acceptance and recovery | Existing legacy and V2 signatures retained. V2 sends exact booking/request/generation. `ACCEPTED` / `ALREADY_ACCEPTED` with confirmed success remain compatible; refusal codes map to the existing accurate messages, and unknown acceptance results can recover a verified own active assignment. No V2-refusal fallback added. |

**Important correction to Admin's handoff:** its Worker FAIL cites the older checkout `394cf5dc` and Phase 2 APK 116. It does not assess Worker `ecebcdc7`. The cited nonzero-expiry bypass and wall-clock countdown are already corrected in your latest source. Admin should update its certification reference to `ecebcdc7` / evidence `64b16e23`; this is not a request to redevelop those fixes.

Source compatibility is not hosted integration certification. Admin still reports missing current hosted source/rollback exports, fresh sealed restore/full-trigger-chain proof, unresolved certification of the separate reassignment path, and physical old/new client verification. Admin must clear these before coordinated production approval. Browser-only actionable use also needs readable trustworthy server time; Android uses its native HTTPS-Date bridge without widening permissions.

## 2. Google Play and original signing — owner steps

1. Open **https://play.google.com/console** in a private browser session. Sign in with the Google account that owns the published app, or an account invited by that developer-account owner with app access. Use the account/developer selector to choose the existing owning developer account. If the app is absent, ask that owner to grant access; do not create another app/account to replace it.
2. In **All apps**, locate **Didi Now Partner**. Verify the package is **app.didisnow.worker** before proceeding. A similar title is not sufficient. Record the developer-account name/ID shown; share only non-secret evidence.
3. Open **Test and release → Setup → App signing**. Depending on Console layout this is reached through **App integrity → App signing**. Inspect the existing Play App Signing status without enrolling, resetting or upgrading a key. Record whether Google manages the app signing key.
4. Copy the public **SHA-256** and **SHA-1** values from **App signing key certificate** and **Upload key certificate**. If key upgrades show multiple app-signing certificates, capture all of them and their applicable Android versions. Public certificate downloads/fingerprints may be shared; private keys/passwords must not be shared in chat.
5. Open **Test and release → Latest releases and bundles** (formerly App bundle explorer). Inspect the uploaded versions, not just the current production release. Also inspect production, open, closed and internal testing and draft releases. Record the highest uploaded version code with a redacted screenshot/list, including inactive uploads. Report internal-app-sharing artifacts separately if used. Do not assume 111 or 116 is the maximum.
6. Locate the **existing** release keystore on the original release computer, Android Studio signing setup, approved encrypted backup or CI secret store. Look for the keystore path and alias in that environment, never by copying secrets into the repository. This repository's signing entry point is `android/app/build.gradle`, which reads ignored `android/keystore.properties` or `DIDI_KEYSTORE_FILE`, `DIDI_KEYSTORE_PASSWORD`, `DIDI_KEY_ALIAS`, `DIDI_KEY_PASSWORD`. The GitHub Android workflow contains no release-key injection; it produces a debug APK and unsigned AAB and is not proof of original release signing.
7. On the controlled signing computer, inspect the existing certificate without exporting its private key. With JDK keytool, run `keytool -list -v -keystore /absolute/path/to/existing-keystore -alias EXISTING_ALIAS`; enter the password interactively, not in the command. Compare its SHA-256 with the registered **upload** certificate if Play App Signing is enabled. Without Play App Signing, verify the original app-signing certificate and installed-app compatibility instead. If fingerprints differ, stop.
8. Configure the existing keystore using the four environment variables above via the approved local/CI secret store. Alternatively create the ignored local `android/keystore.properties` with `storeFile`, `storePassword`, `keyAlias`, `keyPassword`, using an absolute keystore path outside the repository. Restrict file permissions to the signing operator. Do not send the file, passwords or keystore in chat, commit them, use command tracing, or expose them in screenshots/logs.
9. Return only enrollment status, public fingerprints, highest uploaded code, and confirmation that the matching existing key is configured. If the key is missing, stop: no replacement production key will be generated. Any Play upload-key recovery requires separate owner approval.

**Upgrade rule:** same package, suitable version code and signing-compatible update are required to retain sessions without uninstalling. With Play App Signing, Google signs distributed APKs with the app-signing key; an upload-key-signed local APK may not upgrade Play-installed apps. Prefer the Play-signed distribution path after separate distribution approval. Never uninstall or clear worker data to bypass a signature error. Actual session/permission/FCM retention remains a physical upgrade test, not a guarantee from source inspection.

Official references: [Play App Signing](https://support.google.com/googleplay/android-developer/answer/9842756), [Latest releases and bundles](https://support.google.com/googleplay/android-developer/answer/9844279), [version codes](https://support.google.com/googleplay/android-developer/answer/17367361?hl=en).

## 3. Required isolated staging inputs — waiting for owner

None of the four required staging variables or the release signing variables is configured here; `android/keystore.properties` is absent. No staging APK can responsibly be generated yet.

Provide through approved private configuration:

- **DIDI_STAGING_URL**: owner-approved HTTPS staging project, distinct from production, with the reviewed acceptance/RLS/Realtime contracts installed by the staging operator.
- **DIDI_STAGING_ANON_KEY**: that project's publishable/anon key, never a service-role key.
- **DIDI_STAGING_GOOGLE_SERVICES**: local path to `google-services.json` from a **separate staging Firebase project**, registering **app.didisnow.worker**. Staging sender credentials stay with the staging operator, never in the APK.
- **DIDI_STAGING_SAFETY_EVIDENCE**: local path to JSON for the exact staging URL, with independently verified gates below. A declaration alone is not proof of blocked egress.
- Two approved, available synthetic workers, synthetic customer/community and synthetic booking fixtures; an approved synthetic login procedure without real SMS; dedicated Android phones with no live Worker installation; only allowlisted staging FCM tokens.

Safety JSON must contain `url` and these Boolean fields set to true **only after verification**:

```text
owner_approved
synthetic_accounts_only
outbound_payments_blocked
outbound_payouts_blocked
customer_notifications_blocked
real_sms_blocked
copied_jobs_disabled
production_credentials_absent
controlled_test_fcm_only
```

Block financial/customer/SMS effects at staging transports/egress, not merely through hidden UI. No production workers, tokens or provider credentials may be copied into the test setup. Keep real customer data out of synthetic fixtures.

The existing `PREPARE-ISOLATED-TEST.py` prepares a disposable `/tmp` source copy and refuses missing approval, production URL/Firebase and inappropriate keys. It does not modify production release configuration. Once inputs and safety evidence are verified: stage corrected source, build/sync fresh web assets, run permission and native checks, inspect the packaged endpoints/Firebase identity for isolation, build a **test-only debug APK**, and record source revision, version, package, certificate and APK SHA-256. Use only dedicated phones; the test APK is not a production-compatible update. The previous 116 APK must not be reused: it lacks Phase 3 and connects to production.

## 4. Simple Android phone acceptance checklist — all NOT RUN

Use two dedicated staging phones when a case requires competition. A staging operator must create/replay synthetic offers and intercept effects. For every case, record PASS/FAIL and the synthetic booking/request/generation. Do not change a server deadline to make a test pass.

| Test | Steps and expected result |
|---|---|
| Receive a booking | Log in to an approved synthetic worker and become available using existing rules. Operator creates one pending offer. See correct details, one notice/optional overlay and a countdown based on the original server deadline. Repeat foreground and background. |
| Accept immediately | Tap once. See Accepting immediately; only server-confirmed success opens active work. Home and active booking match Admin readback. |
| Accept near expiry | Operator records server expiry. Tap with a few seconds remaining. A request received too late may be refused; no renewed countdown, false success or duplicate assignment. |
| Expired notification | Operator delays/replays an expired offer, including one with a forged fresh-looking push deadline. It must not produce a new actionable offer. Repeat after app resume and with a 28-minute delay. |
| Duplicate notifications | Operator replays the exact request/generation. One presentation; repeated taps cannot create simultaneous Accept mutations or duplicate assignments. |
| Lock screen | Lock the phone before the offer. Wake, open/tap the permitted offer and Accept. Repeat with overlay permission denied: the valid notification path must still work. |
| Slow internet / offline | Operator safely delays staging responses, or temporarily disconnect the phone. Unverified offers remain non-actionable; pending acceptance never claims success early. Reconnect/resume rechecks the original offer without extending expiry. |
| Lost success response | Operator lets assignment commit but withholds its response. Reopen/check active booking or retry through existing recovery. The same worker's assignment is recovered without another first-win event. |
| Two workers | Both phones accept one synthetic booking together. Exactly one winner; loser receives the correct message. Also check one worker racing for two bookings. |
| Reject | Reject a fresh offer, then repeat the tap. Show rejected only after confirmation; no unintended acceptance or duplicate rejection effects. |
| Red cancellation screen | Accept a synthetic booking; operator performs legitimate staging cancellation. The existing red screen appears only after server confirmation. |
| Active booking | After acceptance, reopen Home and Bookings and resume from background. Exact assigned work appears promptly and stays consistent with server readback. |
| Incorrect clock | Turn off automatic date/time; repeat with +5 and -5 minutes, then restore automatic time. Countdown/expiry must not gain extra validity. |
| Force update | Operator configures only staging recommendation. Check the initial three seconds, then X dismissal and foreground-session suppression. Booking offers/active work retain priority. No production force update is activated. |
| Languages and preservation | Repeat key messages in English, Hindi and Telugu. Check synthetic earnings, scores and history against the unchanged baseline; preserve Start/End OTP behavior. |

### Safe failure evidence

1. Stop that case; do not try real accounts/bookings or uninstall the app.
2. Record test label, UTC/IST time, APK SHA-256/version, Android/OEM, language, network state and device-clock offset.
3. Record **synthetic** booking ID, request ID, numeric generation, original expiry and observed countdown. Include which surface was visible and tap/result times.
4. Take a redacted screenshot or screen recording of the failure and Home/active booking. Hide phone numbers, customer addresses, account details and OTPs.
5. Ask the staging operator to return sanitized request/response evidence: endpoint name, HTTP status, machine code, request ID, duration and authoritative assignment readback. Also correlate receipt/display/tap events for the exact generation and note missing evidence as UNKNOWN.
6. Never share Authorization headers, JWTs, refresh tokens, FCM tokens, private keys, full session dumps, bank details or Start/End OTP values. Raw Android/system logs require local redaction before sharing; a full log dump is not a safe diagnostic attachment.

## 5. Final release preparation and readiness

Fresh check this turn: **81/81 tests in seven existing Worker suites passed**, covering authoritative snapshots/transport, response codes, acceptance recovery, coordinator/FCM routing and release planning. These are offline tests, not hosted or physical certification. Previous saved full Worker/native/browser results remain at `64b16e23`; they were not repeated. No application source changed this turn.

| Gate | Status |
|---|---|
| Worker source compatibility with Admin 99cd586d | PASS, source review |
| New isolated APK | BLOCKED on staging inputs and independently verified safeguards |
| Physical acceptance and upgrade/session retention | NOT RUN |
| Play App Signing enrollment and registered public certificates | UNVERIFIED |
| Existing upload/signing key | Not configured here; original operator availability UNVERIFIED |
| Highest uploaded Play code | UNVERIFIED; no code guessed |
| Final signed release APK/AAB | NOT GENERATED |
| Production publication/distribution/force-update activation | Not authorized; none performed |

After owner supplies signing evidence and confirmed maximum, use the existing release planner to align Android/web metadata without guessing the next code. In the controlled release environment, run `bun run release:plan -- --highest CONFIRMED_MAX` as a dry run, then apply the owner-approved version plan. Build with JDK 21/Android SDK 36 and the existing matching key using `bun run android:aab -- CONFIRMED_MAX` (builds only). An APK, if required, uses the same checked/synced release source and configured signing via `assembleRelease`.

Before delivery independently verify the resulting signature, package `app.didisnow.worker`, approved version, source/web payload parity, unchanged permission set and hashes. For an AAB verify the upload certificate; for an APK verify its installed-app compatibility, not just that it is signed. Run the staging phone matrix and separately authorized signing-compatible upgrade test without clearing data. Admin must confirm final installed-contract and full-chain readiness. Keep final artifacts local until explicit delivery/distribution approval. Do not upload to Play, distribute, publish or activate force update automatically.

**Next owner input:** public Play enrollment/fingerprint/max-version evidence, confirmation of the original matching key on the signing computer, and the approved isolated staging configuration/safety evidence. No further acceptance redevelopment is currently required by this source comparison.