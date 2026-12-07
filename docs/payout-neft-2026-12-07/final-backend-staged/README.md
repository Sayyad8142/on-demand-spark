# Final payout backend corrections — staged, not deployed

Source baseline: read-only Admin snapshot `503c5a4b`; SQL definitions captured from live production on 7 December 2026. These files are outside `supabase/functions` and cannot auto-deploy.

## Corrections prepared

- `cashfree-imps-payout/index.ts`: require the configured NEFT method and refuse a UPI preflight before claiming a transfer. Never select IMPS/UPI for a new Cashfree transfer.
- `_shared/cashfree-imps.ts`: reject explicitly requested IMPS/UPI rather than quietly rerouting; NEFT request body only. Fail closed on non-finite, negative, fractional or zero-expense wallet inputs.
- `001_prepare_send_neft.sql`: report the configured NEFT method from the existing preflight rather than hardcoded IMPS; reject any other configuration. Existing fee, cutoff, eligibility, locks and accounting rules remain unchanged.
- `002_success_milestone_counter.sql`: notification milestones count only confirmed fresh Cashfree instant successes, matching Worker status; historical RazorpayX does not affect notification milestones. This does not reset or change financial eligibility counters.
- Original SQL definitions are supplied as rollbacks. Unchanged helper dependencies are included only so the staged sender can be checked in isolation; do not replace unrelated Admin files wholesale.

## Before deployment

1. Confirm a recoverable Supabase backup/PITR point and a rehearsed restore procedure. Source copies and function rollbacks are **not** database backups. This workspace has no backup-management capability; no production database modification is authorized until this evidence is available.
2. Compare current live SQL and hosted sender against the captured baseline. Stop on drift; merge only these payout corrections into the owning Admin project. Do not deploy this bundle automatically from the Worker project.
3. Confirm Cashfree's NEFT transaction charge and balance semantics. Current configuration is ₹6 plus 18% GST (₹1.08), **not proof of the actual NEFT fee**. No fee was guessed or changed. The available-balance endpoint may already subtract provider-pending transfers; verify reservation accounting before replacing the existing conservative check.
4. Rehearse both SQL corrections on an isolated database; run Admin security/concurrency/fee/recovery tests. Confirm first-ten eligibility is unchanged, old records are untouched, no financial operations occurred and every retry switch/scheduler remains OFF.
5. Owner-authorized production apply order after the safety checks: preflight SQL, notification-only milestone SQL, then merge/deploy the sender and shared helper from the owning project. Read back configuration and definitions. Do not invoke `sync`, `send`, `send_daily`, `recovery_retry` or `send_internal_test` to verify deployment: these may move money or release holds.
6. Read-only verification plus physical notification tests only; real payments/retries/held releases require separate financial authorization. Restore captured SQL/function baseline only after assessing any newer deployment.

## Remaining concurrency verification

Live claim/status writers use worker/row/advisory locks and unique payout/earning/attempt keys. Two-connection real-database races and provider reconciliation have not been exercised here. In particular, preflight balance reads happen before claims/provider calls; confirm global wallet reservation behavior with Cashfree and the isolated Admin harness. Do not claim this package proves financial end-to-end readiness.