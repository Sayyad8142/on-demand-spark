# Didi Now Worker payout revision — Phase 1 audit and implementation plan

## Scope and approval boundary

Audit date: 28 December 2026. Worker source reviewed: `f9dd5b7c`; current read-only Admin Dashboard snapshot: `0a0f8512`. The connected production backend was inspected through SELECT-only catalog/configuration queries. No production code, schema, secrets, payout settings, jobs or financial data were changed. No transactions, SMS, deployment, APK generation or regression tests were performed. This is a proposed revision, not an activated policy.

## 1. Current implementation status

| Area | Confirmed current behavior | Required change |
|---|---|---|
| Registration | `Auth.tsx` sends Supabase phone OTP; `OtpVerify.tsx` verifies it before onboarding. Installed `register_worker_v2` permits all bank fields to be absent and verifies the authenticated phone, duplicate phone/login, name, services and community. | Retain OTP and approval protections; make optional bank setup the normal journey rather than an error fallback. |
| Skip | `BankOptionalRegistration` permits explicit bank-free registration only when the server says `bank_required:false`. The installed configuration currently says false. | Label it **Skip for Now**, prominently alongside Scan and Manual; show the exact requested reassurance. Never discard partially entered details without an explicit choice. |
| Secure draft/manual registration | Worker uses `worker-bank-onboarding` prepare/current/save_manual/confirm_manual/complete. Current Admin source contains a provider-independent candidate, but its installation document says nothing is installed. Live `registration_private` and `worker_registration_*` operations are absent. | Approve and coordinate installation of the existing Admin candidate, not a new backend. Check exact reply compatibility before Worker adoption. |
| Bank form and scanner | `BankDetailsForm` places `PassbookScanCard` above the fields. Local OCR supports camera/gallery, editable extraction, conservative digits, leading zeros, confirmation/paste, IFSC format and public branch lookup. | Reuse these; retain review before save. No paid ownership verification or automatic scan submission. |
| Existing-worker bank saving | `submit_my_bank_details` is authenticated, validates fields, returns masked state and sets `bank_details_verified:false`. Bank-change triggers request Cashfree beneficiary registration. | Preserve secure saving, distinguish saved details from payout readiness, and coordinate revised backend reassessment. |
| Work eligibility | Worker bank readiness is display-only; live `require_bank_beneficiary_for_dispatch:false`. Independent Admin approval and availability remain required. | Preserve all non-bank booking restrictions; prove missing bank never becomes a new work gate. |
| Earnings | Existing `worker_earnings`, summaries, paginated history and unique booking IDs are reusable. The current recording chain runs through completed/financially eligible booking payout creation and depends on programme/hybrid gates. | Verify complete ledger accrual for no-bank workers without executing transfers; do not assume every completion is payment-eligible. |
| Current payout policy | Live `instant_limit:10`, settlement time `20:00:00`, Cashfree method `neft`. `_imps_instant_tx_used` counts today's IST entitlements with paid/in-flight statuses, not lifetime eligible completions. | Introduce the approved new-worker cohort and lifetime eligible-booking ordinal within the existing engine. Changing the global limit to five is insufficient and would affect existing workers. |
| Provider settings | Cashfree programme and auto-payout configuration flags are true; RazorpayX is false/owner-held; UPI live execution is false but UPI collection is true. | Separate verification availability from payout execution. Do not assume all financial execution is OFF or change flags during this phase. |
| Payout history | Existing history/detail readers retain provider, destination, status, amounts, dates and genuine references. Paid display requires server confirmation including a valid paid timestamp. | Simplify current-policy statuses without overwriting historical method/provider records. |

## 2. Reusable functionality

Retain Supabase Auth phone OTP, verified-session identity, duplicate protection, worker approval, account recovery and existing booking rules. Reuse the local passbook scanner and `BankFields` validation, `submit_my_bank_details`, masked account reads, earnings ledger, payout records/items/events, unique booking constraints, cutoff/scheduling helpers, idempotent claims and status reconciliation. Reuse account-keyed refresh through `refreshPayoutReads`, Profile navigation, and existing English/Hindi/Telugu resources.

The IFSC lookup currently uses a public Razorpay branch directory. It sends only IFSC and is not a Razorpay payout, beneficiary or ownership-verification call; retain it unless the owner also wants this directory replaced. “Passbook upload” means selecting an existing image for local recognition, not uploading bank documents to a server.

