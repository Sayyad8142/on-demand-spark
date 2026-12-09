# Worker profile field protection (staged, not applied)

- `001_worker_protected_fields.sql`: BEFORE UPDATE trigger refusing worker-session changes to approval, blocking, payout readiness, bank verification, ratings, scores/tiers, deletion and linkage fields (error `WORKER_FIELD_PROTECTED:<column>`).
- Admins (`public.is_admin()` — Admin to confirm the real check, e.g. `has_role`) and server code (SECURITY DEFINER / service role) are unaffected.
- Worker App self-writes still allowed: photo, service types, availability flag, app/device/FCM health fields, last-seen times, notification repair counter.
- Tested offline with PGlite: `src/test/security/workerProfileGuard.test.ts`.
- Before applying: Admin runs a read-only check that no Admin screen updates these columns as a non-admin session; apply in a maintenance window; rollback = `001_rollback.sql`.
