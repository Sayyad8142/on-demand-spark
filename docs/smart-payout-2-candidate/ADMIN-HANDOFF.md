# Smart Payout 2.0 — Admin financial API handoff

## Status and coordination

The read-only Didi Now Dashboard snapshot at **71f17d16** was searched for Smart Payout and booking-based UPI stages; no matching three-stage Worker contract was found. This is a source snapshot finding, not proof of live provider activation or absence of all uncommitted Admin work. No shared database writes, deployment, financial requests or provider activation were performed. Please implement/review in the Admin project after owner approval, not in Worker App.

The Worker candidate proposes `smart-payout-proposal-v1` in `src/lib/smartPayout.ts`. It is not an installed RPC and the candidate calls only invented fixtures. Agree a versioned contract before adapting any live reader. Do not reuse the old successful-payout counter as eligible-booking progress.

## Server-owned policy, not client routing

- UPI-only: first three eligible completed bookings have instant payout initiation; bookings 4–10 are consolidated daily at 20:00 Asia/Kolkata; from booking 11 consolidate weekly Saturday 20:00 Asia/Kolkata.
- Accepted bank AND acceptable passbook AND confirmed Cashfree eligibility: daily Cashfree NEFT at 20:00 Asia/Kolkata, independent of count. No guaranteed bank-credit time.
- Registration and otherwise eligible work remain possible without payment details. Earnings remain in the authoritative ledger; absence/failure of a method never silently forfeits money.
- Store the classification for each earning when assigned. Worker current plan must never rewrite an earlier daily earning into weekly or repay a previous earning.
- Worker identity is derived from the verified Supabase session; no worker ID in requests. Immutable internal earning IDs and payment membership, explicit revisions, cursor ordering and idempotency are required.
- UPI collection authorization, provider execution authorization and payout eligibility are separate flags. All OFF by default. Do not permit a saved historical UPI ID to authorize collection or transfers.

## Proposed read response

Refer to the exact strict schema for full types. Amounts are integer INR paise, counts are integer eligible completed bookings, timestamps include timezone. Required fields:

| Area | Fields |
|---|---|
| Identity/lease | contract, account_key (opaque session-bound key), revision, server_now, valid_until |
| Plan | method, plan, eligible_completed_bookings, instant_opportunities_remaining, bookings_before_weekly |
| Readiness | bank_status, passbook_status, bank_daily_eligible, upi_collection_authorized, upi_status |
| Financial summary | payment_status, pending_paise, processing_paise, paid_paise, held_paise, next_processing_at |
| Completed bookings | id, completed_at, earnings_paise, immutable plan, actual status, next_processing_at |
| Payments | id, amount_paise, at, actual method, plan, status, reference or null, exact booking_ids |

Balances must have documented overlap semantics (candidate displays separate server figures and does not add them). Processing timestamps describe initiation, never credit. Under processing/review/failure/held/returned status return null next_processing_at unless a distinct approved future retry field is defined. A partial/cursor response needs full reconciled membership and summary totals; candidate currently uses a bounded complete fixture, not production pagination. Define global status precedence when several payouts have different states. Return masked payment-method details, safe hold reason codes and action codes in the approved extension; do not expose full accounts.

Boundary semantics need explicit agreement: this candidate accepts completed-count 3 with the instant-stage label (zero instant opportunities), 4–10 daily and 11+ weekly. Owner wording also suggests a transition after three completions; Admin must specify whether the card describes the last completed earning or the next booking. The adapter must follow that agreed contract without calculating a plan locally.

## Registration/passbook contracts

Existing bank validation and local Camera/Gallery OCR are reused without financial writes in the candidate. A scan, matching account confirmation or successful upload is not ownership verification.

Before implementing submission, supply a verified-session bank/passbook endpoint, private bucket/destination, consent wording, MIME/size policy, owner-scoped access, retention/deletion policy, signed short-lived upload mechanism and documented provider/compliance verification. Preserve manual edits while recognition runs, confirmation reset on account edit, server editing locks, historical beneficiary references and submitted payments. Never send images to external OCR without separate explicit approval.

UPI validation must distinguish local syntax, server validation/registration pending, accepted, correction required and disabled. No ₹1 test transaction, beneficiary creation or direct provider calls from Worker. Changing methods/counts must not reset eligible booking progression. Existing UPI-only workers need advance communication and an explicitly versioned effective date before adoption.

## Notifications

Server sends only state transitions with opaque worker scope, event ID, effective time, expiry, plan revision and payment/earning references. Require a server deduplication key per event/worker/revision. Suggested events:

1. Advance policy-change notice with effective date and schedule.
2. First provider-confirmed successful payout.
3. One instant booking opportunity remaining.
4. Daily stage entered.
5. Approaching weekly stage (owner-approved threshold; do not invent it).
6. Weekly stage entered.
7. Upcoming Saturday settlement only with eligible unpaid earnings.
8. Bank verification completed; separate daily-bank activation only when actually eligible.
9. Payment successful, delayed, failed or returned.

No repeated unchanged bank-upgrade reminders. Existing Firebase/native payout navigation and dedupe remain authoritative; no new notification channel or client schedule is installed in the candidate. Localization must come from state values and selected language, not client financial inference.

## Financial and release verification required

- Restore production into an isolated environment; backup definitions, settings, balances, provider references, ledger and outstanding attempts. No mixed migration packages without review.
- Prove concurrency around booking thresholds, stable ordering, cancellation/refund/reversal eligibility, historical booking-count inclusion policy and missed/late completed events. Never infer history from payout successes.
- Ensure one earning can belong to only one currently payable settlement; retries and returned transfers use attempt-aware reconciliation without a second payment.
- Test insufficient provider balance, provider timeout/unknown outcome, holiday processing, after-cutoff earnings, bank changes mid-payment, manual settlement, suspended accounts and delayed webhooks.
- Reconcile paid/held/pending/processing to authoritative ledger/provider settlement; document retry policy and economics with verified provider terms.
- Verify two genuine sessions cannot read/change another worker's details, document or earnings. Preserve booking completion even when payout readers/notifications fail.
- Prove legacy Worker/Admin clients remain compatible. Approve UPI/provider collection separately, then approved reads, physical testing, gradual rollout and rollback.

## Requested Admin response

Provide the approved contract fixtures for all boundaries/statuses, schema/API references, staging results, financial reconciliation results, own-worker access tests, immutable classification rules, private passbook policy, advance-message plan, exact OFF flags, remaining approval requirements and rollback procedures. Do not activate or transact as part of this handoff.