## 3. Screens requiring modification

- Registration bank step: three explicit actions, **Scan Bank Passbook**, **Enter Bank Details Manually**, **Skip for Now**. Scanner remains at the top. Remove recommended UPI/RPD/Penny Drop choices from ordinary onboarding.
- Confirmation/completion: optional bank outcome and masked manual confirmation; registration success does not mean bank verification or immediate work approval.
- Account/Profile and Payment Details: a clear Bank Account Details entry, secure add/edit form and saved/not-added/correction/readiness labels. Hide active UPI editor and verification-payment controls.
- Earnings: today/week/month, total unpaid, On Hold, Pending Payout, Processing, Paid and failed-transfer information; prominent **Add Bank Account** when missing. Display only server-authorized first-five progress for the new cohort, then the daily 8 PM message.
- Payout History and booking payout labels: On Hold/Pending/Processing/Paid/Failed, recorded date/reference/UTR, Cashfree NEFT for new-policy records. Preserve historical RazorpayX, UPI, IMPS, cash and reversal facts.
- Existing setup reminders and payout guidance/audio/notifications: update conflicting wording in all languages without changing delivery or booking priority.

Required registration message:

> Don't have your bank details now? You can start working. Your earnings will be held safely until you add your bank account.

Existing approval requirements still apply; this message does not promise immediate approval.

## 4. APIs and backend dependencies

Admin owns all financial changes and the existing engine. Coordinate these exact surfaces:

1. `get_worker_payout_onboarding_config`: preserve authoritative bank optionality; stop current-policy UPI collection without turning off unrelated integrations.
2. `register_worker_v2` and staged `worker-bank-onboarding`: optional blank-bank completion, explicit manual candidate confirmation, verified phone, duplicate protection, pending approval and idempotent recovery. Current Admin candidate uses private applicant drafts, not active workers, and rejects provider session completion.
3. `get_my_bank_details` / `submit_my_bank_details`: basic field validation, masked responses, server editing permissions, no Penny Drop/RPD or false verified label. Preserve beneficiary provisioning required by the existing payout engine as a separate server concern.
4. Completion/ledger path (`_create_worker_payout_core`, `_hybrid_record_earning`, `_imps_reserve_completion`, `_v2_reassess_worker`): persist eligible earnings exactly once, maintain bank-missing holds, derive a durable lifetime eligible-completion ordinal for the activated cohort, and prevent provider calls while bank is missing.
5. Bank-change/reassessment path (`trigger_cashfree_beneficiary_sync`, `v2_reassess_on_bank_registered`): reclassify only bank-dependent unsent holds after accepted details, preserve other holds and old submitted/uncertain destinations. Distinguish pending payout eligibility from beneficiary readiness to execute.
6. Existing claim/initiation/daily-batch and Cashfree status handlers: first five eligible completed bookings initiate immediately only with bank and server readiness; booking six onward joins the 20:00 IST cycle. Failed attempts never alter the ordinal. All attempts remain idempotent and provider-confirmed.
7. `get_my_payout_v2_status`, `get_my_payout_summary`, `get_my_earning_summary`, `get_my_earnings`, `get_my_payout_history`, `get_my_payout_info_v1`, `get_my_payout_v2_breakdown`: additive versioned cohort/progress/current-plan fields and unambiguous balances; retain old callers and historical records.
8. Secure cutover: effective SELECT on the raw bank account column is currently true for anon and authenticated roles; RLS is enabled and scopes worker reads, so this does not establish anonymous access to worker rows. Nevertheless own-row raw-column access conflicts with masked-only responses. Admin must coordinate restricted raw-column grants, approved masked readers and protected writes across Worker/User/Admin before release.

Do not deploy Admin-owned functions from the Worker project. The current Admin registration package and earlier Cashfree sandbox package both target `worker-bank-onboarding`; its installation instructions explicitly require rebasing rather than installing both unchanged.

## 5. Conflicts with previous policy

