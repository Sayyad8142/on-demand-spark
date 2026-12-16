# Worker App start-up performance audit and fixes

Date: 16 December 2026. Scope: loading speed and reliability only. No database, dispatch, payment, payout, OTP, availability-rule or Mandatory Update change. No production migration was needed or run.

## 1. Root cause

"Loading booking…" stayed on screen for four combined reasons:

1. **Two network round trips in a row before the booking could even be asked for.** Home first asked "which worker am I?" and only after that answer asked for the active booking. Nothing was remembered between app opens, so every open on a slow mobile link paid both waits.
2. **No time limit and no error state.** A stalled mobile connection left the read waiting, then repeated it with growing delays. Home kept spinning, and if the read finally failed it showed nothing at all, which looks the same as "no booking".
3. **Everything loaded at once.** All 34 screens (earnings, payout history, profile, diagnostics, admin tools, settings…) were in one 1.09 MB start-up file that a low-end phone must read and compile before showing anything. About 28 backend requests were fired in the first second, competing with the booking read on the same weak connection.
4. **Duplicate live connection.** Home and the app shell each opened their own live booking channel and their own set of listeners.

Training video: the Home video is **switched off in Admin right now**, so it is not today's cause. When switched on, though, it loaded the full YouTube player and auto-played (muted) on every Home open. That is now fixed in advance. Quizzes, previous bookings, earnings history, payout history and FAQs were not fetched at start-up, but their screen code was loaded.

## 2. What changed

| Area | Change |
|---|---|
| Booking read | The worker's own id is remembered per account, so the booking read starts immediately in parallel. The id is still re-checked with the server in the background. |
| Time limit | Booking and identity reads stop after 6 seconds. A phone that knows it is offline does not wait at all. |
| Failure | Home shows "Could not connect to Didi Now." with **Try again** instead of an endless spinner or an empty screen. It retries by itself when internet returns or the app is reopened. |
| Profile | The last known profile (without phone number or blocking note) shows Home at once, then is refreshed from the server straight away. |
| Priority | Ratings, score and the training video setting wait until the booking read has answered (or 4 seconds at most). |
| Screens | 24 secondary screens load only when opened. Home, sign-in, OTP verify, Start OTP, End OTP, blocked and update screens stay in the first load. A screen that fails to load shows a retry button. |
| Training video | Only a still picture and a Play button are shown. The player and video load only after the worker taps Play. Existing hide rules (offer, active booking, background, Admin OFF) are unchanged. |
| Live connection | Home and the app shell share one booking channel and one set of listeners. |
| Polling | Rating summary safety refresh reduced from every 30 seconds to every 5 minutes (it still refreshes on resume and rating events). |
| Duplicate reads | Home and the setup checklist share one "saved hours" request instead of two. |
| Start sequence | App code starts loading in parallel with language files instead of after them. |
| Pictures | Two sign-up pictures reduced from 2.5 MB each to 38 KB and 21 KB. |
| Logout | Remembered profile and id are cleared on logout and account change. |

Safety boundaries kept: booking rows are never saved to the phone; remembered data is display-only and never authorises Accept, Reject, cancellation, Start OTP or completion — those still ask the server each time. Offer delivery (realtime, push, backup poller), alarms, acceptance timers and heartbeat are untouched.

## 3. Before and after (lab measurements)

Method: built app in headless Chromium, 360×740, CPU slowed 4×, mocked backend with a fixed delay per request. These are **lab numbers, not phone numbers**; they isolate the waiting caused by request order. "Home visible" does not include a real phone's WebView start or code compile time.

| Scenario | Before | After |
|---|---|---|
| Reopen, 150 ms per request — booking answer | 0.67 s | **0.46 s** |
| Reopen, 800 ms per request — booking answer | 1.97–2.02 s | **1.10–1.11 s** |
| Reopen, 2000 ms per request — booking answer | 4.45 s | **2.40 s** |
| First open after install/login, 800 ms | 2.27–2.33 s | 2.21–2.39 s (unchanged: identity is not yet known) |
| Home navigation visible (lab) | 0.47–0.61 s | 0.41–0.66 s |
| Connection dropped | spinner, never an error | **retry card in ≈7.5 s**, Try again recovers |
| Connection stalled | spinner while retrying | **retry card in ≈6.4–7.6 s**, Try again recovers |
| Backend requests in first ~9 s, reopen | 27–28 | 25–27 |
| Live booking channels | 2 | **1** |
| Third-party requests at start-up | 0 (video off) | 0; with video on: player no longer loaded until Play |

| Size | Before | After |
|---|---|---|
| Main app file | 1,092,542 bytes (317,631 gzip) | **720,084 bytes (218,879 gzip)**, −34% |
| Code loaded before first screen | 1,907,769 bytes | **1,535,304 bytes**, −20% |
| Whole web package inside the app | 8.6 MB | **3.8 MB** |
| JS memory after Home settled (lab) | 7.8–12.2 MB | 7.0–11.7 MB (no meaningful change) |

## 4. Tests

- Full suite: **178 files / 1,738 tests passed**; type check passed; production build passed; Android assets synced and verified identical to the build.
- New automated tests: account-keyed cache, expiry, logout clearing, time limit, failed read shown as error (never "no booking"), automatic retry on reconnect, single shared channel, booking read starting from the remembered id.
- Browser checks run on the built app: worker without a booking, worker with an active booking, reopen, slow (800 ms) and very slow (2000 ms) connections, dropped connection, stalled connection, recovery through Try again.

Not tested here (needs a phone or real accounts): real cold-start time on a low-end Android, returning from background on a device, an incoming booking arriving during start-up, a worker with long booking history, pending training, and logout/login between two real accounts (covered only by automated cache tests).

## 5. Files changed

New: `src/lib/startupCache.ts`, `src/lib/requestTimeout.ts`, `src/lib/lazyPage.tsx`, `src/hooks/useAfterFirstLoad.ts`, two test files.
Changed: `src/hooks/useActiveJob.ts`, `src/hooks/useWorkerProfile.ts`, `src/hooks/useWorkerRatings.ts`, `src/pages/Home.tsx`, `src/App.tsx`, `src/main.tsx`, `src/components/HomeTrainingVideo.tsx`, `src/components/OnboardingChecklist.tsx`, `src/lib/accountDataCleanup.ts`, `src/pages/Auth.tsx` (picture format only), Android web assets.

Database queries: none changed on the server. The same reads are made; only their order, time limit and sharing changed.

## 6. Remaining bottlenecks

1. **First open after login** still needs two round trips (identity, then booking). Removing that needs one server function returning the caller's active booking — a database change that needs your approval.
2. **About 25 start-up requests remain.** Several separate parts each ask for the worker's id, availability state and saved hours (bottom bar, availability switch, health badge, OTP reminder, deleted-account check). Merging them touches availability, OTP-reminder and push-health code, so it was left for a separately approved step. The bottom bar also asks for saved hours using the login id rather than the worker id.
3. **Sign-in older than about an hour** must be renewed before Home appears ("Loading session…"). This is a security step and was not changed.
4. **Language files (423 KB)** for all three languages load before the first screen so switching stays instant.
5. A profile write is sent at each start-up by the push-token repair path; left unchanged because it protects booking alerts.

## 7. Release

These changes live in the web part bundled inside the Android app, so **a new APK / Play Store update is required**. They are included in the Android assets of the pending 10.0.10 (110) candidate; the asset checksum lists in the earlier release reports are superseded by this build. Nothing was published.
