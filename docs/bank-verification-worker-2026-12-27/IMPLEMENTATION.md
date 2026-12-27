# Worker bank verification — Admin 14726705

## Status
Frontend staging implementation complete. Existing shared Supabase client, backend, package and release signing retained. No deployment, migrations, provider calls, real verification payments, beneficiary creation, payout execution, publication or force update occurred.

## Integration
- Exact `worker-bank-verification` current/create/status/confirm/retry envelopes; UUID request IDs, `rpd-consent-v1`, consent true, session IDs, no worker ID authorization.
- Explicit unticked consent describes ₹1, provider-described refund, no unsupported refund completion claim and replacement protection.
- Current-session recovery runs before new creation. One synchronous in-flight lock and a session-scoped UUID-only uncertainty marker prevent new payment after lost response/timeout/remount. No personal or bank data is stored in that marker. Same-session current/status recovery is read-only. The app does not automatically repeat a payment POST, even using the existing UUID.
- Explicit confirmation requires holder, bank, masked XXXX + last four and valid IFSC. Review/confirmed/applied remain separate. Disabled bank apply never claims old bank changed.
- Admin v1 supplies no `retry_allowed` property. Retry visibility requires failed/rejected plus server `confirmed_refunded` or `confirmed_no_payment`; the retry handler is final authority. Unknown/pending/expired sessions never retry automatically.
- Provider-returned intent links remain byte-for-byte unchanged for PhonePe, Google Pay, Paytm, BHIM and other UPI apps; exact permitted schemes only. No generated payee/amount/reference. Provider-returned base64 PNG/JPEG QR only; unsafe/remote/SVG images refused. Server `intent_expired` plus local hiding of expired links never proves no payment or permits retry.
- Web focus, visibility, reconnect and native app resume reconcile status; callback/return is never success. Manual Check status remains available. Bounded reads prevent endless processing.
- Parameterless `get_my_payout_readiness()` supplies ready, held paise, reasons, verification, beneficiary status and bank registration. Held INR is display conversion only; eligibility is not computed. Payment Details prefers this returned readiness over older mode summaries; Earnings adds the own-session readiness card without changing existing ledger/history/calculations.
- Admin's current SQL deliberately retains `hdfc_state` and `hdfc_activation_pending`; Worker maps them to Bank registration pending/active. IDFC export correction does not justify renaming wire fields or mandating either bank.
- Existing scanner, manual submission, matching fields, Skip, approval and work access remain. Signup shows the three options; unauthenticated UPI selection explains completing registration then verifying in Payment Details. The authenticated endpoint cannot safely create for an unregistered worker. No bank gate added.
- English/Hindi/Telugu consent, choices, state/error/refund/held/readiness labels added through existing resources.

## Isolation and activation
Normal production builds never call the new financial contract. Private staging requires `VITE_BANK_VERIFICATION_STAGING=approved`, a separate HTTPS `VITE_SUPABASE_URL` (production reference refused) and its `VITE_SUPABASE_PUBLISHABLE_KEY` (no fallback). Use only an approved isolated backend with synthetic workers and disabled payment/payout execution; do not supply private credentials in chat. Admin owns installing its staged endpoint/SQL and pilot/commercial gates.

Review build uses `--mode bank-verification-review`, synthetic Admin-compatible fixtures and no normal App/auth/notification/heartbeat lifecycle. Fetch is blocked; Android INTERNET permission and Firebase auto-init are removed, native boot/FCM background entry points disabled, native heartbeat/ACK startup disabled in a temporary Android copy only. Production Android sources and signing config are unchanged.

The review build is not a production-worker APK. It contains only the review interface, not a complete staging operational app. A full isolated operational staging APK needs the approved private backend/Firebase environment; never point this review build at production.

## Verification
- 345 tests passed across 24 focused suites: contract/masked parsing, schemes/QR/expiry, exact five payloads/auth/HTTP errors, duplicate taps, timeout/lost response/restart/review/replacement, retry evidence, consent, translations, held earnings, existing scanner/manual/signup/bank readers, work gate, acceptance/recovery, cancellation, Start OTP and update safety.
- English/Hindi/Telugu browser checks of built review interface: choices, consent disabled until affirmative, pending → status → masked explicit confirmation, held amount/reasons, lost-response recovery without second payment, disabled feature hiding with scanner/manual preserved.
- Build checks passed; independent review reported 0 critical/high.
- Android debug build and signature/package/network-permission checks are recorded separately. No real UPI apps, provider refund, camera/gallery device execution, hosted endpoint or physical worker completion was exercised. These remain NOT RUN, not inferred from mocks.
- Booking authority/native countdown/Start-End OTP/cancellation/update and payout calculation sources unchanged versus 52aac0c4. Existing Earnings ledgers/history/provider policy remain unchanged; only readiness presentation added.

## Review APK
Package `app.didisnow.worker`, version name `10.0.17-bank-review`, version code `117`; Android Debug signing only. No replacement production/upload key created or changed. Install only on a clean dedicated review phone/emulator; it is not signing-compatible with a Play production install. Do not uninstall an existing worker app to bypass signing.

## Outstanding
Approved isolated Admin backend/Firebase configuration and separately approved real provider/device verification are required before operational staging certification. Live RazorpayX/UPI payout activation, Cashfree suspension and production release remain Admin-owned and separately approved. Production AAB signing/Play maximum verification remains the prior independent release blocker; not needed for this debug-only review.

Final APK SHA-256: 593ec0eb7a13bc12aaa64a099cee4a05c8c0ed2ad952565ee87ee6b747b87883
