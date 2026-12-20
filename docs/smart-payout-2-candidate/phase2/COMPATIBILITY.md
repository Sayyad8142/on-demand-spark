# Phase 2 — Admin contract compatibility

20 December 2026. Worker base: 11722c94. This is a read-only integration proposal, NOT an approved shared contract or production installation.

## Evidence reviewed

The owner supplied `smart-payout-v2-candidate-20261220.zip`, `worker-handoff/CONTRACT.md`, candidate SQL 001–005, rehearsal outputs and the Admin implementation report. `fixtures/admin-provided-worker.json` is copied unchanged from `evidence/worker.json` in that archive; it is synthetic Admin rehearsal evidence, not a real worker's financial data. The attached SQL was inspected, not executed or copied into Worker migrations. No production RPC was called.

## Existing fields retained

`policy_version=smart_booking_v2`, `feature_active`, `upi_active`, `server_timestamp`, `worker_id`, `payment_method`, `current_payout_plan`, certified lifetime eligible count, opportunity counts, success/pending counts, classification totals, next timestamp, bank-status evidence, action/hold/message, booking earnings and transfer history. The adapter maps these exact Admin names into private display names; it does not define or send a new financial API.

Admin SQL already uses `classify(eligible_count+1)` for the next booking. Its main-card boundaries agree with the owner: 0–2 instant, 3–9 daily, 10+ weekly. Booking ordinals 1–3 remain instant, 4–10 daily, 11+ weekly. History certification must include validated pre-launch completions. The Worker app never certifies or backfills history.

## Additional blocking SQL conflict

`candidate/002_progression.sql`, `smart_payout.upgrade_bank`, updates queued unsent obligations' `classification='daily_bank'`. This conflicts with the owner's Phase 2 requirement to retain the completed booking's original classification. Admin must preserve immutable original booking classification and, if approved, represent an execution-method/schedule change separately with audited evidence; the Worker project must not rewrite the SQL. `record_booking` also derives historic classification from the currently active destination, so the backfill source must certify original method/classification evidence rather than infer it from today's bank details.

## Required additive gaps — Admin must finalize

| Required field/behavior | Supplied candidate | Worker proposal (not approved) |
|---|---|---|
| Versioned envelope | Policy version only | `contract_version=worker-smart-payout-v2.1`, separate from policy version |
| Session account | Own-worker resolution in parameterless RPC; `worker_id` returned | Compare to worker derived from a verified session; no id argument |
| Snapshot consistency | No revision or lease | `revision`, `response_expires_at`; refresh/restart rather than mix revisions |
| Time | Server time and minimum due | Keep both; monotonic elapsed time expires response |
| Authorization | Feature and UPI-active false | Keep both; add separate `upi_collection_authorized`; never collect on OFF |
| Accurate summary | Lifetime classification sums, not financial status balances | `financial_summary` with disjoint pending/processing/paid/held integer paise; reconciliation remains Admin-owned |
| Overall payment state | Not supplied | `payment_status`, independent of next booking plan |
| Booking evidence | ID, ordinal, amount, classification, due, state, hold | Add original `completed_at`; retain original classification and state |
| Transfer membership | Amount/status/ref/UTR/destination/cycle only | Exact `included_bookings` with booking ID, amount and original classification; explicit recorded method and creation timestamp |
| Multiple obligations | Flat minimum timestamp | `settlement_obligations` with explicit eligibility, status, classification, amount, confirmed due; earliest eligible queued obligation must match top timestamp |
| Bank review | OCR/format/document/ownership/beneficiary/eligibility booleans | Add explicit pending/correction flags; approval must never come from OCR or upload |
| Grace | Absent | `passbook_grace {approved, deadline}`; backend-confirmed bank eligibility remains authoritative even at deadline |
| Pagination | Entire arrays; no cursors or parameters | Independent opaque booking/payment cursors, bound to session + revision; repeatable snapshot and error/restart contract. Keep RPC name; Admin decides backward-compatible parameters or versioned reader after review |
| Notices | Generic message only | Dedupe event ID, known message key, remaining count, occurrence timestamp; future live sender additionally needs account binding, expiry, attempt ordering and advance effective date |

The proposed fixture envelope documents these additions in `src/lib/smartPayoutAdmin.ts`. It is not falsely labelled Admin-provided. Admin must review and supply golden fixtures for active, inactive, partial/paginated, combined settlement, bank grace and provider failure/return states before adoption. The current Admin evidence correctly returns inactive fallback; forcing its feature flag on still fails required-field validation. Do not synthesize absent money, timestamps, expiry, revision or membership.

## Proposed enum mapping

Plans: `instant_upi→upi_instant`, `daily_upi→upi_daily`, `weekly_upi→upi_weekly`, `daily_bank→bank_daily`, `payment_details_required→unavailable`.
The supplied SQL additionally uses `owner_settled` and `historical_unknown` obligation states. The proposed adapter currently declines these until Admin defines a safe display mapping and disjoint financial summary treatment; it never converts unresolved historical liabilities into payable money.

States: `queued→scheduled`, `allocated/prepared→processing`, `reversed→returned`, `settled_offline→manually_settled`; approval-pending, unknown, processing, paid, held, review, failed and delayed stay distinct. Admin must confirm that prepared/allocated really mean processing rather than reserved/not initiated; this mapping is not certified against live providers. Manual settlement must explicitly use method manual.

UPI status refers to the recorded destination status, not an assurance of RazorpayX approval or collection activation. Resolve its final semantics with Admin. Unknown plans/states cannot authorize a display fallback plan; the adapter declines them.

## Safe behavior

Normal Worker builds never mount this candidate or invoke `get_my_smart_payout_contract()`. They continue the existing payout experience unchanged. In the separate preview, missing/inactive/expired/incompatible/uncertified replies show a neutral retained-experience notice without loading a real account. Account mismatch discards data. There is no transport in the adapter. The caller must use the real session-resolved worker if adoption is later approved.

A paginated snapshot has exact transfer membership independent of the visible booking page. Same snapshot pages can merge; changed revision, account, summary, time, duplicate IDs or active allocation duplicates reject. Failed/returned attempts can remain alongside later payments; balances never sum history attempts. Settlement time is initiation/processing, not guaranteed credit.

## Admin handoff acceptance checklist

1. Agree envelope version, additive fields, state semantics and cursor behavior without modifying the current sender.
2. Supply active/off golden fixtures; validate against both Admin and Worker tests.
3. Certify historical eligible completions, reconcile liabilities and preserve original classifications.
4. Decide passbook grace policy and explicit bank eligibility during/after grace; never delegate disabling payments to Worker.
5. Provide disjoint balances, exact attempt membership, actual method and provider evidence.
6. Define event dedupe/expiry/advance notice contracts; live notifications stay OFF here.
7. Rehearse on a restored production copy and check session isolation before owner-authorized calls/adoption.

NO-GO for contract adoption today: required fields and semantics remain unapproved. No functions, transfers, providers, migrations, production settings or publication changed.
