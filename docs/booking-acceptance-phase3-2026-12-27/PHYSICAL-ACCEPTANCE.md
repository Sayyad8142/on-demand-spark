# Phase 3 physical acceptance — NOT RUN

No phone is connected and no approved staging connection has been provided. Do not install the production-connected 116 debug APK on a real worker phone. Do not uninstall an existing worker app to get around a certificate mismatch.

## Required environment

Owner-approved, isolated staging project; same acceptance/RLS contract; synthetic worker/customer accounts only; no production credentials; copied jobs/cron and queues disabled before startup. Payments, payouts, real SMS and customer notifications must be blocked at staging egress/transports, not merely hidden in the client. Only allowlisted staging test-device FCM is allowed. Register app.didisnow.worker in the separate staging Firebase project. Verify the supplied safety evidence independently before packaging. Use disposable dedicated phones with no live Worker installation. Keep production signing keys out of test builds.

## Build and device setup

1. Run PREPARE-ISOLATED-TEST.py from the saved Worker source with the four required environment variables pointing to owner-approved staging settings and evidence. It refuses missing gates and the production project. It stages under /tmp and never changes production source.
2. In the disposable staging folder: install frozen dependencies; build web; Capacitor sync Android; run android:verify-permissions. Inspect built JS and native configuration for absence of production endpoint/key/Firebase references. Select JDK 21 and Android SDK 36. Build debug with the existing test-only debug keystore outside the repository. Do not increment the production version before confirming Play's highest upload.
3. Verify APK signature/package/permissions, source manifest and web payload hashes. Record staging Firebase identity, exact source revision, APK SHA-256 and certificate. Only then install on dedicated phones, sign into synthetic accounts and grant optional notification/overlay permissions. Confirm the FCM token appears only in the synthetic worker row.
4. Enable test-device FCM only after reviewing the staging sender and outbound effect capture. Never use a production phone/account/token or real booking as a test.

## Scenario procedure (each NOT RUN)

For every case record APK/certificate/source revision, Android/OEM, language, device clock offset, exact booking/request/generation, authoritative timeout, HTTP result machine code, monotonic displayed remaining time, overlay/tray/Home states and captured outbound effects. Never record login JWTs or Start/End OTPs.

- Foreground: create one synthetic pending offer. Confirm snapshot validation precedes controls; tap Accept once; processing appears immediately; only server-confirmed assignment shows success; Home and history converge.
- Background: press Home before sending the synthetic offer; verify authoritative validation, one tray item and optional overlay, then Accept and reopen Home.
- Lock screen/screen off: lock phone and turn screen off; send allowlisted FCM; wake and Accept. No full-screen-intent permission is introduced. Repeat with overlay permission denied; valid tray tap still works.
- Delay: hold transport for 28 minutes; release an old payload with forged fresh-looking expiry. It must never create actionable controls or a new-booking offer notice. Repeat with the actual original deadline.
- Expiry: use the server-created deadline; accept just before expiry and just after it. Server result decides, never local TTL. Validate near-boundary network time consumes rather than renews the window.
- Device clock: disable automatic date/time; offset +5 min, -5 min and +28 min. Repeat foreground/locked and queued delivery. Countdown uses server lease and monotonic elapsed time. Restore automatic time afterward.
- Offline/reconnect: disconnect before receipt and before Accept; hold a valid notification. Unverifiable offers have no actionable controls; reconnect/resume reads exact server state. A lost acceptance response recovers only a verified own active assignment; retry never creates a second assignment.
- Slow connection: delay validation/acceptance responses; never display success early or create a new deadline. Withhold a response beyond timeout and verify recoverable state.
- Duplicate/multiple taps: replay exact FCM request+generation and tap Accept rapidly from overlay/activity. One presentation, one in-flight mutation, no duplicate assignment. A replaced generation must never inherit an old tap.
- Simultaneous acceptance: two synthetic workers/phones tap one booking; only one server assignment. Losing worker sees the accurate message; repeat two bookings racing for one worker.
- Cancellation during acceptance: staging Admin cancels while request is in flight; result/recovery remains authoritative. Red cancellation screen appears only after own-server confirmation; no active lock is released by an unverified push.
- Scheduled: closed prealert state must not become actionable; server-open scheduled offer keeps exact expiry and unchanged dispatch policy.
- Reject: valid rejection must be confirmed; duplicate rejection is idempotent; expiry/replacement cannot reject another generation. Do not alter acceptance authority or tier escalation.
- Practice: practice uses its existing isolated path, yields to real synthetic offers, and never calls real acceptance/payment endpoints.
- Force update: initial three seconds disables X; progress reaches three; X restores normal use for the foreground session; reopen restarts countdown. Synthetic booking alerts take priority.
- Languages: all above processing/success/expired/lost/cancelled/network/unknown messages in English, Hindi and Telugu.
- Preservation: existing earnings, score and history fixtures unchanged; Start/End OTP contracts unchanged. No real financial effects, notifications or payouts.

## Separate production-compatible upgrade check (NOT RUN)

After owner verifies original signing certificate/upload key, highest Play code and approval: test same-package signed upgrade WITHOUT uninstall/clear-data using an owner-authorized nonproduction account/device. Record session retention and background refresh, FCM re-registration, permissions/channel/overlay settings, cancellation screen, OTP screens, update dismissal, earnings/score/history. An upload-key-signed local APK is not necessarily compatible with a Play-installed APK: when Play App Signing is enabled, use a Play-distributed app-signing-key-signed build after separate publication approval. No such approval or test occurred here.
