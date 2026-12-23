# Dismissible update — dedicated Android acceptance

Status: physical tests NOT RUN. Browser fixtures and automated tests are not device acceptance.

Use an isolated Supabase/Firebase test environment for all booking mutations. This debug APK retains production connections. Do not create/complete real bookings, edit bank details, register beneficiaries or trigger payouts without separate approval. A production test phone may perform authorized login/read-only navigation only. The debug certificate cannot replace an existing release-signed APK in place; use a dedicated phone, not an active worker's phone.

1. In an isolated environment configure an available official-store update decision for a genuinely lower test build. The current live minimum is 111; debug 113 will not naturally show the prompt. Do not change production minimum just to force this test.
2. Launch: compare unchanged title, download circle, Update Now and support call with before screenshot. X is top-right, disabled. Progress starts empty.
3. At under 3 seconds tap X: nothing closes. At >=3 seconds X enables, progress fills. Tap X: normal screen usable.
4. Navigate, refresh data, reconnect network and receive repeated Admin force replies within the same foreground session: no repeat prompt.
5. Send app to background and reopen: fresh countdown. Force-stop/cold launch: fresh countdown. Opening Play Store is not installing an update; return follows the reopen rule.
6. Repeat English, Hindi, Telugu. Check existing translated title, Close accessibility label, Update Now and support. Check 320/360px, font scaling, gesture and three-button navigation.
7. In isolated accounts, receive instant and scheduled offers while prompt visible: alert takes priority; accept/reject reach authoritative RPC and are not refused because of update. Verify exactly one accepted assignment and real server rejection confirmation.
8. Resume assigned/on-the-way/started bookings, Start OTP and End OTP: prompt absent until critical work ends. Complete only isolated bookings with authorized test OTPs. Confirm score/commission/payout policy unaffected.
9. Background push, system tray, overlay allowed/declined, channel blocked, battery restrictions: verify existing delivery and permission behavior. Record notification receipt separately from on-screen rendering.
10. Offline launch and failed update reader: app usable. Reconnect within dismissed session: prompt stays dismissed. Account switch: verify no other worker's bookings/payouts appear. Availability saved unchanged.
11. Older installed APK: record exact package/build/certificate. This UI cannot be installed by server settings alone. Admin OFF/soft/minimum changes may remove old mandatory locks, but are separate approved production actions and need both native/web checks.

Record for each: phone/Android/WebView, build, environment, language, steps, pass/fail, screenshot, timestamp. Release needs all required cases and owner approval. No physical booking continuity claim until this checklist is exercised.
