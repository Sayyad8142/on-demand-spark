# Worker login account validation — implementation report

## Root cause
The app called Supabase Auth `signInWithOtp` before registration validation. Only after `verifyOtp` did it call the deployed `worker_phone_exists`, whose production contract requires the caller's verified phone. Unknown numbers therefore consumed SMS before showing “Account not registered.” Firebase is push-only; no Firebase authentication request exists in this flow.

## Live priority audit and current failure
The app is configured for the same connected production project that was queried. Both `public.check_worker_login_eligibility(text)` and `public.get_my_login_eligibility()` are absent (`to_regprocedure` returned null). A real anonymous precheck for the reported worker returned HTTP 404 / `PGRST202`; the UI correctly refused OTP but necessarily showed the generic retry message. The browser recorded zero `/auth/v1/otp` requests.

The reported mobile number `8367561667` has exactly one live worker row. Its phone is stored canonically as `+918367561667`, its account is linked and approved, and it is neither blocked nor suspended. It is eligible under the staged policy and must not be sent to signup. Production has zero duplicate normalized live-phone groups. The verified-phone helper exists and is executable by the authenticated role. No worker record was changed.

The correction now treats an unregistered answer as a normal signup journey: automatic Create-new-account selection, same-number prefill and one small translated informational message. Technical failures show one inline retry message, with no duplicate red toast. Missing/permission RPC failures log only a sanitized provider code. The same signup restoration also applies when post-OTP verification returns `not_registered`.

## Previous versus corrected flow
- Previous: enter phone → send OTP → verify OTP → check phone registration → reject/sign out if unknown.
- Corrected: validate 10-digit +91 input → bounded server eligibility check → send OTP only for `eligible` → verify OTP → parameterless own-session eligibility recheck → existing Home navigation.
- Resend repeats the precheck. Rapid taps are single-flight. Invalid, unregistered, restricted, offline, malformed-response and timed-out checks cannot reach the OTP call.
- Unregistered users automatically enter Create new account with the same phone prefilled and a small informational message. Restricted/recovery accounts receive the existing telephone support action.
- Signup initial/resend OTP, demo reviewer login, guest mode and already-authenticated redirects are unchanged.

## Backend contract and rollback
Staged only in `001_login_eligibility.sql`:
- `check_worker_login_eligibility(text)`: anonymous/authenticated minimal precheck; stable, security definer, pinned empty search path; no profile/identity/reason fields.
- `get_my_login_eligibility()`: authenticated-only, no parameters, verified-phone and own `workers.user_id` checks; no phone-based relinking.
- Soft-deleted rows are unknown; blocked/suspended rows are restricted; legacy stored phone formats normalize to ten digits; duplicate groups containing a restricted row fail closed. Pending/rejected approval keeps its existing work restriction without newly blocking account access.
- Existing `worker_phone_exists`, `ensure_worker_profile`, workers, auth configuration, RLS and every booking/dispatch/availability/OTP/scoring/payment/payout contract are untouched.
- `ROLLBACK.sql` drops only the two additive functions after checking their staged body markers. No data rollback is required. New clients fail closed if the functions are absent; older installed clients keep their original post-OTP function.
- Production migration is NOT executed. Owner approval and isolated post-install verification are required.

## Security and privacy
The precheck returns only `contract_version` and one status. It never returns worker ID, auth user ID, name, block reason, approval detail or customer data. The post-check derives identity from the verified session and accepts no worker/user/phone identifier. Its deployed helper was read directly and requires the authenticated `auth.users` row to have a confirmed matching phone. Failed post-checks use current-session `local` logout and unconditionally clear account identity plus browser/native storage before restoring the sign-in issue; other installed sessions are not globally revoked.

Direct-request boundary: a caller using Supabase's public `/auth/v1/otp` API outside the UI can still request an SMS; a client-side gate cannot disable that provider endpoint. This does not bypass worker registration or data authorization: the deployed registration function requires an authenticated, confirmed matching `auth.users` phone and refuses duplicate phone/login links, and live `workers`, `bookings` and `booking_requests` tables all have RLS enabled. The new own-session server recheck still rejects ineligible app sessions. Blocking direct SMS requests themselves requires a separately reviewed Supabase Auth hook/provider configuration change, not this additive migration.

Firebase limitation: Firebase Authentication and Firebase phone OTP are not installed or called. Firebase is FCM push-only, so Firebase cannot enforce registration eligibility or OTP rate limits here. Android's SMS Retriever only observes the code; Supabase Auth sends and verifies it.

Phone enumeration cannot be eliminated while the product must identify unregistered numbers. Existing Supabase OTP limits still protect SMS requests. No custom per-phone/IP request-metadata throttle was added: the backend has no standard rate-limiting primitive, and an ad-hoc metadata store/cleanup policy requires separate owner approval. The precheck is not claimed to be rate limited.

