# BulkPe registration readiness — 30 December 2026

## Confirmed production evidence

- The existing `bulkpe_rpd_pilot` contains one reconciled, successful pilot. This is evidence for the Admin pilot, not for fresh-worker registration.
- `POST worker-bank-verification` with an invalid caller returned HTTP 404 / `NOT_FOUND`, rather than an authentication response. This Worker service is not deployed.
- Production has no `worker_rpd`, `bank_privacy` or `registration_private` schema. No `worker_bulkpe_*` or `worker_bank_submission*` functions were found.
- Worker source still has `BULKPE_PRODUCTION_ENABLED=false`. No switch was activated.
- The installed `register_worker_v2` requires current full manual bank fields and fresh authenticated phone eligibility. It has no verified BulkPe applicant-candidate parameter.
- Admin snapshot `f07a1c6c` retains the Worker service in staged documentation, not in deployed-function source. Its existing Worker contract resolves an already-created worker. It cannot safely be reused for an applicant without a current worker UUID.

## Why the option disappeared

The shared bank-choice screen was deliberately manual/passbook-only. The existing BulkPe panel was limited to registered-worker Bank Account Details and was hard OFF. The recent OTP correction bypassed the separately missing `worker-bank-onboarding` draft service; it did not delete or disable a working BulkPe registration service. The BulkPe Worker service is a different missing endpoint.

## Required Admin correction before activation

1. Rebase the existing BulkPe implementation against current operational-state and fresh-OTP rules. Authorize a fresh applicant from the verified session without selecting an archived worker or invoking the Admin-only pilot endpoints.
2. Install the secured bank-storage and canonical Worker request functions, with fresh-applicant ownership, durable single-request claims, original-window reconciliation and explicit masked confirmation. Preserve existing pilot references and callbacks. Do not deploy the staged registered-worker implementation unchanged.
3. Provide an atomic server-owned handoff from the independently verified, confirmed bank candidate into new-worker registration. The browser must not manufacture full bank fields, mark a bank verified, or create a worker merely to bypass mandatory bank validation.
4. Deploy the applicant-compatible `worker-bank-verification` service and the existing independently reconciling callback path, with CORS on success and errors. Verify current session/ownership checks and reject stale accounts.
5. Confirm the existing BulkPe credential, worker-use permissions, wallet funding, charges and bank-field semantics in the Admin/provider account. These were not verifiable through the available Worker access; no funding failure is asserted. No chargeable verification or provider-creation test was run.
6. Coordinate the SQL, Edge `BULKPE_WORKER_RPD_ENABLED`, and Worker release gates only after those checks pass. Current Worker creation/confirmation remains OFF.

## Released Worker behavior

Registration shows recommended Instant Bank Verification first, followed by Scan Bank Passbook and Enter Bank Details Manually. The first choice accurately states that verification has not started and no payment has been requested, then offers both fallbacks. Switching choices preserves entered bank fields. No consent/payment action is offered while the applicant contract is unavailable.

Fresh OTP, mandatory bank submission, new worker identity, pending approval and historical archive protections are unchanged. Payout providers/rules, production workers, historical finances and Android outputs were not modified.