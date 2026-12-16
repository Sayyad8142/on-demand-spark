# Worker App performance — Phase 2 report

Date: 16 December 2026. Builds on Phase 1 (`61e525b9`). Version stays **10.0.10 (110)** (not yet released). Nothing was published; Mandatory Update untouched.

## 1. What was done

| Area | Change |
|---|---|
| First open | One new server read, `get_my_active_booking`, answers "which worker am I" and "my active booking" together. Applied to production after audit (see `AUDIT-AND-ROLLBACK.md`). Older servers / any unexpected answer: the app uses its previous two reads automatically. |
| Duplicate requests | The worker's own id, own status row and saved hours are each asked once and shared by every part that needs them at that moment (Home, availability switch, health badge, checklist, OTP reminders, next-booking, deleted-account check). |
| Removed | Bottom bar's saved-hours request (its result was never shown). The premature "app is open" beat sent with the login id before the worker id was known. |
| Deferred | Bank and payout status on Home now wait for the booking answer, like ratings, score and the training-video setting. |
| Not repeated | Community list: reused for 6 hours instead of downloaded at every open. Notification language: sent on change, not at every open (remembered 24 h per account, cleared on logout). |
| Polling | Score safety refresh 15 s → 5 min (live changes still arrive at once through the live channel, resume and booking events). |
| Languages | English ships with the first screen (it is also the fallback). Hindi and Telugu are separate files inside the app, read only when selected, then kept in memory. All files are inside the APK, so this works offline. |
| Return from background | No page reload and no code re-download (measured). Only live information refreshes; double "app is visible" signals no longer cause double requests; identity is no longer asked separately. One live booking channel (unchanged from Phase 1). |

Not changed: dispatch, Accept/Reject, acceptance timers, availability rules, OTP reminders and verification, alarms, FCM delivery and token repair, payments, payouts, scoring rules, Mandatory Update, sign-in. Tap-time checks (going ON, Accept, Reject, cancellation, OTP) still ask the server themselves and never use a shared or remembered answer.

## 2. Before and after (lab)

Method as in Phase 1: built app, headless Chromium, 360×740, CPU slowed 4×, mocked backend with a fixed delay per request. **Lab numbers, not phone numbers.** "Before" = Phase 1 build re-measured today with the same script.

| Measure | Before (Phase 1) | After (Phase 2) |
|---|---|---|
| First open / first login — booking answer, 150 ms per request | 0.99–1.03 s | **0.70–0.75 s** |
| First open — 800 ms per request | 2.22 s | **1.34–1.38 s** |
| First open — 2000 ms per request | 4.77 s | **2.80 s** |
| Reopen (warm) — booking answer, 150 / 800 / 2000 ms | 0.48 / 1.11 / 2.35 s | 0.42 / 1.12–1.18 / 2.38 s (already one wait; unchanged) |
| Active booking shown, first open, 800 ms | ≈2.2 s | **1.34 s** |
| Home navigation visible | 0.48–0.63 s | 0.24–0.65 s |
| Requests, first open (first ~9 s) | 24 | **17** (includes one-time community list and language sync) |
| Requests, reopen | 23 | **15** — 9 in the first wave, 5 after the booking answer, 1 OTP-reminder check at 5 s |
| Requests on return from background (no booking / active booking) | 12 / 7 | **9 / 7** |
| Page reloads / code files re-downloaded on return | 0 / 0 | 0 / 0 |
| Live booking channels | 1 | 1 |
| Connection dropped | retry card ≈7.5 s | **retry card ≈0.6–0.8 s** |
| Connection stalled | retry card ≈6.4–7.6 s | retry card ≈6.4–6.7 s |
| Expired sign-in | renewed, then Home | renewed (1 request), booking answer 0.66–0.73 s |
| Language code before first screen | 422,970 bytes (all three) | **200,902 bytes** English; +104,437 Hindi or +118,722 Telugu when selected |
| Main app file | 720,084 bytes | 724,137 bytes (+0.6%) |
| All code before first screen | 1,535,304 bytes | ≈1,317,000 (English) / ≈1,422,000 (Hindi) / ≈1,436,000 (Telugu) |
| JS memory after Home settled | 7.3–9.9 MB | 6.6–10.4 MB (no meaningful change) |
| Mobile data | — | App code is inside the APK (no data). Network use falls with the request count: about 35% fewer requests per open, 25% fewer on return, and the score poll every 15 s is gone. Bytes were not metered. |
| Database | 2 queries in sequence | 1 function call; booking lookup ≈0.06 ms on the existing index (live plan). Live round trip from here 190–490 ms. |

