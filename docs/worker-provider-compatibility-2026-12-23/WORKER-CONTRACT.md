# Worker payout compatibility — additive proposal for Admin review

Status: source support prepared; not a new financial engine, not installed or activated. Canonical owner: Didi Now Dashboard, inspected read-only at `01b62c96`.

## Existing readers unchanged

- `get_my_payout_v2_status()`; no worker ID/amount/provider input.
- `get_my_payout_summary()`; server clock, current-programme balances and counters.
- `get_my_earnings(p_status,p_cursor,p_limit)`; complete own-session historical earning ledger.
- `get_my_payout_info_v1(p_limit)`; existing version 1, per-payout provider, destination, UTR and actual/requested method.
- `get_my_payout_history(p_cursor,p_limit)` / `get_my_payout_v2_breakdown(p_payout_id)`; own payout identity required.
- `get_my_bank_details()` / `submit_my_bank_details(p_account_holder_name,p_account_number,p_account_number_confirm,p_ifsc,p_bank_name)` remain canonical.
- `register_worker_v2` and installed `get_worker_payout_onboarding_config` / `save_my_payout_upi` unchanged.

## Backward-compatible V2 fields

Existing `cashfree_neft` and `cashfree_imps` rails remain valid; `razorpayx_imps` is a proposed additive bank-only value. Provider follows the confirmed rail. An optional explicit `provider` must agree with the rail or the answer is rejected. `execution_enabled` is the proposed provider-neutral boolean. When present, only literal true enables schedule display; explicit false overrides old flags. Without it, only Cashfree may use the existing `cashfree_execution_enabled`; a RazorpayX answer defaults to execution OFF. There is no implicit UPI, weekly or Smart policy adoption.

Admin must confirm these additive definitions before production adoption; the inspected live implementation still returns Cashfree fields. Future RazorpayX tests are synthetic compatibility evidence, not evidence of a live endpoint.

`bank_eligible`, `payout_mode`, all success/reserved/remaining/available counts, totals and timestamps remain exact backend values. The Worker never calculates or enforces instant eligibility. Successful lifetime counts may exceed ten while current daily remaining allowance is positive: mode remains what the backend says. No change to ten-per-day policy, 20:00 IST, commissions or booking amounts.

Schedule display requires literal execution ON, bank eligibility, non-held mode and no unresolved hold reason. Legacy per-earning expected dates are hidden because they lack these assurances. Payout/next-retry times also require this gate. Historical payment dates remain visible only with confirmed paid state. No guaranteed bank-credit time.

## Balances and historical earnings

V2 pending excludes processing; held and failed are subsets of pending. Unpaid contains pending plus processing. Never add held or failed again. Prefer V2 for current programme balances, older summary only when V2 is absent. Profile and Earnings total/today/month sum persisted `get_my_earnings` amounts across every cursor page with the summary's server timestamp for IST boundaries. Failed/held transfer earnings stay earned; earning-ledger reversed rows represent refunds and are excluded. Repeated cursor/row, interrupted page, account change or page limit fails closed instead of reporting a partial total. This is aggregation of persisted money, never recomputation from prices or commissions.

Existing reader lacks an atomic whole-ledger revision: concurrent money/status changes across pages are not fully detectable. Canonical all-time/IST-period earning summary with revision would remove pagination cost and this remaining limitation; do not add a competing Worker RPC.

## Historical payment evidence

Show each item's recorded provider, never the current programme provider. Show only recognised names Cashfree/RazorpayX; unknown provider is omitted. Actual/requested transfer method remains the existing `transfer_method_source` contract. UTR comes only from `utr` on confirmed paid bank records; generic `reference` remains Reference No., never a UTR. Processing/failed/reversed/unknown cannot become Paid from a date, registration result or filled progress.

## Beneficiary compatibility

No Worker RazorpayX registrar. Existing signup's Cashfree request is retained only after the existing status reader confirms a Cashfree bank rail. Missing/future RazorpayX replies do not call Cashfree. Canonical registration/bank submission and their Admin triggers own provider selection. Bank save never establishes ownership verification, provider readiness, or payout initiation.
