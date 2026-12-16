# Audit verification results

Completed 16 December 2026. These checks distinguish fixture success from production/device verification.

- Full Worker regression suite: **166 files / 1,626 tests passed**, exit 0, 148.01 seconds, two workers. This run started before the new audit reproduction file was added; do not report it as 167 files.
- New audit-only isolated PostgreSQL reproductions: **5 / 5 passed** separately. The initial run had one missing fixture function (`offer_generation_required`), not an application defect or timeout. Adding the default-OFF fixture, confirmed by the absent live setting row and function default, resolved it. No application code changed.
- Current Admin classification SQL/pure rules in disposable copy: **89 / 89 passed** (64 SQL/authorization/history/rollback cases + 25 rate/date/export rules). Initial harness attempts had a duplicated command flag and omitted timezone helper; both were disposable-copy setup errors, not application failures or timeouts.
- Admin generation-aware ACK tests: **11 / 11 passed** using fake clients and local synthetic signed tokens, no network permissions. Covers matching/stale generations, token mismatch/expiry, other-worker refusal, duplicates, legacy clients and interaction-only logging. This verifies source behavior, not the hosted implementation.
- Production read-only verification: aggregate request/event/activity metrics, live trigger/RPC definitions, RLS and grants, retention and default-OFF generation enforcement. One invalid-session zero-ID ACK probe returned **403 worker_unresolved**, with no event written; legitimate hosted auth paths remain unverified.
- Automatic app check after the audit fixture change: **build OK**, 14:23:25 UTC. Final documentation changes are checked again before commit.
- Physical Android/iOS notification, sound, killed-process and authenticated production response tests: not run; require test devices and legitimate sessions.
- Production changes, real bookings, FCM sends, payments and payouts: none.

The five passing reproduction tests demonstrate **unfixed defects**, not successful corrections. No production deployment package was executed. The full regression plus separate fixtures total 1,631 Worker tests exercised, but they were not a single 167-file run.