# Acceptance P0: Admin coordination required — NOT APPLIED

Worker starts at b0b67dfc. Admin snapshot reviewed: 31049b73. All production investigation was SELECT-only.

## What is and is not proven

No current Accept handler or current acceptance RPC contains the reported literal “No more”. The history footer “No more bookings” is not an acceptance error. Obtain one affected booking/request/worker, installed build, device timestamp and original response/recording before attributing this reported incident. Source fixes below are verified defects, not proof of that incident's cause.

The captured core serializes the booking but only locks the worker when updating `is_busy`, AFTER checking other active jobs. Two different booking requests by the same worker can both pass the overlap check. Two real local PostgreSQL clients reproduced two assigned bookings; the staged change serializes worker first and passed 31 concurrent pairs. The live v2 validator refuses an already-accepted exact own request as `offer-closed`; the staged change acknowledges an existing exact own assignment without writing again. Legacy core gets the same read-only acknowledgement.

## Staged package

- `baseline/*.sql`: three read-only captured live definitions.
- `001_ADMIN_REVIEW_ONLY.sql`: fingerprint-gated correction. Worker → booking → request locking, existing-assignment-only idempotent response, all existing new-assignment rules retained. No table/grant/provider/policy changes.
- `002_ROLLBACK_REVIEW_ONLY.sql`: captured definitions only. Owner approval required for execution.
- `ISOLATED-SCHEMA.sql`: SYNTHETIC TEST FIXTURE ONLY. Never use in production.
- `RUN-CONCURRENT.py`: refuses non-local database sockets; executes independent PostgreSQL clients.

The deployed canonical core's cancellation error says “Already assigned to someone else” for ANY non-pending status; we did not silently rewrite this live contract. Admin must confirm a backward-compatible `booking-cancelled` code for unassigned cancelled bookings. Worker already translates that code. Keep existing response keys for older clients.

## Before any shared-server change

1. Correlate the owner's specific incident against original API/offer timeline. Check live eligibility triggers and approved-worker guards; do not relax them.
2. Re-capture all three fingerprints. This draft MUST refuse if a captured function changed. Review every competing assignment writer (manual assignment, reassignment, reservation, reject/v2 reject and expiry): the same worker-first lock order must not create a cross-path deadlock. This cross-writer production certification is NOT complete.
3. Verify exact own-request idempotency returns success only for that worker/request/generation with current active assignment. Expired/closed/unoffered NEW assignments remain refused; another worker never learns an assignment through this acknowledgement.
4. Run staging with production's real assignment/approval/scheduled-window triggers, not only synthetic schema, and ≥100 independent attempts. Our fixture intentionally has no external notifications, payment or payout triggers.
5. Obtain explicit migration approval; apply ONLY approved delta in Admin project. Do not copy Worker `supabase/functions` or change SMS/payout/OTP systems.
6. Verify old legacy builds and current v2 builds using designated staging workers and actual Android surfaces. Rollback only with approval and current schema/contract comparison.

## Additional scheduled assignment contract risk

Read-only trigger inspection found `guard_scheduled_booking_assignment_window` clears every scheduled assignment with false/missing `prealert_sent`, not only assignments outside the computed ten-minute window. No matching `dispatch_skipped_scheduled` events and no pending scheduled rows with accepted requests were returned. This is NOT attributed to the reported incident. In full-trigger staging, ensure the canonical core never returns assignment success when an assignment trigger cleared the worker/status. Keep server timing restrictions; obtain an explicit compatible contract correction if this reproduces.

## Mobile deployment

Native preflight/token/loading/navigation changes require a new signed Android APK / Play update to reach installed phones. Browser source alone or a server patch cannot replace embedded Android handlers. The core idempotence patch helps older callers independently but is not activated. No APK was built/published for this request; all release/distribution steps await approval. Full Android compilation/test results are recorded separately; physical foreground/background/locked/killed-phone acceptance remains NOT RUN.
