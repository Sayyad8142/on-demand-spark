Staged backend for the Stay Connected inactivity reminder. NOT applied or deployed.
- 001_* lifecycle/eligibility/reservation SQL + rollback (tested offline: src/test/security/reconnectReminderSql.test.ts)
- sender/ run-reconnect-reminders (Admin-owned; `deno test sender/rules_test.ts`)
- fcm-keepalive/ corrected function with caller key check
- 002_* scheduler fix for job 28 and the reminder job
- ADMIN-PROMPT.md single consolidated hand-off
