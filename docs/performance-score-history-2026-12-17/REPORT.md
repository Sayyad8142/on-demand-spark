# Performance Score History — implementation report

## Release decision

PREPARED FOR COORDINATED INSTALLATION, NOT READY FOR PRODUCTION ACTIVATION. No production migrations, Edge function deployments, real-worker tests, publishing or Mandatory Update activation were performed. The new card explains that history is unavailable until the approved reader is installed. Physical Android testing and signing remain pending.

## Existing scoring system and inconsistencies

See `AUDIT.md` for the exact production functions, triggers, cron, current/V2 configuration, point values and read-only statistics. The official current calculation is unchanged. No new performance rule, dispatch behavior, rating mutation, step penalty, availability rule, OTP policy, payment, payout or notification mechanism is introduced.

The observed mismatch is display precision: stored components in `score_reason` are rounded to one decimal, while the stored final score is rounded to two. Six of 51 workers differed by up to 0.05 when those rounded components were summed. The existing score card and breakdown are preserved; history does not use that lossy string. Exact server components and a limit/final-rounding adjustment are captured for subsequent updates.

Prior shadow samples are incomplete and not authoritative change events. No historical reconstruction/backfill is attempted. Installation records the actual current score as an opening balance; no worker score/status is updated to manufacture history. Unknown scores remain unknown. On a first change without prior exact components, missing evidence is clearly labelled and not invented.

## What workers can see

- The existing pink-and-white Performance Score card retains its current breakdown and the disclaimer that the score does not determine offer order.
- Recent Score Changes shows only the latest three real server events, IST dates and signed green/red changes.
- View Full Score History opens a separately loaded sheet: all/earned/deducted, 7 days/30 days/all time, newest first and sequence-based older-page loading.
- Each entry shows reason, exact difference, previous/updated scores, time, a uniquely evidenced booking reference when available, a simple explanation and expandable component changes.
- Natural completion-point expiry and recorded-activity expiry are described as automatic, not mistakes. Increased deductions and expired/reduced/reversed deductions have separate wording. Late Start deductions, not-reached incidents, worker-fault incidents, missed alert replies and connection deductions use separate existing-rule explanations when exact evidence is available. Multiple causes stay one atomic change with separate explanations.
- English/Hindi/Telugu cover all 80 labels and every supported reason/explanation, labels, filters, loading/error/unavailable/empty/retry states and Close. Exact decimal strings are copied, not recalculated by the phone.

## Database package

`001_history.sql` adds:

1. `worker_performance_score_history`: worker ID, increasing per-worker sequence, unique event UUID, event type/reason code(s), previous/updated NUMERIC score, exact NUMERIC difference, exact component changes, optional booking UUID, policy version and server observation timestamp. Sequence 0 is the real opening balance, not a change.
2. `worker_performance_score_snapshot`: last exact scoring components/evidence/score and sequence; advances observations even if net score remains unchanged, without fake history.
3. `worker_score_history_contract`: installed calculator fingerprint; the reader fails closed on a changed calculator or active V2 policy.
4. `_record_performance_score()` with `score_history_record` trigger on worker INSERT/score updates. All actual known-to-known score changes are captured, including direct recorded adjustments. Row locking serializes simultaneous changes; repeated unchanged recalculations produce no duplicates.
5. `_deny_score_history_mutation()` plus statement trigger: immutable history, including TRUNCATE protection.
6. `get_my_performance_score_history(p_limit,p_before,p_direction,p_days)`: verified-session, unique-own-worker reader, maximum 20 entries, no worker ID accepted, exact string-valued numbers and independent all-history reconciliation. No raw-table fallback or approximate frontend history exists.
7. `recalc_worker_priority_score_one(uuid)`: original calculator preserved verbatim except a transaction-local exact observation immediately before its existing UPDATE and context cleanup immediately afterward. The migration verifies the saved production fingerprint before replacing it. Original formulas, filters, worker lock, rounding and writes are unchanged; a separate byte comparison confirmed every original calculator statement after removing only observation/cleanup statements.

`BASELINE.sql`, `ROLLBACK.sql` and `COMPATIBILITY.md` provide the backup, review guard, no-write-gap installation and evidence-preserving rollback. No Edge function or cron changes are required. The existing scheduled recalculation remains the authority and time cadence; this feature does not generate extra recalculations.

## Security verification

Offline PostgreSQL tests exercised verified-session identity, distinct worker isolation, ambiguous/anonymous linkage, revoked client writes, own-worker RLS, immutable UPDATE/DELETE, maximum page limit, stable ordering, exact delta checks and full reconciliation. The migration does not select customer Completion OTP or private customer/payment/FCM data. Deleted worker records no longer grant history access; history has no deletion-blocking/cascading worker or booking FK.

