# Worker VerifyNow integration readiness

27 December 2026. Starting application candidate: 416bd9d8. Status: BLOCKED; authentication implementation and activation not performed.

## Confirmed current state

- A read-only request to the configured `/auth/v1/settings` returned `sms_provider: twilio`, phone authentication enabled, `phone_autoconfirm: false`, `disable_signup: false`.
- `src/pages/Auth.tsx` calls Supabase `signInWithOtp` for sign-in and signup. `src/pages/OtpVerify.tsx` calls `verifyOtp({phone, token, type:'sms'})`; the resulting session is used for server-side eligibility revalidation and registration/onboarding.
- The existing client persists and automatically refreshes the session under `didi-worker-session` using Capacitor storage. Native AuthBridge receives the verified session token. No session/account storage changes were made.
- Message Central credentials are not configured in the project's returned secret-name list; no accessible Message Central workspace connection exists. No supplied credential was copied into code, files, commands or logs. The token shared in chat should be rotated at the provider and entered securely in Project Settings → Secrets. A secure entry card is unavailable outside the project editor.

## Exact provider contract confirmed from official documentation

Base URL: `https://cpaas.messagecentral.com`.

- POST `/verification/v3/send`, query `countryCode=91`, `flowType=SMS`, `otpLength=6`, `mobileNumber=<validated Indian number>`; header `authToken` read server-side only.
- GET `/verification/v3/validateOtp`, query `verificationId=<server-held identifier>`, `code=<six digits>`; same server-only header. Never log this URL because it contains an OTP.
- Send response includes outer `responseCode`, inner `data.responseCode`, `verificationId`, `mobileNumber`, `errorMessage`, `timeout`. Documentation does not establish the timeout unit here; it must not be assumed to be the requested resend duration or a proven expiry configuration.
- Verified response requires matching server-bound verification ID/mobile, successful outer/inner codes, no provider error and `verificationStatus=VERIFICATION_COMPLETED`.
- Documented provider refusal codes include wrong OTP 702, already verified 703, expired 705, maximum limit 800. HTTP 200 alone is not proof of verification. Already-verified must not independently authorize a new application challenge.

## Essential compatibility blocker

VerifyNow generates and verifies its own code. Its successful result is not a Supabase Auth access/refresh session, and the existing Supabase `verifyOtp(type:'sms')` validates Supabase's own OTP.

The installed Auth SDK's `GenerateLinkParams` and the official admin `generateLink` documentation support email link types, not an external-phone-verification-to-session exchange. No supported VerifyNow exchange issuing the original phone user's Supabase session has been identified. This is a limitation of the verified integration paths, not a claim that every possible custom identity architecture is impossible.

Do not resolve this by creating synthetic emails, changing existing users' passwords, recreating users, writing Auth tables, signing ad-hoc JWTs or bypassing `getUser()`. Those approaches are not approved and would risk accounts, session semantics and permissions.

The documented identity-preserving alternative is Message Central Message Now delivering the exact Supabase OTP via the Send SMS Hook. A previously prepared OFF candidate exists separately; this request is not treated as approval to activate it. Shared-project routing and single-worker scope must remain safe for other phone-auth consumers.

## Requirements held for an approved compatible implementation

- Reversible server-owned provider flag, OFF by default; explicit owner-controlled single test-worker allowlist. The designated worker is not yet specified.
- Server-controlled challenge bound to canonical phone, verification ID and request; no caller-supplied worker identity. Atomic single-use consumption, concurrent verification exclusion and explicit provider-unknown outcomes with no automatic second SMS.
- Sixty-second resend restriction enforced by the authoritative server, with UI countdown restored from server time; provider expiry and attempts enforced server-side. Existing UI still uses 30 seconds; it was not partially changed while the provider/session architecture is blocked.
- Existing workers keep original Auth/worker IDs, server eligibility checks, approval/suspension policies and session refresh. Unregistered numbers retain registration handoff with the phone prefilled.
- Supabase's existing Auth limits/CAPTCHA can protect its normal OTP flow. For a separate VerifyNow endpoint, there is no standard platform rate-limit primitive available; a custom durable limiting design would need explicit approval and isolated verification before any public activation.
- Keep existing worker profile data; no new identity system or project. No unrelated application, financial, notification or booking changes.

## Verification completed this request

Command: `bun run test src/lib/__tests__/authLoginPrecheck.test.tsx src/lib/__tests__/otpLoginRevalidation.test.tsx src/lib/__tests__/startupSessionLifetime.test.ts src/lib/__tests__/bookingActionsAuth.test.ts src/lib/__tests__/workerBankOnboarding.test.ts --maxWorkers=2`.

69 existing tests passed in five suites. These cover mocked current login eligibility/success, incorrect and expired Supabase OTP refusals, resend exclusion and account revalidation, startup session isolation, authenticated booking requests and confirmed onboarding parsing. They do NOT certify VerifyNow OTPs, SMS delivery, a VerifyNow session bridge, durable abuse limits, real duplicate-account prevention or physical Android restart/update persistence.

Live Message Central send/validate: NOT RUN. Provider flag activation: NOT DONE. Physical Android: NOT RUN. New APK: NOT GENERATED. No deployed function, migration, account write, real SMS, recharge, publication or production setting change.

## Inputs needed before implementation resumes

1. Approve Message Now supplied-code transport, or provide a supported, reviewed backend session-exchange contract that preserves the existing Supabase phone identity for VerifyNow.
2. Store rotated credentials securely under `MESSAGE_CENTRAL_CUSTOMER_ID` and `MESSAGE_CENTRAL_AUTH_TOKEN`; do not paste them again. For Message Now, use its confirmed account-specific credential contract instead of assuming VerifyNow token compatibility.
3. Identify one owner-controlled designated test worker, and supply an approved isolated backend target/safety scope before paid SMS or hosted integration tests. No test worker is guessed from historical demo/support numbers.
4. If retaining VerifyNow, explicitly approve the required durable challenge/abuse-protection architecture once the session exchange is settled. APK preparation follows successful integration verification, not before.

## Official references

- Message Central: https://www.messagecentral.com/en-in/product/verify-now/api
- Supabase phone sign-in: https://supabase.com/docs/guides/auth/phone-login
- Supabase Send SMS Hook: https://supabase.com/docs/guides/auth/auth-hooks/send-sms-hook
- Supabase verifyOtp: https://supabase.com/docs/reference/javascript/auth-verifyotp
- Supabase admin generateLink: https://supabase.com/docs/reference/javascript/auth-admin-generatelink