## Modified application files
- `src/lib/loginEligibility.ts` — strict adapters, normalization, six-second bound and rejected-login draft restore.
- `src/pages/Auth.tsx` — pre-OTP validation, single-flight stages, translated inline recovery actions.
- `src/pages/OtpVerify.tsx` — resend precheck, own-session post-verification recheck, cancellation and safe cleanup; rejected sign-ins restore one inline Auth message without a duplicate toast.
- `src/contexts/AuthContext.tsx` — bounded rejected-login cleanup using current-session `local` logout, unconditional identity/cache clearing and native storage cleanup; ordinary logout is unchanged.
- `src/i18n/locales/en.json`, `hi.json`, `te.json` — all new labels/messages.
- `src/lib/__tests__/loginEligibility.test.ts`, `authLoginPrecheck.test.tsx`, `otpLoginRevalidation.test.tsx`, `rejectedLoginCleanup.test.tsx`, `nativeLoginEligibility.test.tsx` — adapter, cancellation, instrumented UI/cleanup and Android native token-order proofs.
- `src/test/security/loginEligibility.test.ts` — isolated PostgreSQL contract, ownership and rollback proofs.
- `android/app/src/test/java/app/didisnow/worker/StartOtpAlarmRulesTest.java`, `StartOtpAlarmTest.java` — test-only fixture corrections for Android JSON, continuous playback and server-confirmed cancellation; no native alarm source changed.
- `roadmap.md` and this deployment package track the remaining approval/device gates.

## Verification evidence
Focused: 46/46 passed (5 adapter, 14 sign-in screen/cancellation/restoration/OTP-mutex, 12 OTP/resend/cancellation, 9 isolated PostgreSQL, 2 rejected-login cleanup, 4 Android native token-order/rejection). Adjacent: 74/74 passed across signup, registration, linkage, Accept/Reject authentication and Start/End OTP. Independent review findings were corrected: rejected logout is current-session `local` with unconditional local/native cleanup, other installed sessions are not globally revoked, Back/tab-switch/unmount cancellation prevents late OTP sends, and a separate OTP-send mutex remains held until an abandoned provider request settles so it cannot overlap or navigate late. The complete running-app browser matrix passed again after these corrections.

Instrumented UI tests assert `signInWithOtp` is never called for unregistered, restricted, invalid, failed or timed-out eligibility checks; registered eligibility precedes exactly one OTP request; resend repeats the check; post-OTP restriction signs out; signup never invokes the login precheck.

Running-app Playwright checks used mocked network responses and no real SMS/worker action: registered flow produced exactly one mocked `/auth/v1/otp` request; unregistered, restricted, invalid, network-failure and stalled-backend flows produced zero additional OTP requests. English/Hindi/Telugu informational messages and automatic prefilled signup passed with zero red alerts. The stalled check reached the bounded retry message without hanging. A separate running-app race check left during a pending OTP send: the abandoned send stayed single, produced no late navigation, and only a deliberate later retry created the second request. Separate 360×800 checks confirmed all three translations fit without horizontal overflow.

Final full frontend regression: **210 files / 1,954 tests passed**, including the 43 focused checks and all booking, dispatch, availability, Start/End OTP, scoring, payment and payout regressions. Platform type/build entries report `build OK`; the explicit production Vite build passed. Capacitor Android synchronization and the permission/bundle verifier passed. All **109 production files** are present and byte-identical in Android, with only the two allowed Capacitor bridge extras. The synchronized Android bundle contains both eligibility RPC names.

Native Android verification: Java/Kotlin compilation succeeded with Java 21 and a temporary Android 36 SDK. The complete native JVM/Robolectric suite now passes **152/152 tests**. The four earlier failures were stale test fixtures, not working-alarm defects: Android JSON methods now run under Robolectric; the missed finite clip expects the unchanged continuous-play current time; and an actual cancellation push is verified not to stop alarms before server confirmation. Only test files changed; native alarm source and behavior were not modified. Four Android-native login-path tests separately passed: post-OTP eligibility precedes native token storage, and restricted/not-registered/recovery outcomes never save the rejected token. Static inspection found no Java/Kotlin `signInWithOtp`, `verifyOtp`, `FirebaseAuth` or `PhoneAuth` caller; native uses the same bundled checked flow plus AuthBridge token storage.

**Decision: NO-GO for production release.** The corrected implementation is ready for owner review, but the staged functions are not installed, real-SMS and physical-device checks are pending, and signing/Play release checks remain. Do not interpret browser or mocked-native success as physical Android certification.

## Remaining production blockers
1. Owner approval and execution of only `001_login_eligibility.sql`; new sign-in intentionally refuses OTP while the contract is absent.
2. Authorized isolated registered/unregistered/restricted phone verification with real Supabase SMS/provider logs. No real SMS was sent in this implementation.
3. Physical Android cold/warm start, SMS autofill, resend, offline recovery, account switching and signing checks. Browser/mock results are not physical-device certification.
4. Confirm the highest accepted Google Play versionCode, complete signing and run the release check on the signed Mac build. No APK/AAB was signed here.
5. Decide separately whether direct provider SMS requests must also be blocked and whether a custom request-metadata throttle is desired; each needs its own reviewed backend/auth configuration change.
6. Complete `DEVICE-CHECKLIST.md` on physical Android after the approved backend installation.

No app publication, Mandatory Update activation, edge-function deployment, worker-record change or production database change occurred.
