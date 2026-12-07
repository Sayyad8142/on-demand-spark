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

## Live re-check after Admin c5d4d827 (7 Dec 2026, read of deployed SQL)
- `payout_v2_status`: `instant_rail` = `cashfree_` + setting (now `neft`), `transfer_method` = `NEFT`, `policy_display` = `cashfree_fresh`, next expected "Next daily 8 PM IST bank payout (NEFT)". App shows NEFT.
- `get_my_payout_info_v1` (revision 3): top-level `transfer_method`/`instant_rail`/`instant_used`/`instant_remaining`; items still have no per-payout method (no requested/actual fields). App shows no method on items rather than applying today's NEFT setting to history.
- `get_my_payout_history`: unchanged, no method field.
- App reads `actual_transfer_method` first, then `requested_transfer_method` (labelled "Requested transfer method") when Admin adds them.
