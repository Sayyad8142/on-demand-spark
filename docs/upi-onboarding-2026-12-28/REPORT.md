# OTP-first Worker bank onboarding implementation

## Status

Worker source integration is implemented and checked in isolation; hosted backend integration is NOT installed or certified. No production changes, real OTP SMS requests, real bank transactions, provider credentials, migration execution, deployment, publication or release APK occurred.

## Registration sequence

1. **Mobile OTP and inactive draft:** Step 1 collects basic details and verifies the phone through existing Supabase Auth. After OTP, the existing Admin `prepare` creates or recovers only the authenticated user's inactive draft. A temporary draft failure retries with the same session instead of consuming the OTP again. Account switching is refused. The unsupported unsigned bank-step fallback is removed.
2. **Mandatory bank:** The existing two-option UI, compact scan/manual screen, local OCR autofill, leading-zero preservation, copy/paste, show/hide, immediate mismatch/IFSC validation, input recovery and fixed Save & Continue are preserved. UPI is available only with explicit supported backend capability and worker consent. Manual/scanned details need Admin `validate_bank` acceptance before Step 3. UPI needs complete confirmed masked details; pending, failed, review, unknown and incomplete candidates cannot continue.
3. **Complete registration:** The existing authenticated atomic Admin completion submits exactly one confirmed session or the same validated bank details. No legacy registration fallback, beneficiary registration or payout trigger is introduced. Only a confirmed backend completion navigates onward.

## Verification behavior

- A plain `{session:null}` is not proof that provider verification is enabled. New onboarding requires `verification_ready:true` and exact `rpd-onboarding-ready-v1` from the authenticated existing `current` response. OFF, old, malformed, missing, unknown and failed replies never enable ₹1.
- The additive inactive Admin candidate checks isolated target, credential/configuration presence and existing server-only verification/bank-application policy plus the verified own inactive draft. It makes no payment or provider call during readiness.
- PhonePe, Google Pay and Paytm still use only provider-returned supported links and installed-app checks. The web displays only provider-returned PNG/JPEG QR bytes; no invented payee or QR.
- New onboarding automatically reconciles pending status every 5 seconds, only in the foreground and at most 60 intervals per mounted attempt; it never creates another payment. Manual Check status and resume/reconnect remain. Existing registered-worker screens do not gain this poller.
- Retrieved bank details stay masked, require worker review and explicit confirmation, then use the same session at completion. Returning from a UPI app is never success.
- Pending and failed states and any backend-provided cancelled/expired states are displayed accurately. The current staged Admin session schema does not itself introduce new cancelled/expired lifecycle states; no database state transition is invented by the Worker. An elapsed/expired link becomes nonactionable while status reconciliation remains available. Unknown refunds remain unknown; only the existing evidence values show confirmation.
- All new OTP/retry/readiness/cancellation/expiry messages have English, Hindi and Telugu resources. No Skip or registration-before-verification instruction appears in the intended new onboarding path. Historical registered-worker screens and financial messages are not rewritten.

## Isolated evidence

- 182 focused checks in 11 suites passed, including the existing mandatory completion SQL and handler checks and new readiness SQL/handler tests.
- Final changed scan/expiry/readiness/UI suites: 42 tests across 4 suites passed. This updates obsolete pre-OTP scan tests to exercise the authenticated shared form, without removing their assertions about manual edits, leading zeros, partial recognition and confirmation.
- Full final regressions: **256 suites, 3,030 tests passed**; exact output saved in FULL-REGRESSIONS.txt.
- Browser: actual unsigned registration cannot jump to bank/confirmation or fall back when private staging is unavailable; simulated authenticated manual/UPI completion, consent, app return, masked review, failure/unknown/unavailable states, camera/gallery selection, copy/paste, mismatch, IFSC, back recovery and backend failures passed. Complete simulated UPI consent/review/confirmation/registration journeys passed in English/Hindi/Telugu. English/Hindi/Telugu mobile screens passed with no horizontal overflow, including 320px Telugu. Desktop uses 1280×1800.
- 28 screenshots captured and visually reviewed. Bank/payment/applicant values in these screenshots are fictional synthetic samples. Review camera/gallery inject fictional local extraction; they are not physical-device or OCR accuracy evidence. QR byte handling and Android link checks are isolated tests, not a real merchant QR payment.
- Independent review: 0 critical and 0 high findings. Latest platform build passed. Targeted lint: 0 errors, 1 pre-existing hook dependency warning.
- Preserved-source hashes confirm scanner/form/field, provider-link, booking, OTP and cancellation sources were not rewritten; payout policies and native code remain untouched.

## Backend handoff and blockers

See ADMIN-HANDOFF.md for exact additive readiness contract and approval-gated installation order. Existing Admin snapshot remains `06eefe4e`; it does not yet contain the prepared manual mandatory-bank/readiness extension. The candidate is supplied here for the existing Admin project, never inserted into Worker production function deployment.

The current configured target remains protected: registration does not silently return to the old unsigned manual flow when isolated staging is unavailable. Hosted private Admin installation/configuration, real trigger-chain compatibility, credential validity/merchant entitlement, physical Camera/Gallery/UPI return, genuine ₹1 bank discovery and refund evidence require separately approved access and transactions. No end-to-end readiness or physical-device result is claimed. No new APK until backend integration is ready and approved.

## Repository workflow

Changes are saved locally for the platform's repository workflow. No remote fetch, branch switch, push, merge or GitHub PR is performed from this environment; those operations are platform-managed/unavailable here. Nothing is merged or published by this implementation report.

## Key source locations

- `src/pages/Auth.tsx:182–198`: OTP-first signup and no unsafe fallback.
- `src/pages/OtpVerify.tsx:223–252`: authenticated own-draft prepare and retry.
- `src/lib/bankVerification.ts:99–117`: explicit supported readiness and create guard.
- `src/components/bank/BankVerificationPanel.tsx:33–59`: bounded onboarding reconciliation, consent and unavailable states.
- `src/components/bank/SignupBankOnboarding.tsx`: existing mandatory-bank acceptance and atomic completion.
