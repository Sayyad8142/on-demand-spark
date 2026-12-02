# Worker Update Manager reliability — 3 December 2026

## Completed
- Kept `get_app_update_decision` as the only policy authority. Its public anonymous permission is deployed, so checks no longer depend on a logged-in or unexpired worker session.
- Added checks on launch, native foreground resume, visibility/focus/reconnect and every 60 seconds while visible. Public reads bypass caches and have bounded timeouts. Latest-request/policy ordering prevents stale responses from re-locking after OFF; errors/offline clear blocking and decisions expire after 90 seconds.
- Native installed version/build is read fresh, never replaced by newer React bundle constants on a phone. Unknown native reads cannot authorize blocking. Delayed native reads cannot overwrite a newer version cache.
- Android probes only Play availability (no native immediate-update trigger). The minimum build must actually be available before blocking. On old bridges explicitly missing the new probe, the existing Admin contract-v1 force answer remains the published-version confirmation; operational Play/network failures do not take that fallback.
- Validated worker/platform, echoed installed builds, contract versions, numeric build limits, minimum/latest ordering and official store destinations. Configured iOS uses its own Apple listing and bundle/version lookup, never the Android listing.
- Existing full-screen translated mandatory screen stays non-dismissible; Update Now now receives the validated platform store destination. Admin OFF, installed required/newer builds and expired/unavailable answers remove blocking automatically.
- Critical work, booking-state/auth restoration, active bookings, Start/End OTP and phone OTP defer update prompts. In-memory guards protect bank/UPI saving, local OCR, OTP sending and successful acceptance until the server booking is read. No payment/OTP values enter those guards.
- New JS and native acceptance obey pending mandatory updates once critical work is over. Native acceptance rechecks the same public Admin RPC and installable Play build; alerts, Reject, dispatch, availability and OTP/payout execution remain unchanged.
- Retained prepared Android release **10.0.07**, candidate build **107**; no guessed claim that 107 exceeds every uploaded Play track. Existing release planner refuses packaging approval without store build information.

## Backend evidence (read-only)
- Deployed RPC is contract version 1, granted to anon/authenticated/service_role. Force is returned only for active force mode, older installed build and matching store_verified_version/latest_version.
- Current Worker Android configuration: force, latest/min build 105, version 10.0.05, confirmed store version; official package app.didisnow.worker.
- No Worker iOS update configuration exists. No database, Edge Function, secret or update-policy changes were made.

## Verification
- 242 focused tests passed across 16 files covering update decisions/checks, native version/cache, critical operations, acceptance/auth/alerts, store routing, OTA safety, bank/OCR, payout counters/notifications and release candidate consistency.
- After the final expiry-timer change, the 37-test update/check/store subset passed again.
- 3 JVM/JUnit native acceptance-gate tests passed (older, required/newer, OFF/unavailable/mismatched cases). These are native pure-rule tests, not an Android application build.
- Browser exercised the actual hook/screen and real anonymous production RPC: build 104 received force; build 106 received none. Native device/Play bridge was simulated. Synthetic OFF, API failure, store delay, active-booking completion, OTP route and payment-operation transitions were checked without modifying production.
- Mandatory Back/Escape could not dismiss, Update Now opened the official native store action, pending update blocked new acceptance after completion, and English/Hindi/Telugu at 320/393/412px had fitting visible buttons and no horizontal overflow; screenshots inspected.
- Supervised TypeScript/build checks reported build OK after changes; git diff --check passed. No manual project build/typecheck was run.

## Remaining release/platform limits
- Real signed-in worker session could not be minted for the user-managed Supabase project. Actual booking completion-to-update handoff and physical foreground/background/store-return tests remain unverified.
- Worker iOS needs an existing Admin Update Manager entry with its real store ID and a supported iOS native target before it can be activated; no listing or backend infrastructure was invented.
- Android SDK/signing setup and the highest uploaded Play build are unavailable, so no APK/AAB was packaged. Build 107 remains provisional until packaging confirms/increases it in both version files.
- Installed binaries do not receive these source fixes automatically: the prepared release must be packaged and distributed through the approved release process. No automatic publication, OTA activation or deployment occurred.

## Packaging handoff
Use the latest repository revision, the existing production-build + Capacitor-sync workflow and Android bundle verifier. Confirm the highest Play version code with the existing release planner before signed packaging. Native Play-availability and native acceptance changes require the new Android binary; do not treat a source commit or opening the store as an installed update.
