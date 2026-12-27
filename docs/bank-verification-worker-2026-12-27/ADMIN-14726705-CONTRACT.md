# Worker bank verification API — staging contract v1

Status: source implemented and tested; **not deployed or enabled**. Do not integrate as if these functions exist in production. Use the existing Supabase client/session. No new authentication service, worker bank master or payout provider selector.

## Authentication and identity

POST `${EXISTING_SUPABASE_URL}/functions/v1/worker-bank-verification`, or `supabase.functions.invoke('worker-bank-verification', {body})`. Send existing worker access token as Authorization Bearer and existing publishable API key. Identity is resolved only through `workers.user_id = authenticated user.id`; no `worker_id`, account number, IFSC, holder, admin identity or provider ID is accepted from the client. Cross-worker sessions return `not_found` without banking data.

All responses carry JSON and no-store. OPTIONS supports CORS. This is one endpoint with five operations, not four separate invented paths.

## Consent

Display before creation: “I consent to Didi Now and RazorpayX retrieving and verifying bank details from the bank account I select in my UPI app. I will pay ₹1 for verification; Razorpay describes automatic refund, but Didi Now will not claim the refund is complete without evidence. This is bank verification, not a payout. My existing approved account remains unchanged until the replacement is verified, reviewed where required, and confirmed.”

Record affirmative consent, not pre-ticked or inferred. `rpd-consent-v1` is the staged consent-text version, not a provider parameter. Management/legal review and pricing disclosure remain activation gates.

## Operations

### Recover current session after restart

```json
{"action":"current"}
```

Returns the latest own safe session, or `{"session":null}` when none exists. Use this before starting a new request after app restart/session-ID loss. It never creates a session or makes a provider POST. Then use status for that session to reconcile.

### Create

```json
{"action":"create","request_id":"<UUID>","consent_version":"rpd-consent-v1","consent":true}
```

One UUID per intended verification attempt. Reuse it on network retries: duplicate requests return the same session and never repeat provider creation. Do not generate another UUID just because the call timed out. The database burns one creation permit before the provider POST; no undocumented provider idempotency header is used.

### Status and intent/QR retrieval

```json
{"action":"status","session_id":"<UUID>"}
```

Returns the same safe session format, with supported `upi_intent` fields when available and not locally expired. Use provider-returned URLs exactly; never construct the payee, amount, UPI reference or QR. Supported keys are `intent_url`, `phonepe_url`, `gpay_url`, `paytm_url`, `bhim_url`, `encoded_qr_code`. QR is base64 image data, not a public image upload. Missing links must remain missing. Returning from a UPI app is **not** payment or verification success. Refresh status after return and when the app resumes. Manual “Check status” is safe; do not loop creation.

```json
{
 "session_id":"<UUID>","worker_id":"<own worker UUID>",
 "method":"razorpayx_reverse_penny_drop","state":"awaiting_confirmation",
 "worker_name":"Synthetic Worker","verification_reference":"fav_SYNTHETIC",
 "created_at":"2026-12-26T09:00:00Z","verified_at":"2026-12-26T09:05:00Z",
 "intent_expires_at":"2026-12-26T09:10:00Z","intent_expired":false,
 "account_number_masked":"XXXX7890","account_holder_name":"Synthetic Worker",
 "bank_name":"Synthetic Bank","ifsc":"TEST0000001","account_status":"active",
 "name_match":"exact","refund_status":"unknown","verification_payment_utr":"123456789012",
 "payment_status":"observed","failure_code":null,"reviewed_by_admin":false,
 "restricts_work":false,"upi_intent":null
}
```

Illustrative synthetic payload, not live data. `intent_expires_at` is a configured Didi Now UI deadline, **not a claimed provider expiry**. Expiry hides links but does not prove no payment and never permits automatic retry. `verified_at` is server receipt time, not an invented provider completion timestamp. Payment UTR is not the worker payout UTR.

### Confirm verified account

```json
{"action":"confirm","session_id":"<UUID>","confirm":true}
```

