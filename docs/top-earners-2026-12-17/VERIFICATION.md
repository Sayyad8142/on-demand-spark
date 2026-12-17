# Top Earners daily / weekly / monthly enhancement

This is the historical staging report. The approved production installation and current release gates are recorded in [production/INSTALLATION.md](production/INSTALLATION.md).

## Release status
Prepared and verified with offline synthetic data. **Not live:** the additive `get_my_community_earnings_board()` read requires owner approval and installation. Until then Top Earners shows an honest unavailable/retry state, not estimated amounts. Do not publish this change before approving and verifying the new read. No production database writes, Edge deployments, payout calls or mandatory-update changes were made.

## Confirmed cause of the previous limitation
The existing `get-worker-leaderboard` source returns only `earningsToday`, and both personal and worker cards render that field. The service sums `worker_payouts.payout_amount`, filters settlement states and payout creation dates, rather than the authoritative `worker_earnings.earning_inr` completed-booking ledger. It also selects the top 50 by performance before ranking earnings, which can omit a higher earner and the caller. Its locale-string-to-Date midnight conversion loses the explicit IST offset. These are source-confirmed defects; the hosted Edge implementation was not downloaded or exercised with a real worker session in this request.

Live SELECT-only audit confirmed:
- `get_my_earnings` uses `worker_earnings.earning_inr`; no current-price or commission recomputation is needed.
- The ledger has a unique booking-id constraint and positive-amount constraint, and statuses awaiting_payout, prepared, processing, paid, failed, held, reversed and settled_offline.
- The existing Admin `get_worker_ranking_board` verifies a signed-in caller, requires exactly one `workers.user_id` mapping, restricts to assigned community overlap, and retains its existing active/approved peer and own-worker rules.
- A partial `(worker_id, completed_at)` completed-bookings index and the unique ledger booking index already exist.
- The new RPC was absent at audit time.

## Implementation
- New Top Earners personal banner and worker cards show Today / This Week / This Month together, with name, picture, existing performance-level thresholds, customer rating and jobs completed today.
- Today / Weekly / Monthly control defaults Today. Period selection persists in the URL and reuses one aggregate response, without per-worker or per-period API calls.
- Positive equal amounts share competition rank (1, 1, 3), with stable worker-id ordering inside a tie. Shared ranks share the same medal. Zero earns no rank and no medal. Every card keeps all three amounts visible.
- English, Hindi and Telugu, green amounts, pink selected controls, wrapping names and three-column mobile amounts. Never truncate monetary values.
- Account-keyed in-memory TanStack Query cache; abortable six-second read; fresh read on each screen mount and refresh on confirmed bookingCompleted, foreground/Android resume, reconnect, focus and the existing 15-second leaderboard cadence. Legacy leaderboard polling pauses while Top Earners is open. No booking listener carrying private peer records is added. Query errors hide stale totals and offer Retry.
- Existing Top Workers board order, rank, score, badges and reads are unchanged. No Top Earners result feeds dispatch, scoring or payouts.

## Calculation methodology
The staged no-argument, authenticated-only RPC calls the existing community board for its complete permitted pool (no pre-selection by performance). One aggregate query joins completed, non-demo bookings to the existing unique earnings ledger on both booking and worker identity. It returns only public card fields and three totals plus today's jobs.

Boundaries are explicit `date_trunc` in Asia/Kolkata, converted back to timestamptz: today midnight, Monday midnight and first calendar day of the month, inclusive through one captured server `now()`. The scan begins at the earlier of week/month starts, retaining a week spanning two months or years. Earnings use recorded net `earning_inr`, including recorded tips/fees as already calculated by the server. Eligible ledger states include failed and held because earnings are independent of payout settlement; reversed, unknown, negative/missing, wrong-worker, cancelled, demo and future records contribute no earnings. Completed jobs without a ledger row are counted as jobs but no amount is invented.

