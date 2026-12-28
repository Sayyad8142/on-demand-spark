# Worker registration blocker — consolidated report

## Result

Prepared a provider-independent registration fix, without deployment, APK generation, SMS sending or genuine payments. Normal phone authentication no longer depends on Cashfree/RazorpayX availability. Bank-free registration is an explicit worker choice permitted only by the existing authenticated server policy; it does not claim bank verification or payout eligibility. Manual/passbook entry remains on secure Admin candidate operations, unchanged field validation and scanner.

## Exact root causes

1. **The reported toast was generated before any OTP/backend request.** At baseline `4e4364d4`, `src/pages/Auth.tsx:187–190` rejected Verify phone & continue when `!bankOnboardingEnabled()`. That helper in `src/lib/bankVerification.ts:70–76` was a local release/staging gate, not a registration-policy or authenticated service-readiness decision. Its normal target required `VITE_MANUAL_BANK_ONBOARDING=approved`; the project configuration supplied the normal backend URL but no manual/staging opt-in. Neither provider being available could fix that pre-OTP refusal.
2. **The same unrelated gate affected later paths.** OtpVerify, the onboarding transport, BankOnboarding and both App resume redirects repeated that condition. Removing only the toast would leave successful OTP or an interrupted applicant blocked/diverted into Home. All registration paths now preserve session verification but no longer consult provider gates.
3. **Running-app testing found a second registration blocker.** `useDeletedWorkerSession` treated two absent worker reads as deletion, even for a newly phone-verified applicant whose row had not been created. It signed out during bank onboarding. The exception now requires the bank-onboarding route, account-bound applicant metadata AND the authenticated server's `not_registered` eligibility answer. Local metadata alone cannot suppress cleanup; missing workers on Home still sign out.
4. **Registration lifecycle mismatch found during review.** `prepare` can create an inactive worker draft. Calling the insertion RPC for that draft would hit duplicate-phone/login errors. Known drafts now use atomic `complete` with `session_id:null` under bank-optional policy; the ordinary insertion RPC is offered only when fresh authenticated eligibility proves there is no existing worker/draft. Backend mandatory-bank refusal remains authoritative.

Current locations: Auth.tsx (Step 1), OtpVerify.tsx (verified prepare/recovery), workerBankOnboarding.ts (own-session transport and atomic completion), bankOnboarding.ts (explicit ordinary registration), SignupBankOnboarding.tsx/BankOptionalRegistration.tsx (choice and lifecycle selection), useDeletedWorkerSession.ts (registration-only cleanup), App.tsx/BankOnboarding.tsx (resume).

## Confirmed existing server policy — read-only

- `get_worker_payout_onboarding_config` returns `bank_required:false`; registration now consumes only that boolean, not provider activation/execution or provider-specific message text. Malformed or synthetic policy replies cannot authorize bank-free registration.
- The installed `register_worker_v2` requires `auth.uid()`, matching confirmed Auth phone, validates nonempty bank fields, refuses duplicate phone/login, and supports all bank fields null. The Worker sends neither UPI nor bank fields on the explicit bank-free path.
- Worker column defaults are `approval_status:'pending_approval'`, `availability_requires_approval:true`, `bank_details_verified:false`, bank verification pending. Existing availability approval protection remains unchanged.
- `worker_payout_readiness_core` requires valid bank, matching registered bank beneficiary, Admin approval and a nondeleted worker. Bank-free registration success is accepted only with pending approval, no bank details and `payout_readiness.ready:false`. No readiness values are written by this fix.
- Catalog checks found the three ordinary registration/policy/eligibility functions, but not the named `rpd_onboarding_*` prepare/current/complete/manual/authorization functions. This is a manual/draft backend installation dependency, not a Cashfree activation dependency.

## Behavior and safeguards

- Verify phone & continue sends only the existing Supabase Auth OTP after form validation. OTP verification and same-session checks remain mandatory.
- Uncertain draft preparation retains own-account recovery metadata. A valid optional-bank policy allows access to the explicit ordinary-registration choice, not a fabricated draft or silent success.
- Existing draft: exact own-session atomic completion, no second insertion. New applicant without a draft: fresh authenticated `not_registered`, fresh optional-bank policy, matching session phone and exact existing register RPC.
- No bank-free choice is shown while a manual/scanning form or confirmed candidate is selected; partially entered bank details are not silently discarded. Manual/scanned completion still saves/confirms an encrypted backend candidate and sends only its ID to complete.
- UPI provider gates, consent, synthetic denial and all payment/verification/refund behavior remain unchanged. No Cashfree tests were repeated.
- English/Hindi/Telugu translations added for the explicit bank-free choice and payout-held explanation.
- Existing workers, phone-duplicate errors, login revalidation, booking rules, earnings, wallets, payouts, notifications and native source are unchanged.

## Verification

- **125 affected tests in 13 suites passed.** Covered fresh Step 1, correct/incorrect OTP, consumed-OTP prepare retries, session switching, missing backend recovery, existing-worker login eligibility/revalidation, resume routes with provider switches OFF, manual/passbook validation and copied confirmation, explicit bank-free completion, duplicate mobile/login prevention, existing draft vs insertion separation, server-required-bank rejection, synthetic denial, pending approval/payout-held replies, missing-worker cleanup and three-language UI.
- Running app at **1280×1800 and 360×800**: actual signup → mocked OTP → unavailable manual/draft backend + explicit bank-optional policy → explicit ordinary registration → Availability. Exactly one OTP request and one registration request per journey; no bank-verification requests. All external responses intercepted, no real SMS, account creation or payment.
- Screenshots inspected; small-screen bank-free choice and explanation fit without horizontal clipping.
- Latest platform build: **OK**. Targeted lint: **0 errors, 0 warnings**; final result saved with evidence.
- Independent review found one high lifecycle conflict; corrected with separate existing-draft atomic completion and authenticated no-draft preflight, with targeted tests. The later registration-only cleanup correction was checked by hook tests and the running app, not a second independent review.
- Full regression/Cashfree connectivity/payment suites were not repeated. No physical Android, genuine OTP or real hosted registration was performed.

## Remaining blockers and deployment status

1. **Manual/passbook and existing-draft backend completion:** Admin must make/install its authorized onboarding operations independent of RPD and reconcile mandatory-candidate completion with authoritative bank-optional policy. The Worker does not bypass server `bank_details_required` or claim missing operations work.
2. **Hosted acceptance:** the ordinary bank-free RPC and policy are present and their definitions verified; a genuine authorized OTP/registration journey and a physical Android check remain unperformed. Existing drafts need the Admin completion change before their bank-free completion can be certified.
3. **Release:** owner approval is still required before deployment/installation. Cashfree production remains disabled; no APK, beneficiary, transaction, dispatch resumption or financial mutation occurred.

The separate exact Admin prompt is in `ADMIN-PROMPT.md` beside this report. Cashfree activation is not a prerequisite for normal registration or secure manual onboarding.
