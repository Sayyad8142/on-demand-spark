# Dedicated Android phone acceptance — safe exact steps

Status: all physical scenarios **NOT RUN**. Record actual results; automated tests do not fill the device column.

## 0. Isolation gate — mandatory

1. Use a spare phone with no working worker's production installation. Do not uninstall an active worker's app or lose their session merely to install debug signing. Record phone model, Android version, WebView version and app version/build.
2. Verify APK SHA-256 `bbd3e339ae91644fc5965bd637fe3b828f56037e6867649dab27be0133a10c45`; package `app.didisnow.worker`, 10.0.12 (112), Android Debug signing. Debug signing does **not** isolate production.
3. The APK connects to production. No synthetic-fixture switch is embedded in it. Browser interception checks from automated tests are not an APK fixture environment.
4. Before installation/login, confirm an owner-authorized isolated setup intercepts **all** app/Auth/Edge/REST/realtime/provider/FCM financial or booking writes and presents two fake accounts. Native Firebase/phone flows must also be isolated; a browser-only interception is insufficient. Alternatively wait for a separately authorized staging build/environment. Never switch this APK's backend or run a proxy with real credentials without approval.
5. If that isolation is unavailable, mark all mutating scenarios **BLOCKED**. Production account login itself can update heartbeat/token/reachability; do not treat it as a pure read. Existing authorized production read-only review needs its own session/login consent and no bank/UPI edits, offers or payout actions.
6. Use only fictional documents, names, accounts and bookings. Capture masked screens and sanitized errors; never share phone OTPs, JWTs, real passbooks, full accounts, UPI values or raw logs.

## 1. Login, switching and registration — isolated only

1. Sign in as fake worker A; open Payment Details, Earnings and Profile; record fixture values.
2. Log out, sign in as fake B; open the same screens and history. A's money, bank, photo, history or saved form text must not remain. Switch while an A read is delayed; its later answer must not populate B.
3. Start fake new registration four times with distinct isolated phone identities: Skip, bank only, UPI only, both. Verify missing bank never prevents eligible work. Do not press submit in production.
4. Simulate onboarding permission ON/OFF/unavailable after OTP and before submit. UPI is accepted only when authorized. Return success then failed UPI confirmation; show save-only retry in Payment Details, not another registration. Simulate account switch mid-save; no success for the new account.

## 2. Bank editing and local passbook scan — isolated only

1. Open bank editor; raw account and confirmation fields should not be prefilled from masked details. Test leading zeros and mismatched confirmation. Bank format correctness must not claim ownership verification.
2. Scan fictional passbook using Gallery, then Camera. Try complete, partial, unreadable/rotated image and no permission. Confirm uncertain digits stay blank/reviewable, independent confirmation required, and manual edits survive a slow scan.
3. With local diagnostics/network inspection, confirm no passbook/image/raw OCR is uploaded and no sensitive values logged. Do not select real documents.
4. Submit a fake update; return submitted/registering/failed/ready/locked responses. Double tap, lose network before response, restart and read back. No assumed success or provider creation by the app.
5. Simulate bank change with an existing processing payout: new unsent destination/readiness may change only server-side; original processing/historical destination stays intact. Observe no client reroute or additional transfer request.

## 3. Earnings, provider and history fixtures — isolated only

1. Load fixture with total ₹1,000, paid ₹300, pending ₹500, processing ₹200, held ₹100 and failed ₹50 (held/failed are contained in pending). Confirm no ₹1,150 total caused by overlap. Compare server ledger with Profile/Earnings, including an earned row with a failed payout.
2. Test complete multiple pages, slow/missing page, repeated row/cursor and account switch. Incomplete totals must not become partial money or zero. Repeat across IST midnight/month boundary using server timestamp fixtures.
3. Current Cashfree NEFT enabled+ready: server-approved ten-per-day/daily 20:00 IST presentation. Historical Cashfree IMPS keeps IMPS even beside a different current route.
4. Future synthetic RazorpayX IMPS: explicit execution ON and ready may show its server schedule; missing/OFF execution, unready bank, held mode or unknown/conflicting provider hides promises. No Cashfree beneficiary request under RazorpayX route.
5. Mix historical providers. For requested IMPS, show requested, not confirmed. Display UTR only for genuine confirmed paid bank record/date; internal ID is not UTR. Test pending, processing, failed, reversed, unknown and paid-without-date independently. No false Paid.
6. UPI-only held earnings: exact English guidance — “Your earnings are safe. UPI payouts are temporarily unavailable. Update your bank account details to receive eligible bank payouts.” Bank-update action is visible, no date/countdown or success/failure claim for disabled UPI execution.

## 4. Languages, audio, restart and network

1. Repeat the above key screens in English, Hindi and Telugu. Language changes immediately and persists after restart/log out. IDs, amounts and backend inputs must not be translated.
2. Tap UPI guidance speaker; tap again, navigate away, background, change language/account and inject fake active-booking/OTP audio. Speech must stop/yield, never run automatically or overlap booking/OTP audio.
3. Restart offline; no false zero, Paid, bank-save confirmation or promised schedule. Restore network; refresh own-account values and confirm no duplicate registration/bank/payout requests. Delayed old-account responses must not reappear.

## 5. Booking/notifications — isolated offers and delivery only

1. Inject fake booking through an isolated native notification/FCM harness; test foreground, background and cold start, permission allowed/denied, tray and optional popup. Do not send genuine FCM or alter production token/availability without authorization.
2. Tap Accept and Reject on separate fake unexpired offers; inspect isolated authoritative responses, duplicate taps, retryable network failure and expired/claimed offer. No real Accept/Reject or dispatch/completion is approved.
3. Confirm no availability, OTP, commission, earning calculation or payout policy change. If testing OTP/start/end, use stubbed isolated RPCs and fictional OTPs only; never complete a real booking.
4. Inject synthetic payout notice: open existing Payout History in foreground/background/cold start. Duplicate notice must not initiate any financial request.

## Evidence sheet

For each numbered scenario record: environment/isolation proof, fixture ID, phone/OS/WebView, app checksum, language, steps, expected/actual, screenshot (masked), PASS/FAIL/BLOCKED, timestamp. Keep physical results separate from the accepted 2,652 regressions/167 native tests and fresh 188 focused tests. Sign-off requires all relevant physical rows passed and any blocked row resolved in an approved isolated environment.