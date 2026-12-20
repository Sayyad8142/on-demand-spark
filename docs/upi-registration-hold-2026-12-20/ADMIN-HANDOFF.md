# Admin coordination: UPI collection and temporary payout hold

## Scope
Preserve `smart-payout-worker-v2`, policy `smart_booking_v2`, and `get_my_smart_payout_contract()`. Do not activate UPI execution, install migrations, submit documents, notify workers or transfer funds. Owner is resolving RazorpayX subscription renewal and states the existing IDFC allowance will be **150 UPI transactions per month after activation**. This is an owner-stated provider constraint, not verified provider approval; do not treat it as a daily allowance or implement it on the Worker client.

## Worker preparation
The existing unchanged `collection-authorized-execution-off` fixture supports local UPI-only registration review and the temporary message. No financial schema extension was made. Worker mapping requires feature authority, execution OFF, accepted UPI, UPI method, no eligible bank, `execution_not_authorized`, and pending/held status. Collection OFF still prohibits new registration, but does not hide the explicit hold of an already accepted UPI worker. Paid, processing, unknown, reconciliation and returned outcomes keep their real meanings. A hold never reroutes an obligation or changes a completed booking's original plan.

Message, also supplied through tap-only English/Hindi/Telugu speech:
> Your earnings are safe. UPI payouts are temporarily unavailable. Update your bank account details to receive eligible bank payouts.

## Exact requested source/handoff
1. Updated **WORKER-INTEGRATION.md** specifying how an OTP-verified new registrant, before an own worker row exists, obtains session-bound UPI collection authority. The Smart financial RPC is an existing-worker contract and cannot be assumed to authorize pre-registration. Define freshness, account switching and OFF/unavailable behavior. No new client-defined response is proposed.
2. Authoritative registration source and fixtures for `register_worker_v2(..., p_upi_id)` with bank fields NULL, server syntax validation, independently authorized collection, explicit UPI outcome/readback, verified-phone binding and unchanged worker approval. An OK worker registration must not be presented as a saved/verified UPI when the server ignored it. Include disabled-collection and stale-authorization outcomes.
3. Authoritative temporary-hold fixtures with nonzero exclusive earnings, accepted UPI, collection ON, execution OFF, no promised processing/retry timestamp, and the approved reason/action semantics. Confirm whether the existing `execution_not_authorized` mapping above is the approved temporary-hold state. Do not silently substitute the legacy `UPI_PAYOUTS_TEMP_DISABLED` free-text rule for the frozen contract.
4. Approve how this temporary display can be adopted independently of the inactive three-stage payout rollout, preserving normal Cashfree readers, schedules, eligibility and payment history. If a strict opt-in capability is necessary, supply its exact validator and examples rather than asking Worker to extend the financial base.
5. Provide authorized staging session/device acceptance evidence: UPI-only registration, rejection without silent loss, accurate pending/held earnings, normal booking acceptance/completion, bank update and eligible existing Cashfree payment continuity. No real payment or live notification is requested here.

## Evidence read, not live certification
Dashboard read-only snapshot `d4a604be` was inspected. The November optional-bank registration source can conditionally store `p_upi_id` but returns only bank registration metadata. The December IMPS policy source disables `save_my_payout_upi`. These are source observations, not a new query or a certification of current deployment state. No hosted financial RPC was called.
