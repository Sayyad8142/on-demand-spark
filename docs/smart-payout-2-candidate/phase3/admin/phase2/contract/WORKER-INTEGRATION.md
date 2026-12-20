# Shared financial API v2 — Worker integration

Canonical proposed RPC: `get_my_smart_payout_contract(p_booking_cursor bigint=null, p_payment_cursor uuid=null, p_limit integer=50, p_revision text=null)`. No worker/account ID accepted. Supabase Auth maps through `workers.user_id = auth.uid()::text`; active JWT `session_id` required. `account_key` is an opaque per-worker/per-session digest, not a payment identifier or authorization secret. Bind cached replies to the current authenticated session; discard on logout/account/session change. First successful response establishes the key in that session; do not derive a worker ID on-device.

One response contract: **smart-payout-worker-v2**. One business policy: **smart_booking_v2**. `smart-payout-proposal-v1` is retired: it incorrectly labels exactly 3 completed as instant and exactly 10 as daily. `smart_booking_v2` was a policy, not a strict Worker response version; the previous Admin shape exposed notes and unbounded arrays and is NOT the Worker API. Admin overview/profile remain separate role-checked APIs.

## Required direct adoption
Use `worker-v2.schema.json` (JSON Schema draft 2020-12), `fixtures.json` and the pure validator in `src/lib/smartPayoutPhase2.ts` as the shared definition. Replace the old proposal's strict parser, do not adapt by silently accepting unknown fields. The Worker snapshot inspected is commit `11722c94`; no Worker files were modified here. The uploaded handoff and current source were both reviewed.

Fields cover identity/version/revision/server lease, three distinct authorization flags, masked method registrations, selected route and next eligible booking plan, certified count (null if uncertified), remaining opportunities, actual successful transfers, exclusive financial categories, readiness, safe reason/action codes, immutable original classifications plus distinct settlement route, exact full payment membership and independent paged histories. All INR amounts are integers in paise, no floating rupees. All timestamps include UTC offset. Summary totals are global for the worker, not page totals. Count/progression never comes from raw earning rows or payout successes.

## Boundaries and routes
| Certified completed | Next eligible booking plan | Last boundary earning |
|---|---|---|
| 0–2 | upi_instant | booking 3 instant |
| 3–9 | upi_daily | booking 10 daily |
| 10+ | upi_weekly | booking 11 weekly |
| Accepted bank/passbook/ownership/Cashfree readiness | bank_daily from first booking | independent of count |

Accepted-bank upgrade changes `settlement_route` only, preserving original `plan`. Unsent prepared allocations can be explicitly superseded when never claimed/reserved/submitted; original records and inactive membership remain. Processing, unknown, claimed and owner-settled transfers never reroute. Payment failure never decrements count.

## Exclusive summaries
One obligation is in exactly one of pending, processing, paid, held, returned, manually_settled or reconciliation_pending. Owner ₹911 is manually settled despite legacy failed/prepared labels. Historical ₹7,681 is reconciliation_pending, not spendable. `recorded_total_paise` equals the seven categories; **not** provider balance. Returned is reopened liability, never counted as paid. `actual_successful_payout_count` counts current provider-confirmed paid transfers, not earning rows; an original returned payment no longer counts as successful. Daily/weekly forecasts are not additive balances.

Global status precedence: reconciliation_pending > processing > held > returned > pending > paid > manually_settled (empty = pending with no countdown). Display category breakdown even when global status summarizes mixed obligations.

## No misleading timers
This inactive reader returns null processing/retry times everywhere. An approved active successor may return a future processing time only for actionable authorized pending/prepared amounts. Never show a countdown for unknown, pending approval, already processing, returned or held originals; only a separately authorized future retry time permits a distinct retry label, not a credit promise. Server lease is two minutes; use elapsed monotonic device time, refresh at expiry, never infer payment success.

## Pagination consistency
- Bookings order by immutable ordinal descending; use returned `booking_page.next_cursor`.
- Payments order by UUID descending (stable keyset, **not chronological order**); sort visible timestamp locally if needed, without changing server pagination. A future chronological `(created_at,id)` contract requires a new cursor specification.
- Send first page `revision` for every subsequent page. If changed, discard pages and restart, do not merge snapshots.
- Each payment contains FULL membership even if the related booking is absent from this booking page. Validate membership sum independently; only cross-check loaded bookings. Inactive prior-attempt membership may repeat; one active allocation per obligation is allowed.
- `total_records` is global. Fetch until next_cursor null. Do not require all payment members on each booking page.

Schema validation is necessary but not sufficient. Run the semantic validator for exclusive totals, thresholds, session binding, duplicate active allocation, bank readiness, safe schedules and full membership sums. Do not expose provider account IDs, private evidence or Admin notes. Reasons/action codes are safe enums; localize them without guessing transfer outcomes.

## Remaining API constraints
Feature, collection and execution flags remain false until separately approved activation. A real account cannot use this candidate to send money, register a beneficiary or submit a production passbook. Genuine two-account, old/new Worker and hosted session tests await owner-controlled staging. Tested SQL output is synthetic local PostgreSQL, not production data. Certified source enrollment and live pagination load are separate blockers.