Display holder, bank, masked account and IFSC; ask the worker to affirm this is their intended account. No complete account number is returned. A mismatch, shared account or existing-bank replacement remains `review_required`; confirmation is recorded, but bank is not changed until Admin approval. An exact new account moves to `confirmed`; when the separately approved bank-apply gate is ON, the backend decrypts and applies that exact candidate. Repeating confirm is idempotent after `applied`. If the bank-apply gate is OFF, `bank_apply_disabled` means confirmation was recorded but the old bank remains. After Admin approval call confirm again, not create.

### Retry

```json
{"action":"retry","previous_session_id":"<UUID>","request_id":"<new UUID>","consent_version":"rpd-consent-v1","consent":true}
```

Only after the previous session is failed/rejected and Admin has explicitly closed it with refund/no-payment evidence. Open unknown, creating, pending or locally expired sessions cannot automatically retry. Unknown-session recovery additionally requires provider confirmation that the old session/link is closed and unusable. If that evidence cannot be obtained, keep the hold and use operations support—do not charge again.

## State meanings

| State | Worker behavior |
|---|---|
| reserved / creating | Creation claimed/in progress; never create again automatically |
| pending | Show supported intent/QR and check status |
| unknown | Ambiguous result; no new verification payment; contact operations |
| review_required | Worker may confirm intended account; Admin decision still required |
| awaiting_confirmation | Show masked account and explicit confirmation |
| confirmed | Approved candidate, not yet saved; retry confirm, not payment |
| applied | Current bank updated; existing provider registration/preflight still applies |
| failed | Provider failure, unsupported instrument or incomplete bank; retry requires payment resolution |
| rejected | Admin rejected; payment resolution needed before new attempt |

`missing`/`not_started` are Admin inventory classifications, not Worker session outcomes. Bank verification never blocks availability, offers, acceptance or completion. No UPI payouts are enabled.

## Errors

Envelope: `{"error":{"code":"feature_disabled"}}`.

| HTTP | Code | Action |
|---|---|---|
| 401 | unauthorized | Restore normal worker session |
| 400 | invalid_request | Fix payload/consent, never submit raw bank details |
| 404 | not_found | Session unavailable to this worker; reveal no other data |
| 503 | feature_disabled | Hide start/retry; show existing bank workflow |
| 503 | merchant_configuration_missing / intent_window_unapproved | Operations configuration not approved |
| 409 | verification_in_progress / retry_not_safe | Reuse current session; no additional payment |
| 409 | bank_apply_disabled | Confirmation recorded; current bank unchanged |
| 409 | bank_or_identity_changed | Re-review latest profile/bank; do not overwrite |
| 409 | approval_required / replacement_review_required / not_confirmable | Admin review/current state needed |
| 409 | existing_transfer_needs_review | Keep existing bank and financial destination |
| 503 | verification_unavailable | Check the same session later; no creation retry with new UUID |

Unknown errors are intentionally sanitized. No provider raw response, ciphertext, credentials or complete account number is returned.

## Admin and webhook contracts

Admin uses existing authenticated RPCs `admin_rpd_list(p_worker,p_state,p_offset)` and `admin_rpd_review(p_session,p_action,p_note,p_refund)`. Filters: all, missing, pending, verified, failed, review, manual; 50-row server pages with full total. Actions approve/reject require review evidence; approve requires prior worker confirmation. Close requires confirmed_refunded/confirmed_no_payment and evidence. Unknown/creating/pending close additionally requires exact typed prefix `CONFIRM PAYMENT RESOLVED <session UUID>:` and `SESSION CLOSED` in provider-backed evidence. These are audited manual assertions, not API-verified refund facts.

Provider webhook: POST `${EXISTING_SUPABASE_URL}/functions/v1/razorpayx-bank-verification-webhook`. Configure separately after approved deployment. Mandatory HMAC-SHA256 raw body signature `x-razorpay-signature`, existing matching webhook secret and exact merchant account_id. Events `fund_account.validation.completed`, `fund_account.validation.failed`. It never executes payouts or beneficiary creation and never stores raw event payloads. Accepted known events reconcile via GET by validation ID; stale/duplicate events cannot regress confirmed/applied results. New-creation OFF does not stop signed reconciliation of known sessions.
