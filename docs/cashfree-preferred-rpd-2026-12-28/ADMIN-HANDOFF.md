# Cashfree Reverse Penny Drop — Worker App handoff after the hosted sandbox success (28 Dec 2026)

Status: **source prepared, nothing installed or deployed.** Admin `81b11aed` and Worker `9a804d4e` unchanged. Details of each rule stay in `CASHFREE-SANDBOX.md` and `WORKER-API-CONTRACT.md`; this file is the single ordered handoff.

## What the hosted test proved (see readiness-20261228/synthetic-rpd-test/HOSTED-RESULT-20261228.json)
Sandbox authentication, CREATE 200, GET 200 with `CREATED`, a ₹1 `upi://pay` intent, GPay/BHIM/Paytm/PhonePe links and a QR code. It did **not** prove: a paid `SUCCESS` with bank fields, webhook delivery or signature format, refund states, or Android app hand-off.

One correction followed from it: the prepared flow now accepts a line-wrapped QR code (whitespace removed before the Base64 allowlist), matching how the hosted test recognised the QR. 26/26 offline checks pass.

## Worker App calls — existing `worker-bank-verification`, mobile-OTP session, `provider: "cashfree_secure_id_sandbox"`
| Step | Request | Worker screen |
| --- | --- | --- |
| Capability / recovery | `{action:"current",provider}` | Offer Cashfree only when `verification_ready:true`; otherwise manual/passbook only |
| Start | `{action:"create",provider,request_id:<stable UUID>,consent_version:"rpd-consent-v1",consent:true}` | Show `upi_intent` links/QR exactly as returned; reuse the same `request_id` on retry — never a second creation |
| Payment status | `{action:"status",provider,session_id}` | See state table below |
| Masked confirmation | `{action:"confirm",provider,session_id,confirm:true}` | Show `account_number_masked`, `ifsc`, `account_holder_name`, `bank_name` descriptor; explicit confirm |

Never send worker id, name, account number, host or keys. Never build a UPI link or QR in the app.

### Three independent things the app must show separately
1. **Verification state** (`state`): `pending` → pay/check status; `awaiting_confirmation` → masked confirmation; `review_required` → name mismatch/shared account, Admin decides; `unknown` → no new payment, contact operations; `failed`/`rejected` → no automatic retry; `confirmed` → sandbox returns `sandbox_bank_not_registrable:true`.
2. **Payment** (`payment_status`): `observed` only when Cashfree returned a UTR (`verification_payment_utr`); otherwise `unknown`. Returning from the UPI app or link expiry (`intent_expired`) is neither success nor proof of no payment.
3. **Refund** (`refund_status`): `confirmed_refunded` only on Cashfree's matching `TRANSFER_SUCCESS`; anything else is `unknown` and must be worded "refund not yet confirmed" — never "refunded", never a time promise.

`restricts_work` is always `false`: bank verification never blocks availability, offers or completion.

## Webhook (prepared `cashfree-secure-id-webhook`, not deployed)
URL after installation: `https://paywwbuqycovjopryele.supabase.co/functions/v1/cashfree-secure-id-webhook`; events `RPD_BANK_ACCOUNT_VERIFICATION_SUCCESS / EXPIRED / FAILURE`. Signature is checked before any data access; a failed header signature never falls back to body signing; callback bank fields are never applied — the server re-reads the exact bound reference through Fixie; duplicates are idempotent. The app must keep polling `status`: the webhook is an accelerator, not the only path.

## Order of remaining work (each needs its own approval)
1. Production security gates below.
2. Install prepared SQL (default OFF) and deploy the two functions; bind one designated synthetic applicant.
3. Register the Test webhook in the Cashfree dashboard and run its test callback; confirm which key pair signs.
4. Worker App sandbox run on a device: intent hand-off, status, masked confirmation, sandbox-denied registration.
5. Only then consider a real ₹1 verification — separate approval; refund behaviour can only be observed there.

## Production security gates still open (cannot be closed from this project alone)
- Full bank account column still readable by app roles; encrypted bank master (`bank_privacy`) not installed.
- Exact hosted originals/configuration of `worker-bank-verification` and its imports not captured.
- Worker/bank trigger compatibility on the hosted database not certified.
- Recovery: backup availability is owner-evidenced (27 Dec 22:29 UTC); no restore rehearsal authorised.
- Proxy geography, Cashfree data-location/retention and consent wording not confirmed in writing.
