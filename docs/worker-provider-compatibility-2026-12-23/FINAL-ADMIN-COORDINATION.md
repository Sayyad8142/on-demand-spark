# Final additive Worker contract acknowledgement requested

Worker app code: `ab11f0ac`; final prior report `0de505a7`. Inspected Dashboard: `832a137d`. This handoff does not authorize deployment, installation, routing activation or transactions.

Admin remains the single owner of payout execution, beneficiary management, bank-version registry and financial decisions. Keep existing own-session RPC names; no Worker sender, provider registrar or competing migration is proposed.

## Confirm exact compatibility before Worker adoption

| Contract item | Existing Worker expectation | Required Admin evidence |
|---|---|---|
| Bank rail/provider | `instant_rail: cashfree_neft / cashfree_imps / razorpayx_imps`; optional `provider: cashfree / razorpayx` must agree | Exact own-session JSON and missing/unknown/conflict cases |
| Execution | `execution_enabled` literal boolean; RazorpayX missing means OFF; legacy Cashfree uses `cashfree_execution_enabled` only when generic flag absent | Independent provider-control/readiness evidence; OFF always hides schedule |
| Beneficiary | `bank_eligible` literal true plus existing bank status vocabulary; no inference from bank save | Current-version binding and pending/failed/ready fixtures; confirm `bank_setup_status` values remain compatible |
| Mode/counters | instant/daily/held; all counters and amounts server-supplied | Preserve ten per IST day, daily 20:00 IST, no weekly/Smart adoption |
| History | Recorded item `provider`, never current programme provider | Mixed Cashfree NEFT/IMPS and RazorpayX IMPS/history fixtures, unchanged destinations |
| Transfer method | `transfer_method_source: provider_confirmed / requested / recorded_cash / null`; actual/requested fields | Requested must never be labelled confirmed; unknown source stays unknown |
| UTR | Genuine `utr` only on PAID bank item with valid `paid_at`; generic reference stays Reference No. | Paid/processing/failed/reversed/unknown fixtures and bank-reference provenance |
| Money | Earned includes failed-transfer earnings; held/failed can be subsets of pending, processing separate | Canonical all-time/today/month earned summary, exclusive balances, IST server timestamp |
| Revision | Existing ledger lacks an atomic full-ledger revision | Admin-owned summary schema and stable same-revision pages; exact account/session binding, stale/mixed revision refusal |

Do not invent revision field names or implement the new summary until Admin supplies the canonical schema and fixture definitions. Current Worker ignores additive unknown fields; merely adding a summary/revision on the server does not mean this APK consumes it. Assess whether app code/new uniquely identified debug build is needed only after the final schema is approved.

## Security and retirement alignment

Worker retired **both** `extract-bank-details` and `create-worker-payout-account` in source with no-processing HTTP 410 handlers. This differs from the Dashboard handoff's extraction-only suggestion based on `6cf6fda8`. Prefer full retirement after old-client compatibility evidence; keep existing local OCR, `register_worker_v2`, `submit_my_bank_details`, `get_worker_payout_onboarding_config` and `save_my_payout_upi`.

Server must deny worker edits of all Contact/Fund Account/provider readiness fields, invalidate current mappings on bank version change, and retain immutable destinations/provider/claim for in-flight, submitted, uncertain and paid attempts. No auto-Cashfree fallback and no automatic reroute/retry after unknown outcomes. Existing workers never re-register; bank remains optional for work.

## Reply required from Dashboard project

Provide approved contract version/schema, immutable synthetic response fixtures, exact reader source fingerprints, test results, staging URL/transport requirements without secrets, and whether changes are source-only or installed. Confirm retirement choice and older-client inventory. Explicitly list sender/controller/router persistence, reconciliation, beneficiary security and financial activation gates still open.

This chat can inspect only a read-only Dashboard snapshot; it has not modified that project or obtained a final acknowledgement. Open the Dashboard project to apply this handoff there. No live financial test is requested.