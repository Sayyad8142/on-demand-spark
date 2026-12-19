# Score History complete-flow audit — 19 December 2026

## Final recommendation

**NO-GO for claiming Score History fixed in production or releasing/activating it. GO for the reviewed Worker candidate and controlled spare-device APK testing only.** The live history backend is absent and no production migration has been authorized or executed. Genuine authenticated worker history and screenshots of two working production months cannot be supplied from nonexistent records. This report deliberately does not call simulated layout checks end-to-end verification.

## Confirmed root cause

The headline score and history are separate reads. The existing authoritative worker reader loads `workers.priority_score`; it is already populated. The history hook calls `get_my_performance_score_history(p_limit,p_before,p_direction,p_days)`. Fresh production catalog inspection found no history reader, history table, snapshot or contract registry. PostgreSQL/Data API missing-function responses produce the accurate unavailable state. With no complete ledger, monthly gained/lost remain unknown, not zero. This is a missing production installation/recording problem, not a pink-page styling problem or phone update problem.

Production SELECT-only findings on 19 December:

- `worker_performance_score_history`, `worker_performance_score_snapshot`, `worker_score_history_contract` absent; no score-history functions returned by the function inventory and no history recorder installed.
- 51 workers, all 51 with stored official scores; no duplicate non-null user IDs in the inspected worker linkage.
- Scorer `recalc_worker_priority_score_one(uuid)` MD5 `4fd08a605cd0c51f7b7c8df250fe1abe`; all-worker scorer MD5 `f89b7f7ce28fe2b86b62513693580900`, matching the saved baseline.
- `psv2_state`: current scoring, equal dispatch, integration_ready=false, otp_component_live=false.
- Existing score-refresh triggers on booking updates, reach/fault inserts and worker reactivation remain. Active cron job 25 calls `recalc_worker_priority_scores()` every 15 minutes.
- Existing worker SELECT/UPDATE policies require `user_id=auth.uid()::text` and `deleted_at IS NULL`; Admin access is protected by `is_admin()`.

The current score's calculation and source values were not rewritten or recalculated in production. No real worker booking, rating, availability, dispatch, payout or Admin setting was changed.

## Historical evidence and recovery

Observed monthly source counts (IST):

| Supporting source | November | December |
|---|---:|---:|
| Completed bookings | 184 | 91 |
| Reach events | 54 | 20 |
| Fault events | 0 in queried period | 6 |

There are 31,530 V2 snapshots for 47 workers, from 25 November to 2 December. V2 audit and penalty tables contain zero rows. These snapshots are periodic shadow samples, not the exact official score-transition chain. Current score reasons are overwritten and rounded; source rows alone cannot recover complete before/after scores, concurrent factors, caps, activity/online/ACK inputs or exact event reasons.

**No reliable exact-history backfill source was found in the inspected records. No estimated/fake changes or backfill were generated.** November and all pre-installation December score history remain unavailable. Installation can capture real opening balances only; they are not points earned. Future change recording starts only after an approved installation. Missing periods must stay visibly missing/partial even if a worker's present score happens to equal an earlier sample.

## Backend corrections prepared, not installed

The original 17 December synchronous recorder could roll back a worker-score update and the booking completion whose trigger invoked it. The corrected **review candidate** under this folder:

- Preserves every original calculator statement, formulas, filters, worker lock, rounding, UPDATE, callers and cron cadence; a test strips only observation/cleanup blocks and compares byte-for-byte to the baseline.
- Isolates observation construction and history recording in exception subtransactions. Ordinary ledger/context exceptions do not abort the original worker/booking write; nested gap-marker failures are also isolated.
- Adds a private, sanitized SQLSTATE-only first-gap marker. Snapshot discontinuity, unknown transitions, broken adjacent chain, missing sequence or known gap prevents a false reconciliation.
- Retains worker-row serialization and unique per-worker sequences/event UUIDs. Unchanged scores do not manufacture change events.
- Uses verified-session/no-worker-ID own-history RPC and own-worker RLS, refusing anonymous, ambiguous, missing and soft-deleted links. No worker/customer/booking deletion-blocking FK or private OTP/payment/token data is added to history.
- Captures real opening balances, retains unknowns, makes history append-only, and provides a guarded evidence-preserving rollback.
- Adds `tracking_start`, `history_complete`, `history_revision` to the existing v1 reply without changing its parameters or required old-client shape.
- Uses conservative reasons when exact prior evidence is unavailable. Decreased incident counts are not automatically called natural expiry; booking expiry requires every removed prior booking to be supported by an expired timestamp.

