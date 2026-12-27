# Physical Android acceptance — NOT RUN

Use only an approved isolated backend, designated workers/customer, two test phones and notification sandbox. Current Worker application points to production; do not use production completion, bank changes, payment or payout as tests. Obtain explicit separate approval for any real SMS/FCM/customer notification.

Record installed package, version name/build, source revision, signing certificate, worker/request IDs, server timeout/generation, observed receive/tap/request/response timestamps and safe error code. Never record OTPs, full JWTs, refresh tokens, phone numbers or financial details.

1. Instant and scheduled: offer received, Accept immediately; exact request/generation reaches correct RPC; processing indication visible; overlay stays until confirmed; own Home refreshes; history reflects server status.
2. Tap at original expiry minus 1–2 seconds; repeat at/after expiry. Server must refuse expired NEW work. No local extension or alternate acceptance endpoint.
3. Two eligible workers, same booking, simultaneous taps. Exactly one assignment; loser sees accurate server reason; no second job or notification success.
4. One worker, two different bookings, independent concurrent clients. Exactly one active assignment after the separately approved Admin concurrency correction. Do not certify before cross-writer lock-order review.
5. Slow network, offline before tap, disconnect after request commits, lost HTTP response. Pending indicator remains; no fabricated success; recovered assignment requires own server row; unconfirmed attempt allows retry only while valid.
6. Multiple taps and two native surfaces. One device claim, no parallel requests; claim survives the entire bounded attempt/recovery and releases on every outcome.
7. Foreground, another app/background, locked screen, recent process termination, relaunch/resume. Verify delivery separately from visibility; confirm Home refresh after native `native:navigate`. Force-stopped Android delivery is not promised.
8. Cancellation before tap, assigned elsewhere, rejected/closed/stale generation. Do not turn refusal into acceptance or reopen an old offer.
9. Session refresh, account switch/logout during network request, older supported installed APK. Never attribute late result to another worker; no account relinking.
10. Reject and Test Booking/practice: independent confirmed rejection only, exact expiry/generation retained, practice never writes a real booking or competes with real work.
11. English/Hindi/Telugu, loading/disabled taps, original update screen three-second bar/X, session dismissal and booking alert priority.
12. OTP Start/End, availability, pricing, earnings, scores, bank/payout history: use existing authorized staging regression steps only. No live financial or customer effects.

Release sign-off requires installed-build coverage, full staging triggers, Admin contract verification, the existing production signing certificate and explicit production approval. The original “No more” case remains untraced; do not delay isolated verification of confirmed corrections, and do not claim that original incident resolved. All physical scenarios above are NOT RUN: ADB lists no attached device. Add screen-off delivery, delayed FCM at +28 minutes, offline resume/reconnect, and duplicate FCM. Record server expiry and ensure no new actionable notice appears after it. Never uninstall an existing worker app to test this debug APK: differing signatures prevent in-place update and uninstalling may remove sessions.