Client reads are account-keyed and abortable, with session-generation protection against delayed logout/account-switch responses. Missing backend installation is an explicit unavailable state; a broken request does not erase or fabricate score events. The only frontend history refresh on score change reuses the existing score observation, not a new subscription.

Atomicity means a ledger insert error rolls back the associated score transaction. This is intentional but can affect the booking transaction that triggered recalculation: staging latency/failure testing and a coordinated installation window are required. No claim of live installed RLS/ingestion verification is made before deployment.

## Verification

- The exact final guarded migration package was re-tested after the full run: all 28 focused tests passed. Concurrent submissions were exercised as queued concurrent PGlite calls; true multi-connection staging stress remains pending.
- Focused new tests: 28 passed (18 offline PostgreSQL ledger tests, 5 strict reader tests, 5 account-scoped request tests).
- Existing OTP regression that timed out during the first full run: separate rerun passed. The combined focused rerun was 4 files / 51 tests.
- First full run: 204 files, 1,906 passed / 1 offline database-fixture setup timeout. No app assertion failed. The second full run passed 204 files / 1,909 tests. The final full run including every completed deduction-explanation test passed **204 files / 1,911 tests**; its offline setup allowance is 30 seconds, with one test worker. The app's history request deadline remains 6 seconds.
- Browser: actual Profile card and full sheet with isolated mocked data; three recent changes, exact signed amounts, IST, en/hi/te, direction/date filters, cached pagination, 360px layout, missing migration, stalled request/timeout, navigation remains usable, manual recovery and live-score-driven history refresh. No production requests were sent.
- Screenshots are simulated test fixtures, not production worker evidence. No fabricated fixture values are used as app fallback data.
- Production build passed. Android sync and permission/approval/OTP asset verifier passed. All 108 production assets are byte-identical to Android copies; SHA-256 list in `ASSET-CHECKSUMS.json`. The lazy full-history chunk is 3,375 bytes; largest JS chunk 741,398 bytes. The existing largest App asset was 741,308 bytes; the final asset is 741,398 (+90 bytes). Profile grew from 60,374 to 91,161 bytes, deferred to Profile; the 3,375-byte full-history sheet is separately loaded on tap. Native APK/AAB compilation, signing, physical device performance and battery tests were not performed.
- Independent initial review found the unsynchronized Android bundle; assets were then rebuilt/synchronized and checked. The additional generated-asset review reported no retained findings: hashes and bundle references passed, while complete vendor/minified bodies were not read. Independent production-to-Android byte comparison was performed directly here because the review snapshot excludes dist.

## Battery and performance

No Home/startup history request, new heartbeat, continuous background service, wake lock, token regeneration, reminder, polling or realtime channel is added. Profile reads 3 events; full history loads only on request and older pages only on tap. In-memory caching is account-scoped, and language switching reuses history instead of downloading it again. Slow/stalled history does not block Profile/navigation and terminates with a retry state. Low-end physical timing and energy consumption remain unmeasured.

## Modified files

- `src/components/profile/PriorityScoreCard.tsx`
- `src/components/profile/RecentScoreChanges.tsx`
- `src/components/profile/ScoreHistoryEntry.tsx`
- `src/components/profile/ScoreHistoryPanel.tsx`
- `src/hooks/usePerformanceScoreHistory.ts`
- `src/lib/performanceScoreHistory.ts`
- `src/i18n/performanceScoreHistoryMessages.ts`
- `src/hooks/__tests__/usePerformanceScoreHistory.test.tsx`
- `src/lib/__tests__/performanceScoreHistory.test.ts`
- `src/test/security/performanceScoreHistory.test.ts`
- This documentation/migration/screenshots package and `roadmap.md`
- Regenerated Android web assets/index (no native booking/notification source changes)

The previously accepted reliability and connectivity commits are ancestors of this work. Diagnostic uploads and the device-registration-v2 gate remain OFF. Existing native reminder capabilities were not changed; production reminder activation remains owned by the coordinated backend.

## Remaining approvals and risks

1. Owner approval and coordinated Admin installation of the staged migration; validate a fresh production baseline first.
2. Authorized isolated hosted-worker tests for actual production-compatible authentication, event attribution, pagination and reconciliation.
3. Physical Android checklist, low-end timing/battery measurement, native build/signing, final Play version verification and separate publication approval.
4. V2 ledger integration is intentionally not activated: any future V2 promotion requires its own compatibility review.
5. The first exact component baseline may be unavailable; generic first-change explanation and unknown prior component values are deliberately honest. Direct adjustments without a recorded reason cannot be attributed to a particular Admin or booking; they are labelled recorded adjustments, not fabricated penalties.
6. After rollback, no later changes are tracked. Never silently resume this ledger across that gap; create an approved new tracking segment/opening balance.
