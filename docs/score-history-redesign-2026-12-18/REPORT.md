# Score History redesign — 18 December 2026

## Scope and stage decision

The Worker App's full history is now a dedicated protected `/score-history` page rather than a modal. No production SQL, scoring calculation, dispatch, booking, payment, payout, Admin management, version, Android theme or native business logic has been changed. No app publication or mandatory update is authorized or performed.

Implementation and controlled-test verification are recorded below. Production history activation remains NO-GO pending separate approval and backend safety verification. Physical Android verification requires an authorized phone.

## Dropdown audit: confirmed facts and limitation

The old Profile `RecentScoreChanges` rendered a Radix Dialog with a lazy `ScoreHistoryPanel`. That panel rendered two **HTML native selects**: Change type (All changes/earned/deducted) and Time period. Their closed controls had web Tailwind colors, but their options had no application-controlled Android chooser implementation. On Android WebView these use a platform-owned radio-choice popup, outside the web modal and CSS layout. Android `AppTheme` inherits `Theme.AppCompat.Light.DarkActionBar`; launch theme sets a white background. Web foreground/background use independent CSS tokens. The current stylesheet defines a light palette, not a separate dark-token theme; Tailwind has class-based dark variants. Therefore the native chooser and web modal are different rendering/theme/focus systems; web styles do not reliably define the open Android option-list presentation.

This confirms the code path responsible for opening the native popup, not a device-specific cause of invisible option text. No physical phone, Android screenshot/log, WebView version or accessibility tree from the faulty chooser was available. It would be inaccurate to claim the precise blank-text cause (OEM/WebView theme rendering versus modal/focus interaction) has been reproduced. Runtime evidence available here contained no corresponding native exception.

The replacement removes the entire dialog, both native selects, dropdown-specific URL filters and lazy panel. It does not recolor options, change Android theme, mask a white popup, or introduce a substitute popup. Browser checks assert no dialog or combobox on the new screen; final Android bundle inspection must also show the new route and no old panel.

## Read-only production backend findings

Fresh SELECT-only catalog queries on 18 December confirmed:

- `worker_performance_score_history`: absent.
- `worker_performance_score_snapshot`: absent.
- `worker_score_history_contract`: absent.
- `get_my_performance_score_history(integer,bigint,text,integer)`: absent.
- Consequently, there are no installed history-table permissions/RLS or operational ingestion to certify. The missing reader is mapped to an explicit unavailable state, not fictional events or zero monthly totals.
- Official `recalc_worker_priority_score_one(uuid)` fingerprint remains `4fd08a605cd0c51f7b7c8df250fe1abe`, matching the saved 17 December baseline; the all-worker calculator fingerprint is `f89b7f7ce28fe2b86b62513693580900`.
- `psv2_state`: current scoring, equal dispatch, integration_ready=false, otp_component_live=false.
- Existing score-refresh triggers remain on bookings, worker_fault_events, worker_reach_events and worker reactivation. No history-recording trigger is installed.

The old “after the approved update is installed” sentence came from the frontend's explicit missing-RPC fallback. Installing an Android update alone cannot install the database reader. It has been replaced in all three languages with an accurate history-not-yet-enabled explanation.

Previously staged SQL remains untouched in `docs/performance-score-history-2026-12-17/`. It prepares append-only exact score events, a server fingerprint guard, own-session/no-worker-ID RPC, own-worker RLS, snapshots and rollback. Its offline isolation tests pass; that is **not** proof of live installed RLS or recording. Historical V2 samples/rounded score strings are not a genuine official event ledger and are never used to reconstruct history.

### Recording/booking-completion risk retained as an activation gate

The staged history recorder executes in the same transaction as worker score changes. A ledger-insert failure can roll back the score update and the booking-completion transaction whose trigger called it. Its installation also locks workers, potentially queuing operational writes. Approval must therefore be preceded by a fresh source/fingerprint audit, realistic staging latency/failure tests (including booking completion), true multi-connection ordering tests, an agreed installation window and recovery verification. This request neither installs the package nor changes that recording/rollback policy.

