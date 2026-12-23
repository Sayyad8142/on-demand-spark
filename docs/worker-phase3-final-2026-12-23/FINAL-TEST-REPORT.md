# Didi Now Partner — Final canonical summary and dismissible update verification

Source: 443d4cbb126afb964682c8e443c538d246d24986 (based on 5aba5c96). Admin contract snapshot: c14c667a.

## Completed correction
Adopts generated_at directly, not as_of. Six summary fields: all_time_paise, today_paise, week_paise, month_paise, ledger_revision, generated_at. Five numeric fields must be nonnegative safe integers; timestamp must include timezone and parse successfully. One own-session RPC supplies all four periods. Display is paise / 100. Canonical success does not paginate earning history. Internal asOf property is only a display/cache timestamp mapped from generated_at, not a backend field.

Missing reader PGRST202/42883 uses the current complete legacy ledger fallback. Permission, network and malformed responses do not. Current production read-only pg_proc confirms the new reader is still absent and the legacy readers exist. No hosted canonical success is claimed.

## Preserved functionality
56 protected source files match the preserved manifest. Accepted update screen, three-second countdown, close button, foreground-session dismissal, booking-alert priority, native gate and app shell are unchanged. Existing historical provider/confirmed-method/UTR handling, Cashfree compatibility, UPI hold and local scanner remain unchanged. Legacy endpoint retirement ZIP hash remains 4fb96b298381fc56a741681ac5b60e54c161948101114d3ee99afe3f9a7bc01d; 16 offline fake-request checks passed, not deployed.

## Automated evidence
Full Worker regression: 231 suites / 2,685 tests passed with maxWorkers=2 on corrected source.
Focused suite: 5 suites / 80 tests passed, including all six fields, missing-reader fallback, account/revision safety, provider history and update continuity. Browser: 9 scenario groups passed in English/Hindi/Telugu, plus fresh reopen disabled-X assertion. Synthetic Cashfree NEFT and RazorpayX IMPS fixtures show exact all-time/today/week/month totals and disabled-execution schedule hiding. Three-second X lock, progress end and dismissal pass. These are real source modules with synthetic cached fixtures, not actual account funds or physical APK captures. Development HMR websocket was blocked by browser local-network policy; no page exceptions. Latest platform build check: build OK.

## Physical Android acceptance — NOT RUN
No phone connected. Use a dedicated device and approved isolated backend/Firebase fixture harness. This APK uses existing production connections: debug signing is not isolation. Do not use real registration, bank edits, beneficiary creation, booking acceptance/completion, notification sends or payouts as tests.

Required isolated scenarios: login A/B switching during delayed responses; restart; missing-reader/network/denied cases; canonical revisions and Profile/Earnings consistency; failed/held/reversed/unknown/processing/paid history and genuine UTR; historical Cashfree and future RazorpayX fixture display; bank change during processing with immutable history; optional bank/UPI registration and local scan; UPI hold speaker in en/hi/te; three-second X and foreground-session reopen; incoming alert priority and instant/scheduled notification, Accept/Reject/OTP continuity. Test oldest supported installed APK separately. Record model, Android/WebView, checksum and screenshots.

## Remaining release blockers
Admin-owned reader installation and live authorized identity/revision/ledger reconciliation; immutable destination and retry/security evidence; oldest-supported-device inventory; physical Android scenarios; separately approved hosted retirement/rollback; owner release signing and production approval. No policy, commission, eligibility, ten-per-day allowance or daily 8 PM settlement change. Smart Payout 2.0 and UPI execution remain inactive. No deployment, publication, production data mutation, beneficiary creation or payout.
