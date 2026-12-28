# Cashfree UPI Penny Drop — staged Worker contract v1

Not installed or deployed. Admin candidate 81b11aed and Worker candidate 9a804d4e are preserved, not modified. This adds a new method, not a replacement for RPD or manual/passbook onboarding.

## Important product distinction

Cashfree's documented POST sends a one-rupee UPI transaction to the supplied VPA and returns bank discovery/validation. It is **not** Reverse Penny Drop, has no documented payment/intent link in this response, and must not reuse RPD intent/refund/webhook semantics. The official docs explicitly mark VALID, INVALID and ACCOUNT_BLOCKED as chargeable outcomes; no account-specific sandbox fee bound is established here. The owner's dashboard VALID result is recorded as owner-provided evidence, not a hosted adapter test.

## Wire protocol

Use the existing Supabase OTP-authenticated session. Complete `worker-bank-onboarding` prepare first to obtain/recover the same inactive draft. Then invoke proposed function `worker-upi-penny-drop` via the existing Supabase client with the current bearer token; never send a worker ID, merchant ID, name, phone, provider host or credential. The server resolves workers.user_id from the login and supplies the stored draft name and worker reference.

1. Capability/recovery: `{ "action": "current" }`.
   Returns `verification_ready`, `provider: "cashfree_upi_penny_drop_sandbox"`, `sandbox: true`, `sandbox_bank_not_registrable: true` and `session` (null or own masked session). Readiness requires both independent edge and private database gates. Show Cashfree UPD only when ready, using a separate sandbox opt-in; never infer it from RPD/RazorpayX readiness.
2. Explicit create after a genuine unticked consent checkbox is accepted:
   ```json
   {
     "action": "create",
     "request_id": "55555555-5555-4555-8555-555555555555",
     "vpa": "success@upi",
     "consent": true,
     "consent_version": "cashfree-upd-consent-v1",
     "consented_at": "2026-12-28T10:00:00Z"
   }
   ```
   Values above are offline fixtures, not actual consent. Generate a request UUID once and capture the actual acceptance timestamp in the app; timestamp must be within five minutes and not in the future. Keep the same request UUID on transport replay; never create a fresh UUID after timeout. This candidate only permits Cashfree's synthetic `success@upi` VPA for the designated sandbox applicant, not arbitrary or genuine VPAs.
   Consent purpose sent to Cashfree: “Verify my bank account for Didi Now worker onboarding using Cashfree UPI Penny Drop”. The worker must be told that UPD initiates a ₹1 verification credit and shares the VPA/name/worker reference with Cashfree; sandbox is simulated. Never fabricate consent or copy the fixture timestamp.
3. Read stored status: `{ "action": "status", "session_id": "<owned session UUID>" }`.
   Local evidence only. This candidate never guesses a GET provider status endpoint and never re-POSTs as a status lookup. Unknown remains unknown until a separately documented, approved reconciliation route is added. Local own-status reads remain possible while creation is OFF.
4. Masked confirmation: `{ "action": "confirm", "session_id": "<owned session UUID>", "confirm": true }`.
   The server returns `confirmed` only from `awaiting_confirmation`; mismatch requires review and cannot confirm. Confirming this sandbox session never applies a bank or completes worker registration.

## Session response allowlist and display

`session_id`, `provider`, `sandbox`, `sandbox_bank_not_registrable`, `state`, `verification_status`, `account_number_masked`, `ifsc`, `bank_name`, `account_holder_name`, `name_match_result`, `name_match_score`, `provider_error_code`, `provider_http_status`.

- `state`: unknown, failed, review_required, awaiting_confirmation, confirmed.
- `verification_status`: VALID, INVALID, ACCOUNT_BLOCKED, or null until provider evidence exists.
- `VALID` plus complete bank data, provider MATCH and exact normalized draft/holder name is needed for awaiting_confirmation. Missing match or a different holder requires review even with a high score; shared fingerprints also require review.
- Only last four digits are exposed. Full account, ciphertext, fingerprint, VPA, UTR and raw provider responses never go to ordinary clients. UTR/reference and match evidence remain in private server storage.
- Confirmation copy must say “Sandbox bank verified — not usable for registration or payouts”. No payment/intent link, refunded claim, production bank approval or payout readiness should be shown.

Errors use `{ "error": { "code": "..." } }`: 401 unauthorized, 400 invalid_request, 404 not_found, 409 consent_expired/sandbox_vpa_not_allowed/single_creation_used/request_conflict/review_required/not_confirmable/signature_contract_required, 503 feature_disabled/configuration_missing/verification_unavailable. Recognized provider error codes are retained exactly, never provider messages; unrecognized codes receive a fixed safe label. Do not report HTTP 400 as proof of authentication.

## Manual/passbook and completion

Keep existing save_manual / confirm_manual / complete flows unchanged. If sandbox UPD fails, is disabled, times out or requires review, the worker can use manual or passbook-scanned details through the existing encrypted manual candidate workflow. Never pass an UPD session ID to registration completion, convert sandbox evidence to a manual candidate, or set bank_verified=true from a scan. Only a separately approved production UPD adapter plus atomic bank association could later accept UPD at completion; that is not implemented or authorized here.