## New screen and data accuracy

- Top-left Back link returns to Profile; a screen-scoped Android Back listener also returns to Profile and cleans up on exit. A visible existing update prompt keeps ownership of Back.
- Current Priority Score uses the same existing authoritative current/V2 display readers as Profile; it is never calculated from month totals.
- This Month defaults on open; Last Month is a simple accessible tab. The tab choice is stored in the route's search parameter using replacement navigation, so Back is not trapped cycling through month choices.
- IST calendar month boundaries and day groups; newest date/time first with server sequence tie-breaker. Every distinct real event remains visible, including multiple changes on the same day.
- Exact server decimal strings are summed with integer decimal arithmetic solely for monthly gained/lost display. Neither the official score nor unsupported daily changes are reconstructed.
- The existing v1 RPC supports cursor pages, not calendar-month aggregates. The page loads its own full ledger in 20-event pages on screen, without polling; totals stay `—` until all pages are successfully read. Switching months reuses the account-keyed data. Each request retains the existing six-second deadline/session-generation safeguards. Large ledgers may take longer; a future separately approved month-aggregate reader could reduce reads but is not introduced here.
- Invalid/non-decreasing cursors and duplicate cross-page events are rejected instead of looping or double counting. Missing reader, paused/offline requests, initial/older-page errors and retry do not invent amounts. Missing profile resolution is an error, and Retry retries that profile rather than a disabled history query.
- Gains green, deductions red; explicitly evidenced natural expiry orange. Mixed/unclassified changes are not guessed to be natural expiry.
- Each transaction shows a translated reason, signed points, IST time and recorded previous/updated scores. Multiple reason codes are preserved without adding card clutter. One compact expiry explanation appears on the screen.
- Complete English/Hindi/Telugu display. Small-screen layouts have no horizontal overflow; tabs stay at the top while history scrolls.

## Verification

- Focused history/security tests: **49 passed** across five files. Includes monthly boundaries/IST rollover/leap year, exact decimal totals, day ordering, expiry versus mixed penalties, duplicated events, pagination failure/cursors, anonymous/ambiguous/two-worker ownership, append-only ledger, existing scoring/rollback, translated navigation, screen-scoped Android Back and failed-profile retry.
- Complete regression: **216 files / 2,087 tests passed**, with two test workers. The full log includes the final 12 screen tests and eight reader tests.
- Platform TypeScript check: newest entries report **build OK**.
- Production build and Capacitor Android synchronization: **passed**. Existing permission/approval/OTP bundle checker passed; **108 production files** byte-match Android assets. The dedicated route/month panel is present and the old ScoreHistoryPanel chunk is absent. Incidental icon regeneration was restored to preserve existing artwork.
- Browser: en/hi/te at 1280×1800, 360×900 and 320×900; Profile history-link and Back, both months, 20-event cursor contract/multiple-page fixture aggregation, exact totals, all same-day changes, single expiry explanation, zero dropdown/modal, no horizontal overflow. Missing-reader and error retry recovery checked in all three languages.
- Independent review found missing native synchronization and a disabled-profile retry gap; synchronization and a tested profile retry corrected both. Follow-up generated-asset review was clean: zero findings; normalized regenerated/deleted JS, stylesheet changes and packaged imports/exports were checked. Final targeted lint also passed without errors or warnings.
- Android compilation: **BUILD SUCCESSFUL**, 348 tasks. **22 native suites / 163 tests**, 0 failures, 0 errors, 0 skips. APK ZIP integrity and v2 signature passed. All **109 packaged public files** match synchronized source; the only omitted production entry is the expected non-runtime `sounds/.gitkeep`. Package `app.didisnow.worker`, versionName **10.0.11**, versionCode **111**, minSdk 24, targetSdk 36. The old history-panel chunk is absent and the new route/month panel is present.

Browser screenshots use isolated synthetic fixtures only, with all external requests stubbed. They demonstrate layout, monthly pagination, multiple same-day events, signs/expiry and translations—not production worker history. None of these records is saved in the app or sent to production.

## Physical Android checklist

