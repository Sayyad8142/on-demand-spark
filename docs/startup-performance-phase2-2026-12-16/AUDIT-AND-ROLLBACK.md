# Server change audit, backup and rollback — `get_my_active_booking`

Date: 16 December 2026. Owner approval: given in chat for the first-open optimisation, subject to audit, compatibility, backup and rollback.

## What the change is

One new read-only database function, `public.get_my_active_booking()`. It answers in a single request the two questions the Worker App previously asked one after the other: "which worker am I?" and "what is my active booking?".

Nothing existing is modified: no table, column, index, policy, trigger, table grant or existing function.

## Audit

| Question | Answer |
|---|---|
| Who is the caller? | Only the verified login (`auth.uid()`). The function takes **no input**, so nobody can name another worker, booking or status. |
| Whose rights does it run with? | The caller's own (`SECURITY INVOKER`). The existing row rules on `workers` and `bookings` still decide what is visible, so it cannot return anything the caller could not already read directly. |
| Can it show another worker's booking? | No. Proven offline: worker A with no booking gets nothing while worker B has one. |
| Can it show the customer's completion code? | No. It lists exactly the Worker App's allowed booking columns; `completion_otp` is not in the list (tested, and a test fails if the list ever drifts from the app's). |
| Signed-out callers | Refused. Execute is revoked from `PUBLIC` and `anon`; granted to `authenticated` only. |
| Deleted worker / login without a worker | No identity and no booking returned. |
| Writes | None. `STABLE`, read-only. |
| Search path | Pinned to `public, pg_temp`. |
| Performance | Uses the existing `idx_workers_user_id` and `idx_bookings_worker_id_status` indexes. Live plan for the busiest worker: about 0.06 ms for the booking lookup. No new index needed. |
| Installed app versions | Unaffected: they never call the new function and nothing they use changed. |
| New app on an old server | Falls back automatically to the previous two reads (tested). |

Offline proof: `src/test/security/activeBookingSnapshot.test.ts` (8 tests, PGlite with production-shaped row rules).

## Backup

The change adds an object and alters none, so there is no data or definition to back up. Pre-change state recorded from the live database before applying: the function did not exist (`function_exists_before = 0`).

## Rollback

Run `001_rollback.sql` (`DROP FUNCTION IF EXISTS public.get_my_active_booking();`).

- Safe at any time and safe to repeat.
- Worker App builds that use the function notice it is missing and use their previous two reads for the rest of that session; no worker action is needed.
- No data is touched by applying or rolling back.

## Applied and verified live (16 December 2026)

Pre-checks on the live database before applying: all 101 booking columns the function lists exist and are readable by signed-in users; row rules are ON for `workers` and `bookings`; the function did not exist.

After applying:

| Check | Result |
|---|---|
| Definition | no input, caller's rights (not definer), read-only (`STABLE`), search path `public, pg_temp` |
| Who may run it | signed-in users: yes; signed-out (`anon`): no; general public: no |
| Signed-out call over the internet | refused (401, permission denied) |
| Invalid login token | refused (401) |
| Demo login (store-review account, has no worker profile) | 200, `{"v":1,"worker_id":null,"booking":null}`; three calls took 190-490 ms including the network |
| Trying to pass a worker id | refused (404, no such function with that input) |
| The function's booking query on the newest 50 real assigned bookings | 101 fields each, completion code never present |
| Read-only database role used for these checks | cannot execute the function at all |

Not verified live: a real worker receiving their own real active booking through the function (no worker login is available here, and at check time there were 0 active bookings). That path is proven offline with production-shaped row rules, and must be confirmed on a phone with the test worker during device testing. If the answer is ever not exactly the expected shape, the app ignores it and uses its previous two reads.

## Files

- `001_get_my_active_booking.sql` — applied change.
- `001_rollback.sql` — rollback.
