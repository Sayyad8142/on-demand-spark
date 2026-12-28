# OTP-first mandatory bank onboarding — Admin handoff

Status: prepared only. No installation, deployment, policy activation, credential changes or transactions are authorized by this change.

## Existing contract retained

The read-only Admin snapshot is `06eefe4e`. Worker calls use the existing authenticated `worker-bank-onboarding` actions: `prepare`, `current`, `validate_bank`, `complete`. `validate_bank` and mandatory atomic manual completion are supplied by the existing prepared package at `docs/mandatory-bank-signup-2026-12-27/admin-candidate/`. Verification uses the unchanged `worker-bank-verification` actions `current/create/status/confirm/retry`.

Step 1 verifies the mobile OTP, saves only account-bound applicant metadata, and prepares the server-owned inactive draft. A temporary prepare failure retries using the same verified session, not the consumed OTP. Step 2 accepts either a confirmed complete masked UPI bank candidate or backend-validated manual/scanned details. Step 3 sends the same candidate/details for atomic completion; it does not call legacy registration or initiate a beneficiary/payout.

## Additive readiness, not a new API

The existing verification `current` response gains:

```json
{"session":null,"verification_ready":true,"verification_contract":"rpd-onboarding-ready-v1"}
```

Session-bearing current replies keep their existing fields and gain the same readiness fields. The Worker requires the exact contract and boolean `true` for new onboarding payments. An empty old response, unknown contract, string boolean, error, unsigned account or OFF configuration cannot enable payment. Existing registered-worker behavior is preserved.

`admin-candidate/006-readiness.sql` is a read-only, service-role-only function. It checks the same authenticated actor's verified phone, matching own inactive draft, nondeleted worker, pending approval, both existing verification and bank-application settings ON (read only; no activation by this package), and both beneficiary registration controls OFF. It creates no rows and activates no setting.

The candidate verification handler retains the Admin provider integration. Only the `current` branch is extended; no provider request is made by readiness. It checks the isolated HTTPS target, execution approval, existing live-key format, key/secret presence, encryption/fingerprint keys, merchant/source account, webhook secret and approved intent window. Missing RPC or configuration fails closed. These checks do not certify credentials, merchant entitlement, webhook delivery or refund operation; those require separately authorized evidence.

## Approval-gated installation order

1. In the existing Admin project, select an owner-approved private staging target. Do not repoint this Worker project, change secrets or deploy from this chat.
2. Install/review the existing RPD baseline and `003_onboarding` dependencies, then the prepared mandatory-bank `004` and legacy guard `005` from the previous package. Inspect all worker-change triggers; preserve provider registration controls OFF.
3. Set the existing session-only isolated-install approval marker and apply `006-readiness.sql` in that approved staging target. This does not turn verification or bank application ON.
4. Deploy the candidate verification handler with the unchanged Admin `_shared` modules, and the previous candidate onboarding handler, only after separate approval. Neither belongs in this Worker project's Edge Function deployment folder.
5. Configure the Worker with the approved isolated target/publishable key and existing staging flag. Keep production-host refusal; do not bypass it to test.
6. Rehearse identity, phone, draft, registration suppression, mandatory manual completion and confirmation/replay with synthetic fixtures. Enable any provider-specific verification or bank-application setting only under separate explicit owner authorization.
7. Obtain separately authorized physical Android/merchant evidence for the real ₹1, provider-returned PhonePe/Google Pay/Paytm links, web QR, discovered bank details, explicit confirmation and refunds. Readiness checks alone are not this evidence.

## Status compatibility

The Worker understands backend-provided cancelled/expired states, but does not cancel a session or infer a closed payment from app return. The existing Admin schema currently uses its existing failed/rejected/unknown states; link expiry is shown separately while status remains authoritative. Any new provider lifecycle mapping belongs in the Admin contract, not a client-side transition.

## Remaining blockers

Private hosted Admin installation/configuration and trigger-chain verification are not supplied here. No genuine merchant/₹1/refund or physical-device result is claimed. The provider implementation expects the existing live credential format; do not substitute test credentials or relax that check. No new release APK is generated until the backend integration is ready and approved. Production activation, publishing, migration execution and payments remain separately approval-gated.