- Mandatory-bank onboarding and preferred ₹1 verification are replaced by optional scan/manual/skip.
- Ten per-day entitlements and successful/reserved payout counters are not the requested five lifetime completed-booking opportunities.
- Previously proposed Smart Payout UPI instant/daily/weekly stages and bank daily-only rules conflict with this revision. The isolated candidate stays inactive, not repurposed into a second engine.
- Proposed RazorpayX-primary routing conflicts with new-cohort Cashfree NEFT. Do not rewrite previously submitted, claimed, uncertain or historical payments.
- Current pending totals include held/failed subsets. UI must not add these again. Admin must supply either disjoint pending/held buckets or explicitly defined subset semantics.
- Saving formatted bank details currently does not by itself satisfy Cashfree beneficiary and worker-approval execution readiness. Pending reclassification must not falsely announce ready/paid.
- Existing retry/backlog jobs and flags are mixed; do not globally resume or stop them as an incidental policy change.

## 6. Proposed implementation sequence

1. Resolve activation date/time, existing-worker treatment and delayed-bank first-five settlement interpretation; freeze the versioned Admin contract.
2. Prepare Admin changes in the existing backend with execution held for new-policy development. Preserve ledger IDs, policy membership, historical destinations and worker linkage. Add only schema/metadata necessary for durable cohort membership and ordinals; reuse suitable existing records where possible.
3. Finish secure registration candidate compatibility and masked bank-read cutover. Separate bank saving from verification; keep OTP/approval safeguards.
4. Update Worker registration, Account/Profile and Earnings/Payout History screens using shared bank forms, server totals/progress and current-policy language. Hide verification and UPI payout controls, not unrelated integration code.
5. Run new/affected payment-free tests and phone-layout/language checks. Validate exact Admin replies using isolated fixtures, not live transactions.
6. Present implementation evidence and coordinated installation/rollback steps for explicit approval. Only after separate deployment approval apply Admin changes and release Worker source. Any genuine financial acceptance requires separate authorization.

Rollback restores prior readers/routing for future unsent work; it must not delete earnings, reset ordinals, erase cohort history, reverse paid transfers or reroute an unknown attempt.

## 7. Testing and acceptance criteria

No tests were run during this planning-only audit. The following are the required affected checks after approval:

- Fresh signup via scan/manual/skip with both verification providers OFF; valid/invalid/expired OTP, duplicate phone/login, pending approval and existing-worker login unchanged.
- Draft recovery, lost completion response, double taps and account switch: one worker, one confirmed candidate, no discarded private data or other-account access.
- Scanner partial extraction, uncertain digits, leading zeros, photo/gallery, pasted/copied confirmation, edited mismatch, malformed IFSC and failed branch lookup; explicit review required; no document upload or verification request.
- Approved worker without bank can receive/accept/start/complete eligible bookings; earnings persist once and display On Hold; zero Cashfree/Razorpay beneficiary/transfer calls while bank is absent.
- Save/update accepted bank: only eligible bank-dependent holds move to Pending; other holds remain; no duplicate earnings or client transaction initiation; historical/submitted destinations unchanged.
- Lifetime eligible completions 0–6, cross-day rollover, simultaneous completion, retry/failure, cancelled/rejected/expired/incomplete bookings and payment eligibility boundaries. Failed payouts never reset count; booking five is immediate, six daily.
- Cohort immediately before/at/after approved activation; existing workers stay on their approved policy.
- 20:00 IST cutoff and delayed bank addition; server-confirmed plan/next cycle only, no promise of bank credit time.
- Reconcile unpaid/pending/held/processing/paid/failed without overlap; history pagination, UTR evidence, pending provider responses, failed and unknown outcomes.
- Small screens, large text, keyboard/focus/status announcements and all three languages; no bank values in console/analytics and masked saved responses.

## 8. Blockers and owner decisions

1. Exact activation timestamp in IST and definition of newly registered (recommended: server-confirmed completed worker registration at or after activation).
2. What existing workers should retain; recommended: no automatic migration of their policy or past obligations.
3. For a worker who completes bookings 1–6 before adding bank details, do held bookings 1–5 receive immediate initiation after adding bank, with six onward daily? Recommended: preserve the original booking ordinal/classification, subject to server eligibility and execution readiness; never grant five fresh slots upon bank addition.
4. Admin-approved additive payout contract, cohort/ordinal implementation and reconciliation evidence are required. No current API proves the new first-five policy.
5. Admin registration candidate installation and legacy bank security cutover are not complete. Staged source is not hosted readiness.
6. Physical Android scanner/registration and genuine Cashfree NEFT acceptance are not verified by this audit; payment tests await explicit financial approval.

No new project, database or independent payout engine is proposed. Implementation and deployment wait for explicit approval.
