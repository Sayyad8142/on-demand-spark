# Final signup bank verification integration

Base: Worker 20cfcc65. Admin reviewed read-only at exact revision 43d991d5. The approved bank setup and verification design, logos, full rpd-consent-v1 wording, ₹1/refund-evidence text, QR handling and Android App Launcher implementation are retained.

## Exact Admin onboarding contract

Use the existing authenticated Supabase client, not a new identity system or provider connector. POST `worker-bank-onboarding` with the same session JWT:

- `{"action":"prepare","full_name":"<applicant name>"}` only after successful mobile OTP authentication. Server derives verified phone and actor, creates/reuses its own inactive draft worker and returns worker_id/onboarding_state/restricts_work. Never send a worker ID or phone as authority.
- `{"action":"current"}` recovers draft/completed state; no provider operation. A missing draft goes through authenticated prepare, never direct worker insertion or register_worker_v2.
- `{"action":"complete","service_types":["maid"],"community":"<selected community>","session_id":"<confirmed own verification UUID>"}`. session_id is null for Skip or manual/scanner. Completion requires server `ok: true` and completed state. Replayed complete is idempotent.

`worker-bank-verification` retains current/create/status/confirm/retry exactly. The Admin draft confirmation now returns `confirmed`, `onboarding_state: draft`, `bank_application_pending_registration: true`: that is a confirmed candidate, NOT an applied bank or payout-ready account. Current/status also recover a confirmed draft session after restart. The app rechecks the same UUID through status before complete. Admin alone decrypts/applies its confirmed bank candidate during atomic completion. No full account number is returned or reconstructed.

Signup now authenticates before Step 2 in explicitly configured isolated staging. The production-off path is unchanged. Route /bank-onboarding uses the same approved bank screens; normal sign-in and post-registration Payment Details are unchanged. Account-bound resume metadata contains name/services/community only; no bank values, tokens or cached verification verdict. Current recovers a completed registration; unknown completion replays the same request, never starts another registration or payment.

Scanner/manual input remains private in memory. Because the strict onboarding endpoint accepts no raw banking payload, it first completes with null session_id, then uses the existing authenticated submit_my_bank_details RPC with the original initiating JWT pinned. Admin's isolated installation must keep provider registration controls OFF, as required by its own SQL. A manual-save failure is not labelled verified and can retry without a second registration. Skip never requires bank verification. Existing approval/availability/booking rules remain authoritative.

## Verification

- 264 tests in 18 focused suites passed. OTP success prepares before bank setup; incorrect OTP and unavailable prepare cannot register or pay. Exact payloads, authenticated identity, account switches, production URL/feature-OFF refusal, current recovery, completed replay, consent, confirmed deferred candidate, failed status recheck, unknown payment suppression, manual-after-complete ordering, scanner/manual/Skip, UPI launch/detection/resume/desktop QR, legacy registration and booking/Start OTP/cancellation/update safety covered.
- Browser: complete simulated UPI consent/payment/status/confirmation/registration, manual registration and scanner/Skip checked at 360x740; Hindi/Telugu complete verification journeys at 320x640 without horizontal overflow; desktop 1280x1800. Screenshots use synthetic names/accounts and remain visibly labelled simulated.
- Latest platform typecheck: build OK. Independent changed-scope review: zero critical/high findings.
- Android build: 10.0.19-bank-review / 119, package app.didisnow.worker; Java 21 / SDK 36 compilation and App Launcher packaging verified. Debug certificate reused; no replacement production key. Offline APK removes INTERNET, Firebase initialization/background entry points and heartbeat/ACK startup in a temporary build copy, not production source. All provider outcomes inside this APK are simulated.
- Actual physical Android installed-app detection, live UPI app return, mobile SMS, actual payments/refunds and hosted financial integration: NOT RUN. Browser mocks and native compilation are not device tests.
- No changes in android/, AccountDetails/Earnings, booking acceptance authority, Start/End OTP, cancellation, earnings/payout policy or force-update source compared with 20cfcc65. No production database/function deployment, verification payment, beneficiary creation, payout, connector or credential operation occurred.

## Only remaining external requirements

Admin 43d991d5's own evidence states the private hosted Worker target is NOT provisioned. Source preparation is complete; production is not a staging substitute.

Required protected staging connection: non-production HTTPS Supabase URL, that target's existing publishable key, working phone OTP for authorized synthetic applicants, and a separate staging Firebase configuration for a future network-enabled device build. App configuration: VITE_BANK_VERIFICATION_STAGING=approved, VITE_SUPABASE_URL=<isolated HTTPS target>, VITE_SUPABASE_PUBLISHABLE_KEY=<existing target publishable key>. No new/replacement credentials requested.

Admin must install its reviewed 003_onboarding.sql and existing RPD/readiness dependencies plus worker-bank-onboarding and the revised worker-bank-verification in that isolated target. RPD_ONBOARDING=isolated and Cashfree/RazorpayX provider registration controls OFF are Admin-owned prerequisites; compatibility with the restored target's full trigger chain remains Admin-owned. Nothing was installed from this Worker task.

Provider verification activation is separately Admin-owned: approved merchant access/configuration, consent/legal/pricing review, existing encryption/fingerprint/webhook/source-account configuration, approved intent window and execution/bank-apply policy. These remain OFF/unverified here; real payments require separate explicit approval. No hosted merchant activation is inferred from source code or from this debug APK.

Further frontend development stops here pending this isolated hosted connection. Do not publish, distribute as a production update, activate dispatch or force update, or uninstall an existing worker app to bypass signing. Use a dedicated review device for the offline APK.

Final APK SHA-256: 574e72a1022d7e4f99fb69af9426d7d56cbb780c1feddd5d70bac2728d9014e1. 48 packaged web files byte-match final dist (Capacitor excludes the .gitkeep placeholder). Existing Android Debug certificate SHA-256: 1dff9594482fc3011db2ef4dbc147cf7777b35076d7afcae711984807cd1df91.