1. Use the provided debug-signed test APK on a spare authorized Android phone. Package remains `app.didisnow.worker`, version 10.0.11 (111); this is not a store release.
2. Do not uninstall an operational worker app merely to bypass a signing conflict. If the installed app uses the production signing key, this debug APK cannot update it. Prefer a spare device without the existing package, or have the release owner sign the candidate with the matching key.
3. Allow installation only for the local trusted installer when Android asks; restore that permission afterward. Sign in through the normal existing OTP process; do not share JWTs or credentials in chat.
4. Profile → Priority Score → Recent Score Changes → View Full Score History. Confirm a full page with Back and two tabs, no dropdown, no white chooser or history modal.
5. Verify both tabs in en/hi/te, scroll at smallest supported width, Back arrow, Android hardware/gesture Back, reopen defaults to This Month, background/resume and offline/reconnect/Retry.
6. With today's uninstalled backend, expect the accurate unavailable message and `—` monthly totals. This is correct, not failed APK installation. No genuine event/color/month-accuracy phone certification is possible until the backend is separately approved and safely installed.
7. After a separately approved staging/backend installation, use two isolated authorized workers to verify own-history isolation, real recorded positives/deductions/expiry, multiple same-day events and IST rollover against the exact ledger. Never create real bookings/payments just to seed visual tests.
8. Capture only the relevant screen/device/WebView version and sanitized errors; keep worker/session secrets out of screenshots and logs.

## Rollback and release gates

UI rollback is a separately prepared source/native rebuild to the previous approved revision; it requires no database rollback because this change executes no migration. Do not execute the old history ROLLBACK.sql against the current uninstalled production database. If backend activation is later approved, its own guarded baseline/rollback and monitoring plan must be reviewed before installation.

GO: source-level redesign after verified checks; test APK installation on a safe spare device after package verification.
NO-GO: production score-history activation, real-history physical certification, Play publication or mandatory update. Needs explicit owner approval, installed and tested secure history backend, authorized physical-device evidence and the normal signing/Play-version gates.

## Modified source files

- `src/App.tsx`: protected lazy Score History route.
- `src/pages/ScoreHistory.tsx`: new dedicated translated month/day screen, current-score reads, state/retry and Android Back.
- `src/components/profile/RecentScoreChanges.tsx`: link rather than modal; recent real events and existing score-change refresh preserved.
- `src/components/profile/ScoreHistoryEntry.tsx`: clean transaction presentation with evidence-based expiry colors; compact recent display preserved.
- `src/components/profile/ScoreHistoryPanel.tsx`: removed obsolete dropdown/modal panel.
- `src/lib/scoreHistoryMonth.ts`: display-only IST grouping, month boundaries and exact recorded-delta aggregate.
- `src/hooks/useScoreHistoryScreen.ts`: on-screen full-page collection, no background polling.
- `src/hooks/usePerformanceScoreHistory.ts`: preserve own-session reader while rejecting invalid cursor/page progress.
- `src/i18n/performanceScoreHistoryMessages.ts`: new en/hi/te labels and corrected availability explanation.
- `src/lib/__tests__/scoreHistoryMonth.test.ts`, `src/lib/__tests__/scoreHistoryScreen.test.tsx`, `src/hooks/__tests__/usePerformanceScoreHistory.test.tsx`: focused rule/navigation/recovery tests.
- Synchronized `android/app/src/main/assets/public/` files, this report and `roadmap.md`.

The platform owns repository synchronization; no fetch, branch switch, merge or direct push was attempted. No GitHub PR tool is available in this environment, so no PR was opened or merged. Final committed revision is provided with the delivered report. Git commit is not publication.

## Test APK identity

Filename: `Didi-Now-Partner-Score-History-Test-10.0.11-111.apk`

Size: 56,657,830 bytes.

SHA-256: `eeb3b2d1d07b3bd036e2b9d33cf5c5043574120cd2c432540f31b74c5a9b1e8c`.

Debug-signed; not a Google Play release or production-key update. Physical Android delivery/display, hardware Back and real-worker history remain unverified. No connected ADB phone was present.
