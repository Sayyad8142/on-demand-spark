# Verification evidence

## PASS — isolated regression

- Full repository test run: `bun run test --maxWorkers=2` — **3,346 tests, 287 suites passed**, 250.02 seconds. Output: `/tmp/worker-load-regression.log` (temporary log; summary retained here).
- Final rerun after last source edits: **67 tests in 12 suites passed**, 5.00 seconds. Covers read loops, shared display subscriptions, own-offer polling, heartbeat isolation, bank-screen polling, push health, token sync and unused Earnings ledger removal.
- Added direct assertions: healthy online offers produce exactly 360 calls in a half-open hour; availability OFF produces no additional offer polls; background/offline read pauses; native 30-second offer backup; outage delay 20/40/60 seconds; three-failure noncritical limit; no late old-account offer; original ten-minute scheduled boundary; two score/rating observers retain only one channel; unchanged display snapshot causes no new reads; push-health callers share one read without caching Settings readiness; Home pending bank does not poll while AccountDetails does; Earnings does not load the unused legacy ledger.
- Final touched-source/test lint: **zero errors, zero warnings**. Existing loose types were removed in touched display/push code without modifying shared backend functions.
- Automated compilation: latest entry **2026-12-29 20:28:14 UTC — build OK**.
- Git diff whitespace check passed.

## PASS — browser smoke, not authenticated integration

- Headless Chromium at **1280×1800** and **360×800**: login Call Manager remains visible; guest entry and Bookings navigation succeeded; no page errors.
- Auth, REST and Edge HTTP requests were intercepted and answered with synthetic 503 responses. Two intercepted calls per run; **no production requests or real sign-in** were sent by these browser checks.
- Early checks used incorrect text assumptions, were corrected from the actual accessibility snapshot/source, and then passed. No UI was changed to satisfy a test assumption.

## FAIL / BLOCKED / NOT CHECKED

- Whole-repository `bun run lint` initially reported **366 errors / 44 warnings**, largely legacy/staged/backend code. Touched files were subsequently fixed and passed scoped lint. Unrelated shared backend/archive files were not changed merely to make global lint green; a whole-repository clean lint result is **not** claimed.
- No real-worker Android device test, killed-app delivery test or APK packaging was performed. Normal Capacitor synchronization is required before building this new source into an APK.
- No production request-load benchmark, database recovery proof, p95 booking-delivery measurement or actual adopted-client sample was collected. Savings in REPORT.md are modeled from source and synthetic timer tests.
- Hosted cumulative SQL statistics have no confirmed recording/reset window; selected Edge logs are not proof of full traffic coverage. Current pause state of dispatch jobs was observed, not changed.
- Admin owns shared endpoint, cron, index and database-load changes. The report lists these separately; none was independently installed.

## Safety controls unchanged

- BulkPe production verification remains `false`.
- No acceptance/rejection/OTP/cancellation authorization, financial routing/amounts, commission, approval, reset, scheduler activation or provider configuration was changed.
- No real OTP, booking, bank verification, beneficiary creation, payout, account deletion or backend deployment was initiated.