The 8–12 target: the first wave that Home needs is 9 requests. The total is 15 because 6 display-only reads follow later (ratings, score, bank status, payout status, training setting, OTP-reminder check). They were kept because each feeds something visible on Home or a protected reminder path.

## 3. Reliability of bookings and notifications

- Offer delivery (live channel, push, backup poller) is untouched; the backup poll still fires in the first wave of every open and on every return.
- Heartbeat: still sent on open, on return and every 30 minutes; only the duplicate first beat was removed.
- FCM token repair/sync code is untouched (its start-up write is still sent).
- The shared answers are in-flight only (under one second) or the immutable own id; nothing shared is used to authorise an action.

## 4. Tests

- Full suite: **182 files / 1,764 tests passed**; type check passed; production build passed; Android assets synced and verified identical to the build.
- New tests (26): server function offline with production-shaped row rules (own booking only, no completion code, signed-out refused, deleted worker, no input, rollback); single start-up read, sharing between Home and shell, later refreshes always live, old-server fallback, expired-login fallback, connection failure shown as error; strict answer parser; shared identity/status/hours; account isolation and logout; community list reuse; notification language; on-demand languages including restore of a saved Hindi choice.
- Live: see `AUDIT-AND-ROLLBACK.md`.
- Browser (built app): first open, reopen, return from background, active booking, 800 ms and 2000 ms connections, dropped and stalled connection with recovery, old server without the new read, expired sign-in, English / Hindi / Telugu start.

## 5. Scenario status

| Scenario | Status |
|---|---|
| Multiple consecutive openings | Passed (lab) |
| Weak internet / temporary disconnection | Passed (lab) |
| Expired sign-in | Passed (lab, mocked renewal) |
| Returning from background | Passed in browser; **pending on a phone** |
| Existing installed app compatibility | Server change is additive and verified live; old builds never call it. New build on old server passed. **Pending**: one old installed build opened on a phone after the change. |
| Switching between two worker accounts | Automated tests passed (cache and identity isolation, logout clearing); **pending with two real accounts on a phone** |
| Low-end Android cold start | **Pending (needs a phone)** |
| Incoming booking during start-up | **Pending (needs a phone and an isolated test offer)**; delivery code unchanged |
| Worker with extensive booking history | Not run with a real account. Home loads no history; the booking lookup uses an index. **Pending on a phone** |
| Worker with pending training | No training read happens at start-up except the on/off video setting (currently OFF in Admin). **Pending on a phone** |
| Real worker receiving a real active booking through the new read | **Pending** (no worker login here; 0 active bookings at check time) |

## 6. Remaining bottlenecks

1. Six display-only reads still follow the booking answer on Home.
2. Five message files still carry all three languages (about 80 KB of Hindi/Telugu text in the first load).
3. The main app file is still 724 KB; further splitting needs changes to the booking-alert and OTP screens kept in the first load on purpose.
4. A sign-in older than about an hour is renewed before Home (security step, unchanged).

## 7. Files

New: `src/lib/activeSnapshot.ts`, `src/lib/ownWorker.ts`, four test files, this folder, one migration.
Changed: `useActiveJob`, `useWorkerProfile`, `useWorkerHealth`, `useWorkerPriority`, `useNextBooking`, `useOtpReminderEscalation` (identity lookup only), `useDeletedWorkerSession`, `useHomeTrainingVideo`, `AvailabilityToggle` (display read only), `BottomNav`, `OnboardingChecklist`, `StartOtpReminderManager` (identity lookup only), `UpcomingBookingsBar`, `Home`, `App`, `main`, `AuthContext` (logout clearing), `i18n/config`, `communityTypes`, `notificationLanguageSync`, `src/test/setup.ts`, Android web assets.

## 8. Release

A new APK / Play Store update is required for workers to get these changes. Android assets for 10.0.10 (110) are synced with this build; asset checksum lists in earlier reports are superseded. Mac build, signing and device checklist are unchanged from `docs/final-diagnostic-integration-2026-12-16/REPORT.md`; add to the device checklist: first open after login, reopen, return from background, language switch to Hindi and Telugu with mobile data off, account switch, and an active booking appearing on Home.

Rollback: server — `001_rollback.sql`; app — previous commit `61e525b9`.
