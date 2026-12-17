# Active booking selection — compatibility and production approval

## Production audit (read-only, 17 December 2026)
The deployed no-argument `get_my_active_booking` definition fingerprint is `5572a311264d801fdb9bc8f6fe559c6c`. It currently selects active statuses by newest creation only, LIMIT 1. Workers and bookings have RLS enabled; anon EXECUTE is false and authenticated EXECUTE true. Live aggregate: zero workers currently have multiple started/in_progress bookings; no customer data or records were modified.

The existing upcoming RPC remains untouched: IST schedule, permitted communities/services, pending/assigned/confirmed/accepted, non-demo, unassigned or own worker. No customer OTP is returned by either staged active reader or client fallback.

## Exact approved display selection
- Own worker only, existing statuses: assigned, accepted, on_the_way, started, in_progress.
- Priority: started/in_progress first; accepted/on_the_way second (already accepted/travelling work must not be displaced by an unstarted assignment); assigned third.
- Exclude assigned schedules outside the existing rounded ten-minute Home display window BEFORE selection. `Math.round(minutes) <= 10` is preserved, including the 10m30s transition. Schedule interpreted in business IST on both server and client, so phones outside India do not select different work. Offer/dispatch scheduling helpers and authorization are unchanged.
- Within each priority: created_at DESC NULLS LAST, UUID id ASC. Multiple ongoing jobs remain candidates; Home lists their IDs and provides existing support navigation for Admin investigation. No diagnostics upload or Admin mutation is performed.
- Future schedules stay in the existing upcoming section, now also visible alongside ongoing work. No booking is started, cancelled or completed by this reader.

## New and installed client compatibility
Function name, no-argument signature, invoker rights, stable behavior, pinned search path, grants and `v:1 / worker_id / booking` fields are preserved. Additional `selection_version:2 / candidates` includes only safe own-worker active rows. Old installed clients ignore the extra fields and receive the priority-selected booking. New clients reselect from complete candidates with the same rules. Until migration is approved, the old server's single selected booking is NOT accepted as proof of the best booking: the client performs an explicit-column own-worker active-row read instead. Missing functions and server refusal retain the existing fallback/error semantics; no privileged client or ownership bypass is added.

No production migration is executed here. No table, RLS policy, status, trigger, dispatch/OTP/payment/payout function or Admin Panel reset workflow changes. No index change or new schema table is required.

## Approval-gated deployment
1. Obtain separate owner approval to execute `001_selection.sql`; implementation approval is not execution approval.
2. Re-read hosted definition/grants/RLS and compare fingerprint; the SQL aborts transactionally on drift. Save the fresh definition securely before execution.
3. Apply this one read-only function replacement transaction, using the approved database migration workflow. Do not run any historical performance or OTP migration.
4. Verify anonymous refusal, own authenticated worker, deleted/missing worker, safe columns, multiple active fixtures, deterministic ties and both older/new installed clients. Use authorized isolated workers/test offers, never customer bookings or transactions.
5. If compatibility or visibility fails, use `ROLLBACK.sql` to restore the captured old function (preserves signature/grants). New client still safely selects from direct own reads; old clients regain old behavior. No data rollback is needed because no booking rows are written. Do not overwrite intervening approved server changes: compare definition before rollback.

## Remaining limits
Unexpected multiple ongoing jobs are reported to the worker for support/Admin investigation, not automatically uploaded or auto-repaired. Existing upcoming RPC includes community-visible unassigned scheduled opportunities by its original contract; do not expand this reader's audience. Very large abnormal active histories are subject to the hosted API row cap on direct fallback; isolated normal and multiple-job cases are covered, but bulk malformed production data needs Admin investigation. Pending future assignments become visible on existing realtime/lifecycle/manual refresh, not through a new acceptance timer or poller.
