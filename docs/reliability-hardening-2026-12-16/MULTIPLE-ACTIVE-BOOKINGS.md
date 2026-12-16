# Multiple active bookings — confirmed visibility risk, no policy change

## Exact current logic
Both the deployed `get_my_active_booking()` function and supported direct-read fallback:
1. Resolve the authenticated caller's own worker (existing RLS applies).
2. Filter to that worker and statuses `assigned`, `accepted`, `on_the_way`, `started`, `in_progress`.
3. Sort by `created_at DESC`, with no equal-time tie-breaker.
4. Select **one** record (`LIMIT 1`).
5. In `useActiveJob`, if that chosen record's status is `assigned` and `isBeforeScheduledDispatchWindow` is true, return **null**. The older candidate is never reconsidered.

The current display helper joins `scheduled_date` + `scheduled_time` into a device-local date, computes `Math.round((scheduledAt - now) / 60000)`, and considers it outside the window when this rounded number is **greater than 10**. A missing/unparseable schedule is not hidden by this helper. This particular Home filter does not check `prealert_sent`. Do not silently substitute the separate incoming-offer rule.

## Confirmed reproduction
A synthetic worker has an older `started` booking and a newer `assigned` booking scheduled the following day. The real staged SQL selects the newer assignment. The unchanged Home helper hides that chosen assignment, leaving Home without the ongoing job's card. Added offline PGlite regression proves both facts without changing any production row or booking-selection rule.

## Effect on OTP/work
- **Yes, Home can lose visibility of the ongoing job** and its Start/Completion entry button under this data pattern.
- The Start and Completion screens use the **explicit booking ID** and their existing server rules, not the Home snapshot. Existing routes/native navigation can still reach the correct booking when its ID is known; no OTP value or authorization is changed.
- Native Start OTP reconciliation and completion-reminder scans inspect their own booking rows, not only the selected Home card. This does not prove physical alarm delivery, and a pending Start can intentionally suppress completion reminders across jobs.
- No actual affected production worker was demonstrated here. Previous verification found no active production rows; this turn uses offline fixtures only, not a new live-data claim.

## Recommended correction — needs separate owner approval
Keep own-worker verification, explicit safe columns, current active statuses and existing action authorization unchanged. **Exclude future `assigned` records that are not yet eligible for Home display before applying ordering/LIMIT**, so an older visible ongoing booking remains selectable. Add a deterministic ID tie-breaker for equal creation times. Apply the same agreed visibility predicate to the combined server reader and direct fallback, with identical fixtures.

The server/client schedule interpretation must be agreed explicitly (intended IST versus the current device-local helper and rounded-minute boundary). Do not add an unapproved “started always wins” ranking or alter dispatch/acceptance eligibility. Preserve installed-client compatibility and prepare rollback before any production migration.

**Approval requested:** May this narrowly defined selection correction be prepared and applied as a separate coordinated change? It has **not** been implemented or deployed in this hardening release. Until decided, it remains a known release risk and belongs on the isolated physical test checklist.