**Remaining recording safety limits:** synchronous queries can still add latency or lock waits. Ordinary failure isolation is not a guarantee under upstream global deadlines, process termination, disk exhaustion or database outage. If both recording and gap storage fail and subsequent unrecorded changes net to the previous score, the gap could be undetectable. This candidate is therefore not certified lossless recording under outage, and is not an approved production solution. Restored full-chain, realistic lock/failure/latency tests and an owner/Admin recording-versus-timing decision are required.

## Admin coordination

Read-only checkout of **Didi Now Dashboard**, snapshot `9cce7588`, found a previously prepared asynchronous safety package in `docs/performance-score-history-safety-2026-12-17/`. Its independent consumer removes scoring/history from booking transactions but replaces immediate source-triggered score updates with enqueue + scheduled processing. That changes score-update timing, which this request forbids changing without a separate decision. It also specifies a v2 unknown-segment reader that the present Worker v1 reader does not consume. It is not installed in production and must not be stacked with either synchronous proposal.

`ADMIN-PROMPT.md` provides the complete separate implementation prompt, chosen-package review, corrected SQL/rollback references, historical-evidence policy, backup/restoration and verification gates. It does not grant installation approval. Cross-project files were read only; no Admin source was changed. The final architecture/production package remains an Admin/owner decision because no design can honestly promise lossless every-event recording during a complete storage outage while guaranteeing unchanged immediate business writes.

## Worker corrections

The existing full-screen pink-and-white page, both tabs, day ordering, expiry colors, current-score readers and Android Back behavior are retained.

- Strictly parse additive coverage metadata; legacy replies cannot certify whole-month zero.
- Show actual recorded nonzero gains/losses after all pages load, with a clear partial-history warning when the month is incompletely tracked.
- Show zero only when the server certifies coverage from at/before that month's IST start and reconciles the chain.
- An empty untracked month is missing history, not “no changes.”
- Compare revision, current score, reconciliation and coverage across cursor pages; inconsistent reads show retry instead of mixed monthly totals.
- Preserve errors/offline/loading and account-scoped aborts. Retry reissues the history request; a hook test exercises failure → refetch → successful re-pagination. Missing worker resolution still retries the profile.
- English, Hindi, Telugu cover both added coverage messages. No extra history timer, dispatch subscription or background request was introduced.

## Verification results

- Focused history/security suite: **77 tests, six files passed**. Includes unchanged-scorer parity, exact increases/deductions/expiry, IST boundaries, multiple daily events, conservative zero, partial periods, account isolation, soft deletion, malformed context, simultaneous queued updates, double recorder/logging failure, preserved booking completion, rollback and actual hook retry/re-pagination.
- Native PostgreSQL 17 isolated selected-schema rehearsal: **9 assertions passed**, including **eight genuine separate concurrent sessions**, all eight committed events/no duplicate sequences, own-worker RLS, preserved booking completion and official score during ledger exception, visible gap, guarded rollback. This is real local PostgreSQL, not mock SQL, but it is NOT a restored production database or full production business chain.
- Full frontend suite: first run **217 files / 2,131 tests passed**. Final run **217 files / 2,133 tests passed**; the final exact-evidence SQL correction also passed its 24 focused tests and native PostgreSQL rehearsal again.
- Latest platform TypeScript entries: **build OK**. Targeted lint passed. Production Vite build passed (existing large-chunk warning only).
- Independent review: clean, **0 retained findings**; production-scale and real-worker gates remain explicit.
- Running component checks: en/hi/te at **320/360/1280px**, both tabs, exact recorded subtotals, partial/missing periods, no horizontal overflow and Back. Screenshots use clearly labelled synthetic fixtures, not actual worker history. Preview-only WebSocket local-network warnings were unrelated to the screen and no runtime screen exception remained.
- Android synchronization and existing permission/approval/OTP bundle verifier passed. Native build **BUILD SUCCESSFUL**, 348 tasks; **23 suites / 167 tests**, zero failures/errors/skips.
- APK ZIP integrity and v2 debug signature verified. Package `app.didisnow.worker`, **10.0.11 (111)**, minSdk 24 / targetSdk 36. **109 packaged public files** byte-match synchronized production output; only `sounds/.gitkeep` is intentionally absent. No native booking/notification source change. No ADB phone was attached.

