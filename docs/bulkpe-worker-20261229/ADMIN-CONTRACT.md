# Worker integration — worker-bulkpe-rpd-v1

Status: prepared, NOT installed or activated. The existing administrator pilot remains separate and unchanged. No request or real payment is authorized by this document. Worker source is not modified in this Admin project.

## Server-owned flow

Use the existing Supabase Auth session after OTP registration. This version supports a registered worker whose login maps uniquely through `workers.user_id`; it does NOT create a temporary booking-active worker during signup. Continue the existing provider-independent registration/manual-bank flow. A draft-applicant integration requires a separate verified canonical draft identity contract; do not substitute a worker ID.

When installed, call `supabase.functions.invoke('worker-bank-verification', { body })` with the normal authenticated worker session. Never send a worker ID, API key, raw provider response or service key. Every request validates the JWT through `auth.getUser`; browser RPC access to the service-only functions is denied.

1. `{"action":"current"}`: get capability, existing state, server consent text/version, masked results and provider charges. If `enabled` is false, show manual bank entry and no payment/create control.
2. Before consent display the returned English text, translated faithfully into Hindi/Telugu:
   > Bank verification requires you to manually pay ₹1 using your own bank account through UPI. We will retrieve your bank-registered name, account number and IFSC. No payment is made automatically. Provider charges or provider-required reversals may apply. Review the masked bank details and confirm before saving. You can use manual bank entry instead.
   ₹1 is the user payment, not a promise of total provider cost. Unknown charges remain Unknown; do not hardcode the pilot's ₹2/₹0.36 as future fees. Do not promise a refund or ownership certification.
3. Only after an unchecked-by-default consent and deliberate user action send:
   `{"action":"create","consent":true,"consent_version":"bulkpe-worker-consent-v1","confirmation":"I AGREE TO PAY ₹1 FOR BANK VERIFICATION"}`.
   Disable repeat taps while pending. No creation from render, polling, app resume or background tasks. The durable per-worker claim is created BEFORE the only provider create call; server reference and exact returned creation ID are saved. Unknown outcomes never permit a replacement request.
4. Render the returned validated `upi://pay` link only when state=`awaiting_payment` and before the server `authorization_ends_at`. Opening a UPI app must be a fresh user tap; never auto-open or initiate payment. Explain payment must come from their own consenting bank account. Do not append/change amount or destination.
5. The authorization is a **15-minute internal window**, not BulkPe link expiry. Provider expiry is Unknown. Removing a link from the app does not invalidate it with BulkPe or guarantee the provider blocks repeat payment. Do not encourage a second payment; expired/uncertain requests require reconciliation/support, not a reset.
6. Credit callback is independently reconciled automatically. Refresh `current` while the screen is visible, with bounded foreground polling or a Refresh control; pause polling in the background. Never recreate a request on reconnect.
7. Optional support inquiry: `{"action":"reconcile","request_id":"<server UUID>","credit_transaction_id":"<Credit ID>"}`. Creation ID is not the Credit ID. The reference/worker/window come from own server state, not client input. Unmatched/masked/incomplete bank evidence cannot verify. Actual ₹0 or ₹1 Credit amount is distinct from the ₹1 payment link and provider fees.
8. At `verified_candidate`, show only `masked_name`, `masked_account`, `masked_ifsc`, actual recorded `charge`/`gst` and a Confirm these bank details action. No full account/name/IFSC endpoint is provided. A user should check the account suffix and bank code against their own account; do not expose full data to make confirmation easier.
9. Only after explicit confirmation send `{"action":"confirm","request_id":"<server UUID>","confirm_bank":true}`. This rechecks ownership, restrictions and the bank version captured at consent, then invokes the **existing canonical encrypted bank writer** once in the same transaction. `confirmed` returns masked values only. Verified provenance remains in the request record; do not confuse it with Cashfree beneficiary registration/readiness.
10. Manual fallback continues through the existing `worker-bank-submission-v1`/onboarding and `submit_my_bank_details` APIs. Do not send manual data to BulkPe or make bank verification a condition for working. If the bank changes during verification, confirmation fails safely rather than overwriting it.

## Response contract

All responses are no-store. `current` returns `contract_version`, `state`, `enabled`, `can_create`, `payment_amount`, `manual_fallback_available`, `automatic_payment:false`, `automatic_refund:false` and consent fields. Existing requests additionally return `request_id`, `reference_id`, `creation_transaction_id`, `created_at`, `authorization_ends_at`, `window_kind:"internal_15_minutes"`, `provider_link_expiry:"unknown"`, `payment_link` (only awaiting within the window), `credit_transaction_id`, `credit_utr`, `credit_amount`, `charge`, `gst`, `masked_*`, `confirmation_required` and `confirmed_at`. Monetary unknowns are null. No ciphertext/fingerprint/raw bank fields/provider snapshots are returned.

States: `not_started`, `creation_unknown`, `awaiting_payment`, `expired_requires_review`, `verified_candidate`, `confirmed`. Persist server IDs through ordinary refetch, not local eligibility counters. Expired unknown/payment states are presentation-only; the durable claim is never cleared. A candidate independently reconciled within the window may be confirmed later, provided the current bank/restrictions are unchanged.

Errors: 401 sign-in required; 400 invalid input/creation ID used as Credit; 403 disabled/foreign request; 409 duplicate/conflict/local window expired; 202 independent evidence unavailable; 503 configuration/storage/provider unavailable. A 503 or timeout after Create is NOT permission to send Create again: query current instead. Display recovery instructions without raw errors or bank data.

## Android integration tests before activation

Use mocked provider and synthetic banks only: consent EN/HI/TE; large text/keyboard; double taps; activity recreation; interrupted create; unknown create; UPI user-tap-only; expired link hidden; visible-only polling; distinct creation/Credit IDs; zero Credit with actual fees; incomplete/mismatched/masked provider evidence; worker switching; concurrent manual bank change; explicit confirmation; no payout, refund, beneficiary or availability changes. Actual device behavior is not certified by Admin-side unit tests.
