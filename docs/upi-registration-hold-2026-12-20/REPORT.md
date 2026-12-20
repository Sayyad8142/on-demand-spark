# UPI registration and temporary payout hold — prepared candidate

## Result
GO for isolated synthetic UI review. NO-GO for production UPI collection, temporary-hold adoption or financial activation until the Admin onboarding/hold handoff and authorized acceptance evidence are supplied. The ordinary Worker App remains unchanged; the normal candidate compiles but does not enable these controls for real registrations.

The approved pink-and-white payout design and authoritative contract are retained. UPI-only local review is available when the exact Admin fixture authorizes collection, with no bank prerequisite. Bank scanner/manual details and Skip for now are preserved. The explicit accepted-UPI collection-only state shows the owner's exact temporary guidance, an Update Bank Details action, and the same en/hi/te speaker text. It does not display a processing countdown, success or failure for unavailable payouts. Original booking classifications, progress thresholds, exact history and server balances are untouched; no financial eligibility is computed locally.

## Production boundaries
No production RPC, mutation, migration, publication, provider activation, payment, real passbook upload or notification was performed. `android/`, production bootstrap, auth, OTP, Earnings, Payment Details, bank onboarding, shared contract validators and all original/active/closure/capability fixtures are unchanged from `553c2094`. The normal onboarding RPC still sends `p_upi_id: null` because production authorization/readback is not approved. It would be unsafe to silently accept a UPI value there.

Dashboard snapshot `d4a604be` and existing frozen Admin fixtures were read. Source evidence shows optional bank registration can conditionally store UPI, but its response does not confirm UPI storage; the policy source refuses UPI self-service. This is not a new live deployment audit. The exact remaining requests are in ADMIN-HANDOFF.md, including pre-registration authority and an independent temporary-hold release without activating the three-stage plan.

## Verification
- Focused suites: 392 tests / 9 files passed (including 26 new UPI hold/registration checks).
- Normal and isolated production web builds passed.
- Compiled browser acceptance passed: en/hi/te exact message, speech simulation, bank navigation and local UPI-only review; collection OFF refusal, independent Cashfree, failed read recovery and ordinary Worker login.
- Latest automatic typecheck: build OK after correcting test-library options. Independent review found only that already-corrected snapshot issue.
- Full Worker regressions: 2,530 tests / 225 files passed; the final 392 focused tests were re-run after the collection-OFF display refinement.
- Physical Android: NOT RUN. Browser voice evidence is simulated, not proof of native speech/audio focus.
- No updated APK: this sandbox has no configured Java/Android SDK or device. The previously delivered final preview APK remains unchanged and must not be represented as containing this change. Updated source/web candidate is prepared; native packaging waits on a configured environment and separate acceptance.

## Changes
`src/lib/smartPayout.ts`, `src/i18n/smartPayoutMessages.ts`, `src/hooks/useSmartPayoutVoice.ts`, `src/components/payouts/smart/SmartPayoutViews.tsx`, `src/components/payouts/smart/SmartSignupPreview.tsx`, `src/pages/SmartPayoutCandidate.tsx`, the new `upiRegistrationHold.test.tsx`, roadmap and these handoff/checklist/evidence files. The base schema and backend architecture were not changed.

No GitHub PR was opened: this environment permits agent commits but leaves branch switches, repository synchronization and publishing to the platform. A commit reference is supplied in the closing response.
