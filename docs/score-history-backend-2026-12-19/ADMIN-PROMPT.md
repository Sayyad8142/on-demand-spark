# Admin Panel implementation prompt — Score History

## Objective and strict boundaries

Make worker-specific Score History operational only after separate approval. This package is a **review candidate**, not installation authorization. Do not publish, run production SQL, enable a scheduler, modify real worker scores or send notifications during implementation/testing.

The Worker App's 19 December audit confirmed all three v1 history tables and the reader absent in production. Its current score is already available through the existing authoritative worker reader. The current/equal mode and scorer MD5 `4fd08a605cd0c51f7b7c8df250fe1abe` remain unchanged. No amount of Worker UI changes can install the ledger.

## Coordinate the two proposals before any installation

Your project `Didi Now Dashboard` snapshot `9cce7588` already contains `docs/performance-score-history-safety-2026-12-17/`. That asynchronous proposal replaces the immediate recalculator with an enqueue gateway and processes independent worker transactions on the existing 15-minute scheduler. It isolates booking completion from the consumer but changes score-update timing. The owner explicitly requires unchanged recalculation frequency and official scoring behavior for this request. Do not silently install it, stack it with the old synchronous Worker package, or treat old rehearsals as production certification.

Review the included `001_history.sql` candidate as a cadence-preserving alternative. It keeps the original calculator UPDATE and all existing callers. Observation construction, recording and optional failure-marker writes are exception-isolated. A history failure commits the original business write, marks incomplete history when possible, and never invents missed events. This is a trade-off: failure can leave unrecoverable intermediate history; it cannot promise lossless recording while allowing every business transaction to commit.

If a durable asynchronous outbox is preferred, present the changed latency, exact event identity, recovery/retention costs and timing impact to the owner for a separate decision. Until then this is NO-GO, not an implicit approval to delay score updates.

## Candidate contents and required corrections/review

- `001_history.sql`: fresh-install, all-or-nothing transaction; locks workers during opening balance + trigger setup; source fingerprint/current-equal guard; exact unchanged scoring statements; immutable append-only ledger; own verified-session v1 reader, no supplied worker ID; deleted/ambiguous/anonymous identity refusal; private snapshot and sanitized gap marker; exact chain/reconciliation and additive coverage metadata.
- `BASELINE.sql`: saved scorer source reference, not a current production backup.
- `ROLLBACK.sql`: guarded scorer restoration, removes recording and revokes reader; retains all evidence and never rewrites scores/bookings. Run only against a confirmed candidate installation after separate approval. Future resumed tracking needs an explicit new segment, not silent reinstallation.
- `src/test/security/scoreHistoryRecordingSafety.test.ts`: offline PostgreSQL tests for score increases, deductions, expiry, isolation, duplicate requests, failure injection, malformed context, double logging failure, retained completion, soft deletion and rerun refusal. PGlite queued concurrency is NOT multi-session concurrency evidence.

Review every added observation query, timeout and lock with production-scale evidence. No SQL exception handler can guarantee availability under database shutdown, disk exhaustion, process termination or an upstream global transaction deadline. The candidate intentionally retains live booking-trigger timing; synchronous SQL can still wait for locks or consume latency. STOP if realistic fault/lock tests exceed the agreed booking latency budget. Do not announce all safety issues solved from offline tests.

The v1 reply must preserve its existing four parameters and fields. Add all of:

```text
tracking_start: ISO timestamp or null
history_complete: boolean (false on any known gap / unknown transition / broken chain)
history_revision: integer string or null (current per-worker last sequence)
```

Return exact decimal strings. Use `reconciled=false` for a known gap even if down/up missing changes make arithmetic net to zero. Never remove the gap silently. The Worker App compares revisions/current-score/coverage across pages and retries inconsistent reads. Old v1 clients ignore these additional fields; new clients show recorded nonzero subtotals with a partial warning and suppress uncertified zero totals. Coverage beginning mid-month is not complete monthly history.

## Historical recovery

Observed production supporting records: 184 completed bookings in November, 91 in December; 54/20 reach-event rows respectively; six December fault rows. These counts are not score deltas. The 31,530 V2 snapshots (47 workers, 25 Nov–2 Dec) are periodic shadow samples, not the official event chain. V2 audit/penalty tables have zero rows. The current `score_reason` is rounded, overwritten and incomplete.

Do not multiply completed jobs by five to backfill: caps, penalties, rating, online/activity/ACK changes, concurrent inputs and final rounding alter the actual delta. Do not label a reduced incident as automatic expiry without original timestamp/window/reversal evidence. Accept historical data only if an immutable authoritative record contains the same worker, exact before/after, exact delta, observation timestamp and supported reason plus a stable unique source ID. If a newly found source meets this, prepare an idempotent source-ID keyed import and prove chain/month reconciliation in isolation before approval. Otherwise no historical change backfill; installation opening balances are reference markers, never earned points.

## Backup, installation and rollback gates

1. Read fresh live definitions, ACLs, RLS, trigger dependencies, cron and settings. Verify exactly one current/equal state. Abort on fingerprint drift or partial installation.
2. Obtain an owner-managed private production backup/snapshot and actually restore it into an isolated environment. This repository source is not a database backup. Do not copy private data into chat or unapproved services.
3. Rehearse the full current trigger chains on the restored environment: acceptance, rejected/timed-out offers, Start/End OTP, booking completion/cancellation, rating, earnings/payout side effects, worker guards, reactivation and scheduled scoring. Keep Firebase/payment destinations disabled or isolated.
4. Run real separate PostgreSQL sessions: same-worker updates, different workers, duplicate recalculations, per-source overlaps, recorder failures, snapshot/gap table failures, contention/deadlock, slow insert, statement cancellation and restart. Prove no duplicate sequence, every observed delta, and unchanged business outcomes. Measure latency; record bounds.
5. Compare baseline and instrumented calculator byte-for-byte after stripping ONLY the observation/cleanup blocks. Verify settings/weights/caps/rounding/worker update and scheduler are unchanged.
6. Rehearse rollback and restore. Preserve ledger evidence, disable the reader, verify original scorer MD5 and every protected RPC fingerprint. Do not create fake continuity after rollback.
7. Present the final chosen package, safety/retention limits, backup evidence, migration/rollback hashes and installation window to the owner. Obtain explicit production installation approval. Installation approval is not publication approval.
8. Only after that approval install the selected package in the agreed window; verify tables/grants/RLS/functions, opening balances, failure flags and no existing booking/score/dispatch/payment changes. Refresh the Data API schema cache using your standard approved procedure if needed.
9. Use two genuine authorized worker sessions through normal login. Reconcile both month tabs to actual recorded events, verify cross-worker denial and expired/ambiguous/deleted accounts. No service-role impersonation or fabricated JWTs count as worker verification. Do not create real payments/bookings merely for screenshots.
10. Coordinate the Worker candidate APK and physical-device checks. Record actual production worker evidence and sanitized screenshots. If last month is unrecoverable, label it missing, not zero. Do not fabricate a screenshot of a working historical month.

## Required final response from Admin

State whether anything was installed (expected: nothing until approval); chosen timing policy; exact migration/rollback commits/hashes; restored full-chain results; real multi-session/latency evidence; historical coverage; genuine worker RPC results and remaining physical checks. GO only for completed checks. NO-GO for production activation while any above gate remains open.
