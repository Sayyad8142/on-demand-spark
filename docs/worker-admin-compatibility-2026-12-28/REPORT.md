# Worker / Admin compatibility — 28 December 2026

Worker baseline: `80eff259`, retained in history. Admin read-only snapshot: exact `76f90eb1`. No deployment, backend installation, configuration change, migration execution, payment or APK generation.

## Contract results

| Stage | Exact Admin contract | Worker result |
| --- | --- | --- |
| OTP-authenticated draft | `prepare {full_name}`, `current`; verified-session actor, inactive own draft | Existing OTP flow unchanged; affected OTP tests passed, including same-session prepare retry and account-switch refusal. |
| Mandatory manual/scanned bank | `save_manual {request_id, source, account_number, confirm_account_number, ifsc, holder_name, bank_name}` | Adapted from the superseded `validate_bank/bank_details` proposal to Admin's exact strict schema. Leading zeros, matching fields and existing review UI retained. Branch remains display-only. |
| Candidate review/confirmation | Masked `candidate_id/method/account_number_masked/account_holder_name/bank_name/ifsc`, `confirmed`, `bank_verified:false`, `applied`; `confirm_manual {candidate_id, confirm:true}` | Save & Continue confirms the worker-reviewed fields; Step 3 opens only after a matching confirmed reply. Manual candidates never imply independent bank verification. |
| Atomic manual completion | `complete {service_types, community, session_id:null, manual_candidate_id}` | Only the candidate ID is sent. Admin decrypts the own candidate and atomically completes registration. No raw bank completion payload, legacy registration fallback, beneficiary or payout trigger added. |
| UPI completion | Existing verified session, `complete {service_types, community, session_id}` | Unchanged confirmed session path; exact-handler tests cover confirmed success and pending refusal. |
| UPI service readiness | Worker requires `verification_ready:true`, `verification_contract:'rpd-onboarding-ready-v1'` on `worker-bank-verification/current` | Admin 76f90eb1 does not emit these fields. Prepared a current-only additive handler patch plus read-only capability; Worker does not weaken its readiness gate. |
| Recovery | Reuse save request after uncertainty; `current.manual_bank`; replay same completion | Same mounted attempt retries the same request ID and fields; edits get a new request ID. Confirmed masked candidates recover after reopening without retyping or payment. Temporary failures keep entered form data in memory. No raw bank fields persisted locally. |
| Errors | Admin's allowlisted `{error:{code}}` | Explicit completion refusals are retained rather than replaced with a generic error. The UI retains translated safe retry messages. |

## Manual fallback remains independent of UPI

UPI service readiness, Razorpay payment credentials and intent availability do not gate manual save/confirmation/completion in the Worker. With approved, operational onboarding, valid manually entered or passbook-scanned details can finish registration while UPI is OFF. Backend onboarding authorization, encrypted-candidate storage, matching confirmation, privacy approval and atomic completion are still mandatory. No details, malformed details, dual method IDs or an unconfirmed candidate cannot authorize completion.

Admin's current source still requires its explicit single-actor privacy-certified pilot authorization for both manual and UPI onboarding. This follow-up preserves that restriction; it does not claim all-applicant rollout is enabled.

## Readiness extension for Admin approval

Use only `admin-candidate/006-readiness.sql` and the current-only change in `READINESS-ONLY.diff` on top of Admin 76f90eb1. The full candidate handler preserves Admin's controlled-pilot confirmation behavior, ownership checks and all create/status/confirm/retry paths. The capability checks Admin's authorization, finite remaining creation allowance, own OTP-verified inactive draft, verification/bank-application policy and provider registration controls OFF. It advertises no payment readiness when missing support or policy/configuration is OFF. A missing readiness extension must not prevent manual registration once the onboarding service itself is operational.

Do NOT install the earlier Worker 004/005 mandatory-bank proposal alongside Admin's 004_mandatory_bank.sql. The exact Admin candidate is canonical. Copied onboarding/domain files are immutable test inputs, not replacement deployment instructions.

## Verification

83 distinct tests in 7 affected/new suites passed across focused runs. The existing 3,030-test regression suite was NOT rerun. Exact Admin onboarding handler and domain code were executed with genuine local AES-GCM/HMAC encryption and synthetic database RPC boundaries; this is source-level integration, not hosted PostgreSQL or provider certification. Readiness checks used isolated PGlite and mocked endpoint calls. Existing OTP/retry, scanner form, candidate ID, invalid/mismatched/missing fields, UPI OFF/manual completion, confirmed-candidate recovery, duplicate taps, altered fields, confirmation failure, atomic completion retry, confirmed UPI and pending UPI refusal were exercised.

Desktop 1280×1800 and 360×800 running-app checks passed: UPI unavailable → gallery selection with fictional scan → live mismatch/disabled Save → correction → masked confirmed candidate → simulated registration. No horizontal overflow or page runtime errors. Screenshots use fictional data and are not genuine bank/provider evidence. The approved UI and English/Hindi/Telugu resources were not redesigned or altered.

Platform typecheck/build passed; focused lint passed. Independent review returned zero critical/high findings for the compatibility changes. Preserved-source hashes are in `PRESERVED-SOURCE.json`; exact Admin input hashes are in `EXACT-SOURCES.json`. Booking, payout, cancellation, Auth/OTP implementation, provider links and verification lifecycle remain byte-identical to Worker 80eff259.

## Remaining approval blockers

1. Admin must approve/adopt the readiness-only extension; the other project was read-only and was not modified here.
2. Admin must approve/install its canonical dependencies and mandatory candidate flow on the approved isolated target, certify the full trigger chain/privacy boundaries and keep existing registration/payout controls safe. No hosted installation has been attempted.
3. Hosted end-to-end own-session manual/UPI completion requires integration approval and authorized synthetic accounts. Manual encryption keys are required even when UPI is unavailable.
4. Merchant entitlement, credentials, genuine ₹1, provider-returned Android links/web QR, refunds and physical Android scanning remain separately unverified. No real transactions were initiated.
5. APK generation and production release remain blocked until backend readiness and explicit approval.

No GitHub PR, branch synchronization or external merge was performed; repository history operations are platform-managed here.
