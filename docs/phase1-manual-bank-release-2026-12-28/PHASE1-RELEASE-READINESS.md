# Phase 1 consolidated release-readiness report

Date: 28 December 2026. Scope: mandatory bank onboarding through local passbook scanning/manual entry, with RazorpayX Reverse Penny Drop OFF. Existing Didi Now6 backend only. No new backend/staging project, genuine transaction, beneficiary creation, dispatch resumption, production deployment or APK generation.

## Decision

**Phase 1 is independent of Razorpay merchant activation, but is not yet production-installation-ready.** The manual registration contract and release-only Worker opt-in are prepared and payment-free checks passed against the exact latest Admin. The remaining blocker is the unfinished legacy bank-account security cutover and full hosted trigger/egress certification—not RPD activation. It would be unsafe to describe that cutover as complete or remove production restrictions now.

**The requested legacy cutover was not completed.** Admin45e48dac itself marks it unfinished, and this turn confirmed that anonymous and authenticated roles still hold full-column SELECT privileges on the legacy account. Exact row reachability additionally depends on RLS and needs certification. The Admin snapshot is read-only from this Worker project; changing its live readers/writers/exports would require coordinated Admin source work and separately approved installation. The package records concrete engineering gates, not a fabricated destructive migration. No existing account or financial record was changed to hide this gap.

## Exact candidate compatibility

- Admin: read-only checkout **45e48dac**, not 76f90eb1/06eefe4e.
- Worker: preserved **567f7f39**; its successful evidence **b78b6f80** was reused, not rerun. The release guard follow-up changes only the manual-only enabling condition and matching resume gates.
- Canonical manual API: OTP-authenticated `prepare {full_name}` → `current` → `save_manual {request_id,source,account_number,confirm_account_number,ifsc,holder_name,bank_name}` → masked `confirm_manual {candidate_id,confirm:true}` → atomic `complete {service_types,community,session_id:null,manual_candidate_id}`.
- Latest Admin retained this exact explicit flow. Its additional older-Worker `validate_bank/bank_details` adapter is not used by Worker567f7f39. No older Worker SQL/readiness proposal is stacked onto the latest Admin package.
- Draft/inactive identity, leading zeros, manual/scanned provenance, confirmed masked details and ID-only atomic completion match. No-bank and unapproved-actor completion remain refused. UPI service readiness is not a dependency for any manual action.
- Current Admin onboarding authorization remains a privacy-certified **single-actor pilot**. This report does not claim all-new-applicant rollout is already authorized or implemented. Broader activation requires an explicit reviewed scope rather than deleting that policy.

## Phase 1 release-only Worker correction

A separate `VITE_MANUAL_BANK_ONBOARDING=approved` opt-in permits the existing Didi Now6 HTTPS origin; it does not repoint the backend, grant a role, bypass OTP or manufacture backend readiness. The prior `VITE_BANK_VERIFICATION_STAGING` path stays unchanged for approved isolated testing. Manual release explicitly blocks the RPD transport, including when a conflicting staging flag is supplied.

Registration, post-OTP bank setup and the `/` and `/auth` recovery redirects share the same gate while retaining account-bound applicant metadata. Independent review found the two resume redirects still used the older staging-only gate; that mismatch was corrected and four new tests exercised the actual App gate source. Existing registered/other accounts still go to Home, not mandatory bank setup.

There was no UI redesign, language/resource change or payment-policy change. Existing local bank form/scanning, candidate confirmation, server validations and retry recovery remain intact. The standard worker bank detail reader stays masked, and no Worker path was changed to load a legacy full account.

## Legacy security cutover: exact unfinished scope

Current payment-free catalog check:

| Check | Result |
| --- | --- |
| Anonymous has full-account-column SELECT privilege | **true — unsafe, unresolved** |
| Authenticated has full-account-column SELECT privilege | **true — unsafe, unresolved** |
| `bank_privacy` installed | **false** |
| `onboarding_private` installed | **false** |
| Bank-dependent public/private function inventory | **43 current signatures/fingerprints captured** |
| Admin source bank-field references | **70 references recorded, not 70 separate vulnerabilities** |
| Six known dispatch jobs 16/17/26/37/38/48 | **all inactive; unchanged** |

`LEGACY-FUNCTION-GATES.json` and `ADMIN-CONSUMER-GATES.json` identify the exact current interfaces/source references. Ordinary Admin Workers/WorkerDetail/WorkerPayouts, beneficiary confirmation/recovery displays and general profile export still depend on full-account reads. Frontend tail-masking is not a security cutover. A simple column REVOKE cannot defeat a table-wide grant; blindly breaking SELECT * would break those consumers.

Remaining implementation must migrate together:

1. Masked allowlisted ordinary Admin/Worker readers and API egress, including nested/history/provider-error response fields. Preserve current session/role checks and existing-worker compatibility.
2. General profile exports must not emit full accounts. The privileged IDFC export must retain its authenticated Admin gate, full *transient server-side* destination, original workbook, exact account-version/batch/approval checks and access audit. Do not replace real destinations with masks or recompute financial versions from masks.
3. Encrypt the existing bank master with compare-and-swap/version pinning and historical decrypt keys. Account formatting, validation, duplicate matching and provider payload creation move into authorized server consumers. Client-supplied worker identity cannot authorize decryption.
4. Migrate every writer/trigger: existing worker bank submission, Admin edits, legacy registration, manual candidate completion, historical/retry/recovery and authorized provider consumers. Preserve the same current-bank version, replacement invalidation and immutable payout destinations. Do not erase valid accounts or financial history.
5. Replace full-table/explicit sensitive grants together only after compatible consumers are ready, with original safe-column grants/RLS preserved. Certify anonymous, other-worker, same-worker, authorized Admin and privileged-export cases in the full isolated dependency/trigger rehearsal.

