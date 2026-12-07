# Worker App — NEFT payout compatibility (7 Dec 2026)

## Live Admin backend (read-only check, 7 Dec 2026)
- `get_my_payout_v2_status` still returns `instant_rail: "cashfree_imps"`, policy `cashfree_imps_fresh`, `next_expected_payout: "Next daily IMPS cycle"`. No NEFT value is sent yet.
- `get_my_payout_info_v1` / `get_my_payout_history` items carry no transfer-method field. Stored `worker_payouts.payout_method` values: imps, upi, banktransfer, cash.
- Consequence: until Admin sends NEFT, the app shows **IMPS** (the server's truth), never NEFT.

## Worker App changes
- Accepts `instant_rail` `cashfree_imps` or `cashfree_neft`; reads optional `transfer_method`/`transfer_mode` (and `payout_method` on payout items). Explicit field wins; unknown → nothing shown.
- Instant card: "Used: X/10 · Remaining: X", transfer method, existing progress bar, new supporting text; daily card: next settlement (server time), transfer method, masked account, new supporting text. No bank-credit promise.
- Statuses added: Retry scheduled, Retrying, On hold, Admin action required, Paid in cash; "Bank registration pending" relabelled "Bank registration required". Paid / Paid in cash still need server `paid_at`. Unknown codes → Under review.
- Payment Details mode shows "Instant payout · METHOD" / "Daily payout · METHOD"; IMPS-only sentences made method-neutral.
- Booking ↔ payout matching unchanged (exact `booking_ids` / payout id; never amount or date).

## Not done — needs Admin contract
- Payout notifications for initiated / processing / retry scheduled / recovered / bank issue / daily scheduled: the live contract has only `PAYOUT_SUCCESS` and `BANK_REGISTERED`. New types need Admin to define payload names and send them; the app must not invent them.
- Admin should send `transfer_method: "NEFT"` (or `instant_rail: "cashfree_neft"`) in `get_my_payout_v2_status`, and `transfer_method` per item in `get_my_payout_info_v1`, plus new status codes (`RETRY_SCHEDULED`, `RETRYING`, `ON_HOLD`, `ADMIN_ACTION_REQUIRED`, `PAID_IN_CASH`, `BANK_REGISTRATION_REQUIRED`) if wanted. Server text "Next daily IMPS cycle" should change server-side.

## Safety
No payout calls, retries, routing, counter or paid-status writes from the app. No dispatch, availability, OTP, pricing or commission changes.

## Rollback
Revert the commit; older replies keep working with or without it.