## APK

`Didi-Now-Partner-Score-History-Backend-Candidate-10.0.11-111.apk`

Size: 56,659,198 bytes. SHA-256: `802a2f57a2e3009603896a8149074657da9851009cd4a144dade97b4dbd14991`.

Debug-signed controlled-test candidate, not a production-key upgrade or Play release. Use a spare authorized phone. Do not uninstall an operational worker app to bypass a signing conflict; matching production signing is a release-owner task. Version remains the owner's existing 10.0.11 (111); this is a new source candidate, not a new store-version claim.

## Actual worker-level and physical verification

No usable authenticated worker session was supplied in this environment. The live SELECT-only audit verifies installation absence, not an impersonated worker login. No fabricated token, service-role impersonation, real score mutation or booking/payment seeding was used. **Genuine worker monthly retrieval: blocked, not passed.**

After separate approved installation, use two workers through normal phone OTP login and compare the raw own-session reply to every displayed event and exact monthly sums. Verify cross-account denial, stale/expired/ambiguous/deleted sessions, cursor consistency during actual source changes, foreground/resume/offline/retry, hardware/gesture Back and en/hi/te on small Android WebViews. Verify genuine increases, deductions and evidenced automatic expiry without causing real customer/financial side effects. November cannot be shown working unless a newly verified authoritative historical source is found. Capture privacy-safe actual screenshots only then.

## Modified files

- `src/lib/performanceScoreHistory.ts`: strict optional coverage contract.
- `src/lib/scoreHistoryMonth.ts`: verified whole-month coverage rule.
- `src/pages/ScoreHistory.tsx`: partial/missing periods, conservative totals and cross-page consistency.
- `src/i18n/performanceScoreHistoryMessages.ts`: en/hi/te coverage explanations.
- `src/lib/__tests__/performanceScoreHistory.test.ts`, `scoreHistoryMonth.test.ts`, `scoreHistoryScreen.test.tsx`.
- `src/hooks/__tests__/usePerformanceScoreHistory.test.tsx`: actual hook retry/re-pagination.
- `src/test/security/scoreHistoryRecordingSafety.test.ts`: revised candidate SQL safety/parity/rollback tests (old package/tests retained as historical baseline).
- `docs/score-history-backend-2026-12-19/`: staged SQL, baseline/rollback, Admin prompt, recovery gates, native separate-session script/results, APK verification and report.
- Generated `android/app/src/main/assets/public/` bundle/index via Capacitor sync; `roadmap.md`.

Production functions, migrations, database settings, scoring weights/rules, dispatch, booking mutations, earnings/payments/payouts, authentication and native alert/OTP logic were not deployed or modified.

## Remaining blockers

1. Owner/Admin decides between cadence-preserving failure-gap tracking and a separately approved durable asynchronous design; do not silently change update timing.
2. Current private database backup and verified restoration, complete trigger-chain and realistic contention/failure/latency/capacity rehearsal.
3. Explicit selected-migration installation approval and actual installation.
4. Genuine worker history/ownership/month reconciliation and physical Android evidence; actual previous-month history may remain permanently unavailable.
5. Normal production signing, highest Play version check, separate publication approval. Nothing was published or enabled.

Repository operations are limited by the platform: no fetch, branch switch, push or PR creation/merge tool was available. The source commit is not a release or production installation.
