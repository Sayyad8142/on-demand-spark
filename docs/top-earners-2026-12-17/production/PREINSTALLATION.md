# Production preinstallation snapshot — 17 December 2026

Owner approved only the additive earnings RPC. Captured at 21:44:28 UTC before installation.

- New RPC absent: `to_regprocedure` returned NULL.
- Existing workers: 51; ledger rows: 724. Counts are context, not an invariant during live operation.
- Ledger: UUID booking/worker; integer earnings; timestamptz completion; text status. Booking completion is timestamptz.
- `UNIQUE(booking_id)`, positive earnings constraint and eight-status constraint match staged SQL.
- Existing completed booking index: `performance_completed_worker(worker_id,completed_at) WHERE status=completed`.
- Unique ledger booking index is present. Ledger RLS enabled, Admin authenticated read only and service-role policy unchanged.
- Existing public community wrapper is stable invoker; private implementation is stable definer, fixed public search path, exactly-one-worker identity check, assigned-community overlap, active/approved peers plus own-worker rules. It accepts no arbitrary community through the new read.
- New function is stable definer, fixed public search path, explicit auth.uid denial, no arguments, PUBLIC/anon revoked, authenticated granted. No banking or settlement identifiers returned.

## Dependency fingerprints (definition MD5)
| Signature | Before |
| --- | --- |
| public.get_worker_ranking_board(uuid) | a22a4af639ac469a7420c4f1226d7efc |
| admin_private.get_worker_ranking_board(uuid) | c4687e04179b319de89a0da9c59d2d2e |
| public._my_worker_id() | a78471375a2e8e88efe461fa3948af11 |
| public.get_my_earnings(text,text,integer) | 0fec6987d018380ee2958eae78f613ae |

## Rollback
The pre-existing RPC is absent, so `../ROLLBACK.sql` safely removes only the newly installed function without CASCADE or changes to earnings, workers, bookings, scoring or payouts. Submit it through the migration tool if verification finds a defect.

## Verification limitations known before installation
The project uses user-managed Supabase. The supported preview sign-in tool refuses to mint its tokens. No two authorized worker sessions are available; do not fabricate sessions or treat database audit identities as real sign-ins. No connected Android phone. These prevent release certification, not installation of the independently tested additive query.
