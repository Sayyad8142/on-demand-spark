# Worker login account validation — implementation report

## Root cause
The app called Supabase Auth `signInWithOtp` before registration validation. Only after `verifyOtp` did it call the deployed `worker_phone_exists`, whose production contract requires the caller's verified phone. Unknown numbers therefore consumed SMS before showing “Account not registered.” Firebase is push-only; no Firebase authentication request exists in this flow.

## Previous versus corrected flow
- Previous: enter phone → send OTP → verify OTP → check phone registration → reject/sign out if unknown.
- Corrected: validate 10-digit +91 input → bounded server eligibility check → send OTP only for `eligible` → verify OTP → parameterless own-session eligibility recheck → existing Home navigation.
- Resend repeats the precheck. Rapid taps are single-flight. Invalid, unregistered, restricted, offline, malformed-response and timed-out checks cannot reach the OTP call.
- Unregistered users stay on sign-in with an explicit Create new account action and prefilled signup phone. Restricted/recovery accounts receive the existing telephone support action.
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

Phone enumeration cannot be eliminated while the product must identify unregistered numbers. Existing Supabase OTP limits still protect SMS requests. No custom per-phone/IP request-metadata throttle was added: the backend has no standard rate-limiting primitive, and an ad-hoc metadata store/cleanup policy requires separate owner approval. The precheck is not claimed to be rate limited.

## Modified application files
- `src/lib/loginEligibility.ts` — strict adapters, normalization, six-second bound and rejected-login draft restore.
- `src/pages/Auth.tsx` — pre-OTP validation, single-flight stages, translated inline recovery actions.
- `src/pages/OtpVerify.tsx` — resend precheck, own-session post-verification recheck, cancellation and safe cleanup.
- `src/contexts/AuthContext.tsx` — bounded rejected-login cleanup using current-session `local` logout, unconditional identity/cache clearing and native storage cleanup; ordinary logout is unchanged.
- `src/i18n/locales/en.json`, `hi.json`, `te.json` — all new labels/messages.
- `src/lib/__tests__/loginEligibility.test.ts`, `authLoginPrecheck.test.tsx`, `otpLoginRevalidation.test.tsx`, `rejectedLoginCleanup.test.tsx` — adapter, cancellation and instrumented UI/cleanup proofs.
- `src/test/security/loginEligibility.test.ts` — isolated PostgreSQL contract, ownership and rollback proofs.
- `roadmap.md` and this deployment package track the remaining approval/device gates.

## Verification evidence
Focused: 39/39 passed (5 adapter, 11 sign-in screen/cancellation, 12 OTP/resend/cancellation, 9 isolated PostgreSQL, 2 rejected-login cleanup). Adjacent: 74/74 passed across signup, registration, linkage, Accept/Reject authentication and Start/End OTP. Independent review findings were corrected: rejected logout is current-session `local` with unconditional local/native cleanup, other installed sessions are not globally revoked, and Back/tab-switch/unmount cancellation prevents late OTP sends. The complete running-app browser matrix passed again after these corrections.

Instrumented UI tests assert `signInWithOtp` is never called for unregistered, restricted, invalid, failed or timed-out eligibility checks; registered eligibility precedes exactly one OTP request; resend repeats the check; post-OTP restriction signs out; signup never invokes the login precheck.

Running-app Playwright checks used mocked network responses and no real SMS/worker action: registered flow produced exactly one mocked `/auth/v1/otp` request; unregistered, restricted, invalid, network-failure and stalled-backend flows produced zero additional OTP requests. English/Hindi/Telugu alerts and the prefilled signup action passed. The stalled check reached the bounded retry message without hanging. Separate 360×800 checks confirmed all three translations fit without horizontal overflow.

Platform build entries report `build OK`. Full regression, production build/Android synchronization and final asset hashes are recorded below after completion.

## Remaining production blockers
1. Owner approval and execution of only `001_login_eligibility.sql`; new sign-in intentionally refuses OTP while the contract is absent.
2. Authorized isolated registered/unregistered/restricted phone verification with real Supabase SMS/provider logs. No real SMS was sent in this implementation.
3. Physical Android cold/warm start, SMS autofill, resend, offline recovery, account switching and signing checks. Browser/mock results are not physical-device certification.
4. Decide separately whether a custom request-metadata throttle is desired; do not enable an unreviewed ad-hoc limiter.

No app publication, Mandatory Update activation, edge-function deployment, worker-record change or production database change occurred.