These are engineering tasks, not tasks the owner must audit manually. The expand-phase encryption package is not represented as the completed cutover. No blanket rewrites, plaintext blanking, guessed decrypt adapters or unsafe grant rollback were applied.

## Preservation and containment

Existing worker bank values, payout amounts/policy/routing, ledger/settlement records, immutable destination snapshots and booking/cancellation logic were not modified. Preserved-source hashes and focused diffs are supplied. RPD stays OFF; no provider calls were made in the new integration tests. No beneficiary sender, financial endpoint or scheduler was deployed or invoked.

Latest Admin requires registration-operation controls contained before atomic completion. Do not apply a global Cashfree suspension/routing migration to satisfy that check: existing workers' payout functionality must remain unchanged. Incomplete/new pending applicants need narrow containment across bank-change triggers, direct senders, retry/recovery and preclaimed sends. The captured readiness guard protects pending onboarding records, but the complete hosted egress chain is not certified by these isolated checks.

## New checks only

**16 new checks passed**, in three focused suites:
- 3 exact Admin45e48dac payment-free integration scenarios, using its unchanged strict handler/domain code and real local AES-GCM/HMAC with synthetic RPC boundaries: manual and passbook-source completion on the existing backend with RPD OFF and provider credentials absent; unapproved actor/no-bank refusal.
- 9 manual-release guard checks: exact approved backend, authentication required, malformed/unapproved targets refused, OFF defaults preserved and RPD transport disabled.
- 4 actual App resume-gate checks: Phase 1 applicants recover from `/` and `/auth`; registered/other accounts are not forced into bank setup.

Platform typecheck/build and focused lint passed. The 3,030 regressions, previous 83 checks and completed UI/browser journeys were **not repeated**. No genuine OTP/device/provider/hosted full-trigger result is claimed. The new integration boundaries are synthetic, not a fully restored hosted database. The independent review's resume finding was fixed; no second review was needed.

## Installation and rollback

Exact ordered sources/configuration and holds are in `INSTALLATION-AND-ROLLBACK.md`, `PHASE1-CONFIGURATION.md`, `PAYMENT-FREE-PREFLIGHT.sql` and `RELEASE-MANIFEST.json`.

Installation order: pinned private originals/backup → complete legacy consumer/security cutover → narrow registration-egress containment → safe grant cutover → latest Admin `000` preflight, `001`, `003`, `004`, `006`, `007` → only authenticated `worker-bank-onboarding` and its shared imports → manual-only Worker configuration → separately approved, payment-free own-applicant rehearsal. No RPD payment/webhook endpoint deployment or wider payout migration is required by Phase 1.

**The legacy cutover hold has no executable completed migration in this package. Do not run the later installation steps until the concrete cutover implementation and full rehearsal pass.** This is why the source package is not labelled a final production installer.

Rollback: disable new manual onboarding first; keep RPD OFF, candidates/keys/applied accounts/history and unfinished-applicant protections. Apply latest Admin containment rollback `008` then `005` only after dependency comparison. Restore only pinned affected functions/endpoint configuration, never raw-account client grants, financial destinations, bank values, production-wide data or dispatch. Prefer new signup OFF to reopening exposure. Existing registered workers' work/payouts must remain available.

## Owner actions that genuinely require intervention

There is **no Phase 1 action required with Razorpay**: no merchant activation, ₹1 consent, RPD fee agreement, source-account or refund proof is needed for this phase.

1. Provide/authorize private access to the *existing* Didi Now6 deployed function/configuration originals and completed backup/recovery metadata through the authorized administrator/runner. Do not paste secrets, buy a new backend or restore over production. Current SQL/catalog reads were available; deployed endpoint/version/backup evidence was not certified here.
2. Approve secure manual-bank encryption/key-version/retention/access handling through that administrator if it is not already approved. Reuse existing managed secrets where suitable; encryption keys are not Razorpay credentials and must not enter chat/client/SQL. The administrator performs the configuration; the owner need not write code or review 43 routines.
3. Identify an authorized OTP test applicant and a physical Android test device for the final payment-free rehearsal. The administrator resolves the existing account privately. No genuine transaction or beneficiary is part of that test.
4. **After engineering cutover/containment is complete**, approve the exact installation manifest and initial manual-only actor/scope; later approve broader rollout/publication separately. Approval is not a substitute for unfinished engineering, and no production deployment is requested now.

Opening the Admin project permits the coordinated Admin source changes that cannot be applied to its read-only snapshot from this Worker chat; this is a workspace editing boundary, not a reason to create another project. The remaining cutover must be done by the implementation agent/administrator—not by the owner manually testing code.

## Phase 2 separation

Keep RPD execution, creation/application and transport OFF through Phase 1. Merchant activation, genuine provider-returned Android links/QR, ₹1/payment/refund/webhook evidence and Phase 2 activation approval remain deferred. Their absence does not prevent a secure, properly approved manual-only Phase 1.
