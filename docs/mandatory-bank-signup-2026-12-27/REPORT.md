# Mandatory bank signup — implementation and isolated verification

## Status
Worker signup implementation and isolated testing completed. No production deployment, migration, account modification, SMS, verification payment, beneficiary creation or payout was performed. Existing authentication, booking acceptance/cancellation, scores and financial policies were left unchanged. New signup-only validation changed as requested; existing workers do not acquire a new bank requirement.

## What changed
- Step 2 has exactly two choices: recommended UPI verification with existing official logos, or Add Bank Account combining Camera/Gallery scanning and manual entry. Skip for now is absent from new signup only.
- The combined form has a compact scanner, holder/account/confirmation/IFSC/bank/optional branch fields and a fixed Save & Continue action. Incomplete/invalid signup details disable it immediately.
- Matching account numbers show green feedback; mismatch shows red borders and disables continuation. Paste, Copy from above and show/hide controls work. Leading zeros are preserved. Editing the original never clears or replaces a manually confirmed number.
- Readable scanned account digits fill both fields for worker review; missing/conflicting digits remain absent. Uncertain fields retain review highlighting. Optional missing branch does not produce a warning. OCR and matching do not verify bank ownership.
- Existing exact-code public IFSC directory lookup remains in use, with stale response cancellation and manual-edit protection. The public branch code is the only directory input. A syntactically valid code is not a guarantee of supported banking; Admin remains authoritative. Lookup failure leaves editable bank/branch fields rather than inventing metadata.
- Authenticated draft manual details require the additive Admin validate_bank acknowledgement before Step 3. Completion carries the same reviewed details atomically, rather than completing first and saving the bank afterward. Confirmed UPI candidates require complete masked backend details and a fresh status check.
- Duplicate submission locks, loading, sanitized errors, visible save failure and memory-only back/retry recovery are present. Sensitive bank values are never persisted to local/session storage, logged or added to analytics. App restart requires manual re-entry for privacy; server UPI-session recovery remains unchanged.

## Exact Admin dependency
The read-only Admin snapshot is 06eefe4e; its 43d991d5 onboarding contract still allows session_id=null and accepts no draft manual bank details. Therefore hosted enforcement is NOT installed by this task. Inactive code is supplied under admin-candidate:
- 004-mandatory-bank.sql: required-bank validator and atomic own-draft completion; existing confirmed UPI application retained.
- 005-legacy-signup-guard.sql: required-bank wrapper around the original register_worker_v2 with the underlying routine inaccessible to clients.
- worker-bank-onboarding/index.ts: authenticated validate_bank plus strict bank_details completion extension, sanitized responses, confirmed phone and production-host refusal.
- INSTALLATION.md: staging prerequisites, trigger-chain rehearsal, provider OFF gates, ownership checks and containment/rollback requirements.

The current Worker fails safely if the extension is absent: no fake validation success and no registration bypass. Production stays OFF; manual signup using the original non-draft register_worker_v2 remains frontend-validated and needs the staged legacy server guard before claiming backend enforcement in production.

## Verification
- Focused isolated run: 350 tests, 23 suites passed, including 15 exact staged SQL tests with PGlite. Final changed authentication/payout/bank rerun: 134 tests in 9 suites passed after updating two old Skip/bankless expectations. Full regression: 2,973 tests in 252 suites passed. Final exact endpoint/SQL/form safety run: 48 tests in 4 suites passed, including 11 endpoint tests added after the full run.
- SQL covers null/missing/invalid details, cross-applicant and pending verification refusal, anonymous permission denial, provider registration OFF, transactional rollback, leading-zero preservation, immutable worker identity, no work activation, repeat completion and inaccessible legacy bypass.
- Browser: desktop 1280×1800 and 360/320×800 English/Hindi/Telugu, two options, simulated Camera/Gallery, autofill, immediate mismatch, actual browser clipboard copy/paste, show/hide, invalid IFSC, back recovery, failed validation, full mock completion, UPI consent/return/status/masked confirmation and failed UPI. Screenshots inspected; no horizontal overflow. Review transport is network-disabled and all results are explicitly simulated.
- Existing scanner text/parser fixtures cover passbooks and cheques and missing/conflicting identifiers. Camera/Gallery tests exercise mocked scanner responses and browser file selection, not physical camera hardware or genuine OCR of a worker document.
- Latest platform typecheck passed. Eleven core authentication/booking/payout/native files are unchanged (PRESERVED-SOURCE.json). Targeted lint: zero errors, three non-blocking existing-pattern warnings. Independent code review: zero critical/high findings.

## Still unverified / not authorized
Approved private hosted staging API access and full Admin worker-trigger chain; real bank/IFSC support and provider outcomes; physical Android passbook/cheque Camera/Gallery and keyboard interaction; installed UPI app detection/deep links/resume/QR against a hosted provider. No APK was requested or generated in this task. No production changes are approved.

## Review
Open the localhost/id-preview Worker with ?bank-signup-review=1. It boots no authentication, Firebase, telemetry or live financial transport. Camera/Gallery in this review fill fictional sample values, not genuine OCR results. Review controls provide validation_failed, submission_failed and failed UPI scenarios.

## Review delivery
The screenshot archive contains 17 inspected desktop/mobile states, including all three languages, two options, combined form, green match, red mismatch, visible network failure, approved simulated UPI and simulated UPI failure. Names/accounts/branches in review screenshots are fictional. The review scan adapter intentionally fills synthetic data instead of running OCR and is inaccessible to the production signup entry point.

This environment cannot synchronize branches or open a GitHub pull request with the available tools; changes are saved as a local project commit, with no merge, deployment or publication.

## Modified source areas
- src/components/bank: two-choice selector, combined form, shared live fields, scan presentation, draft signup coordinator and logo row.
- src/pages/Auth.tsx: mandatory new-signup validation and fixed progression; BankOnboarding.tsx: use atomic Admin completion rather than post-registration bank submission.
- src/lib: required signup validation, conservative review-copy mapping, Admin contract extension and strict confirmed-bank completeness.
- src/i18n: new English/Hindi/Telugu display labels and errors.
- Offline review and focused/SQL/endpoint tests; inactive Admin candidate and handoff documentation only. No deploy allowlist or production edge function changed.
