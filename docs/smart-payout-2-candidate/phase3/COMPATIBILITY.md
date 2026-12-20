# Phase 3 — authoritative Admin compatibility

20 December 2026. Owner-identified Admin commit: `86b133de`. Worker starting commit: `cccf5462`.

## Exact package adopted

`Smart-Payout-Phase2-Handoff-20261220.zip` supplied by the owner. Archive SHA-256: `7dbdeb36f4c0b33d869e5aba38c442ba8d245d710b814708216a525d4a635f3a`. Contract **smart-payout-worker-v2**; policy **smart_booking_v2**. Canonical proposed read RPC:

`get_my_smart_payout_contract(p_booking_cursor bigint=null, p_payment_cursor uuid=null, p_limit integer=50, p_revision text=null)`.

No transport or production RPC invocation is added. No SQL is installed. The Worker imports the verbatim Admin `shared-source/smartPayoutPhase2.ts` as `src/lib/smartPayoutPhase2.ts`. The supplied strict validator and all 37 aggregate/individual fixtures are unchanged. JSON Schema draft 2020-12 is retained as the shared definition. Earlier `worker-smart-payout-v2.1` and `smart-payout-proposal-v1` response parsers have been retired from runtime source; prior Phase 1/2 reports remain historical evidence, not current specifications.

All requested sources are present: WORKER-INTEGRATION.md, worker-v2.schema.json, fixtures.json, 37 individual files, 007_worker_contract.sql, and shared semantic validator. The handoff includes generator and Admin tests; reference copies are not rewritten to hide their original project imports. No missing required source is invented.

## Before/after matrix

“Before” refers to the earlier handoff reviewed by the Worker, not to latest Admin behavior. Earlier findings must not be reported as current blockers.

| Area | Earlier handoff / Worker proposal | Latest Admin handoff and Phase 3 result |
|---|---|---|
| Contract version | Independent Worker additive proposal | Single smart-payout-worker-v2, exact shared strict parser; resolved |
| Session identity | Proposed worker_id binding | Opaque session-bound account_key, server requires JWT session_id and own workers.user_id; memory-only first-response binding, logout/switch discard; resolved in source, genuine hosted sessions unverified |
| Revision | Missing in earlier Admin shape | Required revision, SQL refuses changed p_revision; merge rejects changed global snapshot; resolved |
| Server lease | Missing in earlier Admin shape | server_now, valid_until, two-minute lease; monotonic elapsed preserves first fixture origin even after returning; resolved |
| Booking pagination | Proposed extension | Ordinal-descending keyset, next_cursor and global total_records; resolved |
| Payment pagination | Proposed extension | UUID-descending keyset, independent cursor; visible timestamps sorted separately; resolved |
| Exact membership | Not complete in earlier response | Full amount/booking_id/obligation_id/active membership even off booking page; shared independent sums and loaded-booking checks; resolved |
| Prior attempts | Worker success-state inference | Explicit active allocation; cancelled-unsent prior membership retained, no active duplicate; resolved |
| Authorization | Earlier flags not identical | Independent feature/collection/execution flags preserved verbatim; execution requires both other flags; resolved |
| Financial summary | Four proposed balances | Seven mutually exclusive categories plus recorded_total; no addition of forecast or duplicate memberships; resolved |
| Historical progression | Earlier question | Certified completed count supplied; null when uncertified; never inferred from payout successes/raw rows; resolved contract, historical certification remains Admin work |
| Exactly 3/10 | Old boundary questions | Next plan daily at 3, weekly at 10; original booking classification separate; resolved |
| Original classification | Earlier bank candidate overwrote classification | Immutable plan and separate settlement_route; accepted-bank fixture retains original instant plan, uses bank_daily route; earlier blocker resolved |
| Processing times | Worker proposed inferred stages | Explicit times only; OFF fixtures have null times, unknown/processing/held have no invented countdown, approved retry labelled separately; resolved |
| Readiness | Proposed bank object | bank/passbook status and bank_daily_eligible; OCR/upload never activates; resolved |
| Actions/reasons | Proposed free-text holds | Exact safe action/reason enums localized individually; owner-settled never described as still awaiting payment; resolved |

## Active and inactive fixtures

35 fixtures have feature authorization OFF, and are tested unchanged. `collection-authorized-execution-off` has feature and collection ON, execution OFF. `future-approved-scheduled-spec-only` has all three ON and is explicitly an Admin-authored future synthetic specification. Those original flags are never changed by Worker code. `distinct-approved-retry-spec-only` retains all flags OFF and supplies a distinct approved retry time; it is not labelled as ordinary processing or bank credit.

The separate preview may display validated OFF fixtures read-only with a sample banner and exact flags. The production adapter returns inactive fallback; production bootstrap never imports or mounts this preview. An inactive production reply is never converted into an active one. No raw fixture timestamps are renewed on refetch.

## Genuine remaining gaps — not the earlier blockers

1. Hosted activation, certified historical enrollment and genuine two-session/old-new Worker compatibility remain owner-controlled staging work, as stated by Admin. No live candidate RPC is called.
2. Current contract does not include a provider reference/UTR. Worker displays no invented reference. Admin must provide an approved additive field or confirm references stay unavailable.
3. No approved passbook grace deadline or notification event/dedupe contract is included. No grace countdown or live message is invented.
4. The 37 fixtures provide a single off-page pagination sample, not its continuation pages. The adapter supports same-revision merging and rejects replay; the preview explicitly says further Admin fixture pages are needed rather than inventing a second page.
5. The supplied synthetic SQL rehearsal response additionally validates 31 bookings and 5 payments, including original weekly classifications rerouted to bank_daily with null processing time. No exact fixture contains a combined daily+weekly Saturday transfer or an original **weekly** obligation safely upgraded to an authorized next daily bank time. UI supports distinct routes and full membership, but those specific scenarios need shared Admin-labelled inputs before verification can be claimed.
6. Actual Android camera/gallery, installed language voices/audio focus, native back and physical small-screen behavior remain device checks. Browser speech is simulated, not Android voice evidence.

## Exact additional fixture requests for Admin

Please supply explicitly labelled synthetic files using this same contract, not another version:

- `mixed-daily-weekly-saturday-payment.json` (one complete transfer with both original classifications).
- `bank-upgrade-weekly-original-daily-route-scheduled-spec-only.json` (immutable weekly plan, safely rerouted bank obligation, approved daily time; include claimed/unknown old UPI counterpart without rerouting).
- `paginated-membership-off-booking-page-bookings-page-2.json` and `paginated-membership-off-booking-page-payments-page-2.json` (same account/revision/global totals and correct independent cursors).

For future grace/messages/reference support, coordinate approved additive definitions first; do not construct unknown fields locally.
