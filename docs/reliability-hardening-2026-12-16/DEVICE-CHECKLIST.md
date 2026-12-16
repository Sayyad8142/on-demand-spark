# Didi Now Partner — physical Android release checklist

All boxes are **pending** until exercised on an actual phone. Use dedicated low-end Android phones, two authorized isolated worker accounts, and Admin-created test offers. Do not create customer bookings or financial transfers for this checklist. Record model, Android/WebView version, installed build, network, test time, worker alias and offer alias; keep tokens, OTPs and customer details out of evidence.

## Install and startup
- [ ] Confirm Play maximum across all tracks and draft uploads; candidate 110 must be greater.
- [ ] Install the signed candidate on a dedicated test phone. Verify version and signing certificate.
- [ ] Upgrade from an older supported installed build; preserve login, language and saved availability.
- [ ] First install/login: time launcher tap → visible Home and → verified booking answer.
- [ ] Cold open after normal process death (not Android Settings Force stop): record the same times.
- [ ] Warm open, five consecutive opens, and background return: record times; no full page reload, accumulating listeners or duplicate alarms.
- [ ] Normal 4G, weak 3G, and temporary disconnection: no endless spinner or false “No bookings”; Try again and reconnection recover.
- [ ] Expired session: secure renewal or sign-in required; no private data from another account.
- [ ] Extensive booking history: Home does not load history; history is usable when opened.
- [ ] Pending training: eligibility is preserved and Home is not blocked by player loading.

## Incoming offers — repeat for each state
Test normal closed/process-dead app, foreground, background/locked, background return, slow connection, disconnected then restored, expired session, availability ON, availability OFF, and Home still loading.
- [ ] ON receives only its legitimately dispatched offer; OFF does not gain eligibility.
- [ ] Tray notification remains available with optional popup permission declined.
- [ ] Alarm/popup occurs once; repeat delivery does not restart the original expiry timer.
- [ ] Late/expired/assigned-elsewhere offers cannot be accepted and clear correctly.
- [ ] Network failure while accepting/rejecting never claims unconfirmed success.
- [ ] Accept and Reject each match Admin's confirmed outcome.
- [ ] Start OTP and Completion OTP work only through their existing server checks; no code is exposed in booking reads.
- [ ] Existing Start OTP reminders remain timely and do not overlap booking alerts.
- [ ] Heartbeat, pending FCM token sync and token repair are confirmed in Admin evidence, including after reopening and token change.
- [ ] No extra eligibility changes, wrong-worker attribution or missed offer after shared reads.

An Android **Force stop** is a separate OS condition, not ordinary closing. Test and record its behavior separately; never promise push delivery while force-stopped. Offline offers may expire before connectivity returns: correct recovery means no stale alarm/acceptance, not guaranteed delivery of an expired offer.

## Data, languages and media
- [ ] English, Hindi and Telugu: Home, booking alerts, OTP instructions and availability display correctly.
- [ ] Switch all three languages with mobile data/Wi-Fi OFF; native assets load locally.
- [ ] Restart/logout retains chosen language but clears account-specific cached profile/identity.
- [ ] Switch worker A → logout → worker B → A; never show another worker's bookings, profile, bank details or payout history.
- [ ] Active booking is visible promptly, updates immediately on Start/completion, and never uses cached data to authorize actions.
- [ ] Training player/video requests do not occur before Play; a poster image is permitted. Play starts playback; incoming/active booking takes priority.
- [ ] Saved hours and ON/OFF state match Admin after editing, reopening and resume.
- [ ] Read earnings/payout screens without initiating a transfer; values remain server-owned.

## Record acceptance evidence
Fill a short row per scenario: device / network / state / Home seconds / booking seconds / offer received / alarm count / expiry correct / result / evidence reference. Fail the release if any wrong-worker data, incorrect availability, missed legitimate offer, false confirmed action or overlapping alarm is observed. Do not mark pending tests passed from source inspection or browser mocks.

## Final reliability hardening — all physical checks pending
- [ ] Hold the first profile request beyond 6 s: connectivity reporting still resolves only this account's own worker; no endless Home loading or duplicate initial heartbeat.
- [ ] Stall identity/snapshot reads: bounded failure and finite automatic recovery, no restart required.
- [ ] Resolve temporary server failure after both automatic retries: foreground, online and refreshed-auth recovery each work; manual Try again remains available.
- [ ] Switch A → B while A profile/identity/booking/heartbeat is in flight: late A completion neither repopulates caches nor clears B's pending token; repeat logout → A with an older A response.
- [ ] Native reminder identity fails initially: subsequent recovery installs exactly one channel and preserves Start/Completion alarm precedence.
- [ ] Post-boot repair uses the logged-in account and its own worker, with confirmed pending-token repair evidence.
- [ ] Isolated older ongoing job + newer future assigned job: document current Home visibility limitation. Do not claim it fixed; selection changes need separate approval.
