# Worker correction handoff — 29 December 2026

Admin snapshot checked: `7cac1a96`. `worker-bulkpe-rpd-v1` and `bulkpe-worker-consent-v1` are unchanged. The attached contract is a byte-identical copy of the corrected Admin handoff, SHA-256 `3401b1fbceddc94aeedeb1b91853ff7b6307958c67be60639051bb6bf7371be0`.

## Worker behavior

- OTP → existing authenticated private draft → optional local Scan / Manual / explicit Skip → existing atomic registration → optional registered-worker Bank Account Details → existing availability/approval flow. No new bank-related work restriction.
- Cold starts query own `current` and verified `get_my_login_eligibility`; a missing/stalled onboarding endpoint cannot fabricate an existing worker or hang forever. A lost personal-detail cache offers explicit re-entry. The present Admin `current` contract omits personal fields; Worker does not invent them. Ordinary optional registration recovery additionally requires same account, `bank_required:false` and `not_registered` from the verified server.
- Manual bank input is submitted using the initiating account's JWT, with account-keyed single-flight locking, a same-account check before and after the capability read and write, and late-result rejection. Only `worker-bank-submission-v1` with `beneficiary_creation_on_save:false` and `ownership_verification_on_save:false` permits the existing writer. No new server operation or provider call.
- BulkPe uses `current`, consented `create`, then explicit `confirm {request_id,confirm_bank:true}`. No supplied worker ID; no raw bank input or provider secrets. Confirm recovery refreshes bank/payout reads once per account/request/confirmed timestamp. Fee/credit/confirmation evidence remain separate.
- An account-scoped server request-ID hint survives process closure (no link, token or bank data). A launch marker is released only when no app was opened; opened/unknown/timeout remains locked. Only the same provider-issued link can be retried; no replacement request/payment is created. The local 15-minute window hides the link and changes instructions without pretending to revoke the provider link.
- Failed/cancelled provider outcomes remain unresolved if absent from this contract. Do not invent success, cancellation or refunds on app return. No custom refund mechanism.
- Production creation/confirmation stays hard OFF; backend enabled replies cannot override Worker OFF.

## Required Admin installation / release gates

Read-only hosted checks in this turn found both `worker-bank-onboarding` and `worker-bank-verification` absent (404); `registration_private`, `worker_rpd`, `bank_privacy` absent. Ordinary roles still have raw bank-column SELECT privileges; this is a column-privilege finding, not evidence that anonymous users can read every worker row. `set_worker_payout_ready` still applies automatic approval/verification metadata to formatted bank/UPI input. Worker display and safe-submission checks are not a replacement for correcting these hosted rules.

Complete the canonical encrypted bank reader/writer, consumer/trigger and historical destination cutover in Admin against actual hosted definitions; preserve Cashfree payout/approval/booking policies. Install one provider-independent onboarding endpoint and the already-corrected BulkPe package with its SQL, Edge and Worker gates OFF. Confirm secure masks, no bank-save provisioning, audited key recovery, durable request ownership, independent callback reconciliation and provider worker-use eligibility before activation. No shared function was copied into the Worker deployment allowlist or deployed here.

The current `prepare` body remains `{action:'prepare',full_name}`; `complete` retains `service_types`, `community`, `session_id:null` and optional `manual_candidate_id`. Recovered confirmed manual candidates are preserved; no raw bank fields enter `complete`. A future version that returns personal draft metadata may remove explicit re-entry, but is not assumed by this candidate.

Physical Android checks still required: camera/gallery/cancel and local OCR, chooser/no UPI app, pause/resume, app/process closure, account switch, keyboard/large fonts in English/Hindi/Telugu, and matching signing/Play-version evidence. No genuine payment is authorized by synthetic evidence.
