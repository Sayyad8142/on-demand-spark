# Fresh pre-execution verification — 15 Dec 2026, 12:43 UTC (read-only)

Nothing was executed. These readings must be repeated immediately before execution; the migrations themselves
refuse to run if a guarded function has changed.

## Fingerprints — all match the values the final package guards

| Function | Live now | Expected |
|---|---|---|
| `recalc_worker_priority_score_one(uuid)` | `4597a6b4ddce3e0ab8ac3baa745153d3` | same |
| `trg_auto_reach_event_from_movement()` | `b7db28f21d2d682535b60b04a3a5c87a` | same |
| `compute_worker_reachability(uuid)` | `ebe60f2793da36d3f87ee7f50b3d60e9` | same |
| `admin_complete_booking_with_otp(uuid,text)` | `e108244677f1d77e1498d01579749083` | same |
| `admin_set_booking_status(uuid,text,text)` | `b728fd105ff582329bc03291530c9f5b` | same |
| `start_otp_bookings_guard()` | `236c438dd470237af8afd75e9c036c64` | same |
| `guard_booking_completion_lock()` | `02dd2248dd7553f2527334025b1f85f1` | same |
| `_closing_otp_verify_and_complete(uuid,uuid,text)` | `5e1dccfa0307c6301f4c2aa79b677f32` | not modified by any package |

`is_step_generated_reach_event` and `admin_emergency_complete_booking` do not exist yet — no part of either
package has been applied.

## Settings and schedulers

- `dispatch.heartbeat_auto_offline_enabled=off`, `dispatch.connection_freshness_hours=0`,
  `dispatch.strict_reachability_filter=off`, `dispatch.uniform_ranking=true`,
  `dispatch.priority_score_reachability_boost_enabled=on`, `dispatch.reachability_audit_enabled=off`.
- Schedulers: `worker-health-watchdog` **inactive**; `recalc-worker-priority-scores` every 15 min;
  `auto-heal-stale-workers` every 3 min; `priority-late-start-otp` and `dispatch-watchdog-every-minute` active.
- Start OTP: enabled, 5 attempts, 3-second spacing.
- Workers: 51 total, 15 manually available.

## Historical step events (preserved, to be excluded from scoring only)

321 events across 25 workers; 5 within the seven-day scoring window across 3 workers. Other reach events are
untouched by the classifier.

## Score preview — all 51 workers

Six workers have a non-zero projected change; 45 have none.

| Worker | Available | Recent step events | Heartbeat bonus removed | Now | After | Change |
|---|---|---:|---:|---:|---:|---:|
| A | yes | 3 | 3 | 39.45 | 51.45 | +12.00 |
| B | yes | 1 | 0 | 56.20 | 61.20 | +5.00 |
| C | no | 1 | 3 | 24.65 | 26.65 | +2.00 |
| D | yes | 0 | 3 | 39.60 | 36.60 | −3.00 |
| E | no | 0 | 3 | 25.50 | 22.50 | −3.00 |
| F | no | 0 | 8 | 48.00 | 40.00 | −8.00 |

"Now" is the score recomputed from current inputs. The heartbeat bonus depends on how recently each phone
reported, so the −3/−8 rows change from minute to minute — which workers hold the bonus at a given moment is
exactly the unfairness being removed. For five workers the stored score currently differs from the recomputed
one because the 15-minute scheduler has not caught up; the single recalculation aligns them. The actual
before/after output of `002_final_recalculate_all_workers.sql` is the authoritative record.

Per-worker identifiers are in the private file `DIDI-NOW-PRIVATE-SCORE-IMPACT-PRE-EXECUTION-2026-12-15.csv`,
kept out of the repository and the ZIP.

## Not verifiable from this project

- **Backups:** confirm a recent backup or point-in-time recovery window in the Supabase dashboard before execution.
- **Deployed function source/version numbers:** not exposed to this project. Behaviour probes at 12:53 UTC with an
  empty unauthenticated request: `worker-heartbeat` → 400 `invalid_request` (the reviewed validation, no write);
  `complete-booking-with-otp` → 401; `worker-health-watchdog` → 401; `worker-movement-update` → 401.

## Approved execution order (after explicit confirmation)

Score policy — `database/final/` only:
1. `001_final_score_policy.sql`
2. `003_final_connectivity_thresholds.sql`
3. `002_final_recalculate_all_workers.sql` — once; save the returned rows privately
4. `004_final_verification.sql`

Admin completion policy — independent of the score steps, to be run together with the Admin panel release:
5. `admin-otp-policy/001_admin_completion_policy.sql`
6. `admin-otp-policy/002_admin_completion_policy_verification.sql`

Never run anything under `database/` outside `final/`.