## Modified source and staged database files
- `src/components/BookingLeaderboard.tsx` — mounts the dedicated earner panel only on Top Earners; preserves Top Workers.
- `src/components/EarningsLeaderboard.tsx` — shared banner/cards, selector and account-scoped read/refresh.
- `src/lib/earningsLeaderboard.ts` — strict public-field parser and earnings-only ranking/ties.
- `src/i18n/earningsLeaderboardMessages.ts` — three-language messages.
- `src/components/__tests__/EarningsLeaderboard.test.tsx` — visible fields/languages/periods, retries, completion/resume and account switching.
- `src/lib/__tests__/earningsLeaderboard.test.ts` — ranking, ties, zero and malformed replies.
- `src/test/security/communityEarningsBoard.test.ts` — executes staged SQL offline against synthetic schema/identity fixtures.
- `docs/top-earners-2026-12-17/001_top_earners.sql` — additive RPC, no execution here.
- `docs/top-earners-2026-12-17/ROLLBACK.sql` — removes only the new read, no earnings data.
- `docs/top-earners-2026-12-17/LIVE-DEPENDENCY-AUDIT.md` — read-only source, constraints, index and RLS evidence.
- `roadmap.md` — verification and approval gates.

No existing database function is modified. The new read depends on the current Admin board; review that dependency with the Admin owner before installation. Offline identity fixtures simulate the audited board's community contract; they are not evidence of a hosted worker authentication test.

## Test evidence
- 34 focused tests passed before the final explanation-translation assertion; final regression results recorded below.
- Synthetic SQL cases: IST day/week/month inclusive boundaries, future exclusion, Sunday/Monday rollover, month/year-crossing week, all eligible states including failed/held, reversed/invalid/cancelled/demo/negative/wrong-worker/missing ledger entries, unique booking deduplication, zero workers, community isolation, missing/unknown identity and anonymous execute denial.
- Visible component checks: all three totals on actual rendered cards, own rank changing by period, one aggregate request on switches, completion and native-resume callbacks, retry, account switching, no zero medals, en/hi/te.
- Real served BookingLeaderboard rendered in an isolated browser harness with intercepted synthetic network responses. Both committed baseline and current screen captured at 1280×1800 and 360×800. English/Hindi/Telugu, all period controls, visible amounts, no horizontal overflow and zero page errors passed. No real worker or financial data was used. Preview bridge WebSocket local-network warnings are unrelated to the component and were not treated as Android evidence.
- Screenshots supplied alongside this report: baseline mobile and enhanced English weekly. Enhanced Hindi and Telugu were also inspected during testing. All screenshots use synthetic example amounts, not live earnings.

## Installation and Android verification gates
1. Obtain separate owner approval to install only `001_top_earners.sql`; check existing board signature and ledger constraints/indexes match this audit. Rollback removes only the new read.
2. Use two authorized worker sessions in different communities and an unsigned session; verify allowed pool, peer public fields only, rejection, exact own identity and real ledger totals at IST boundaries. Never create payouts or beneficiaries for this test.
3. Compare totals with the same existing authoritative ledger entries; do not compare settlement dates/statuses. Confirm full community pool, own rank, ties and zero earners.
4. On an authorized physical Android test phone, open Worker Ranking → Top Earners. Test Today/Weekly/Monthly, en/hi/te, 320/360px layouts, large amounts/names, offline/retry/reconnect, background/resume and an already-authorized completed-booking refresh. No device is connected here, so physical verification is pending.
5. Do not publish or activate an update until live verification, Android device checks and release/signing approval are complete.

## Final automated check results
- Final full regression: **213 files / 2,001 tests passed**. The focused SQL/UI/ranking suite is **34/34**.
- Final platform type-check entry: **build OK**; production Vite build passed. Existing chunk-size/dynamic-import warnings remain nonblocking.
- Android Gradle `testDebugUnitTest assembleDebug`: **21 suites / 160 tests**, zero failures/errors; debug compilation passed.
- Final Android sync: **108/108 files byte-identical** to production dist. Permission-bundle checks passed. The packaged leaderboard contains both `get_my_community_earnings_board` and `earningsPeriod`.
- Independent source review completed with one stale-Android-assets finding from its pre-sync snapshot. Final synchronization/package checks above resolved it. Minified bundles were verified through hashes/markers, not a full independent source review of every generated file.
- Physical Android: **not tested**; `adb devices` lists no attached device. Simulated native-resume callbacks and Gradle compilation do not prove physical WebView behavior.
- Debug test APK available: version **10.0.10 / build 110**, debug-signed, 56,699,624 bytes. SHA-256: `2d14c5f0cce3838784552cc7151461f006708e158c9d5781e82db8aefae6f0ba`.
- This test APK cannot replace a production-signed installation. Use a spare authorized test phone or arrange owner signing; never uninstall a worker's live app to force installation. Live earnings in this APK remain unavailable until the read is approved and installed.
- No release signing, publication, mandatory-update activation, production SQL, bank submission, beneficiary creation, booking mutation or payout occurred.
- Source commit is provided in the closing message and delivered report.
