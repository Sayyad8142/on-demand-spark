# Production scoring audit — 17 December 2026

Read-only production inspection; no recalculation RPC, migration, real offer, notification or financial action was executed.

## Official policy and writers

`public.psv2_state`: `score_mode=current`, `dispatch_mode=equal`, `integration_ready=false`, `otp_component_live=false`, config version 1. V2 is a preview, not the official performance score. Its shadow snapshots must not be presented as official score-change history.

The official worker value is `workers.priority_score`, paired with `score_reason` and `priority_score_updated_at`. The production function is `public.recalc_worker_priority_score_one(uuid)` (catalog MD5 `4fd08a605cd0c51f7b7c8df250fe1abe`). It locks the worker before reading/calculating, then writes the score and reason together. `public.recalc_worker_priority_scores()` calls it for all workers. Cron `recalc-worker-priority-scores` is active at `*/15 * * * *`; latest successful SQL execution inspected was 17 Dec 2026 11:30 UTC. This proves that execution, not every future run.

Existing triggers: `trg_refresh_worker_score_on_booking` on bookings (completion/worker-fault cancellation), `trg_refresh_worker_score_on_reach` on worker_reach_events, `trg_refresh_worker_score_on_fault` on worker_fault_events, `workers_recompute_score_on_reactivate` on workers. `_process_late_start_penalties` and `admin_private.admin_reverse_late_start_penalty` also invoke the same calculator. No rating-table score-refresh trigger was present in the inspected trigger list: a rating update can wait for an existing recalculation. This feature deliberately does not add new recalculation timing.

## Exact current factors (unchanged)

| Component | Existing production calculation |
|---|---|
| Completed jobs | Completed within last 7 days; 5 each, capped at 40 |
| Online hours | `last_7_days_online_hours × 0.4`, capped at 20 |
| Customer rating | `COALESCE(admin_override_rating,rating,0) / 5 × 25` |
| Recent activity | 5 if `COALESCE(last_seen_at,last_active_at)` is newer than 24 hours |
| Rating bonus | 10 if effective rating is at least 4.5 |
| Alert connection bonus | When reachability boost setting is on: latest device/popup/booking ACK newer than 30 min → 5, newer than 2 hours → 2 |
| Acceptance bonus | With boost on: acceptance at least 80%, at least 5 terminal offers in 7 days → 2 |
| Not-reached incidents | 5 each in last 7 days; explicitly excludes `is_step_generated_reach_event(source,note)` |
| Worker-fault incidents | 20 each in last 7 days |
| Missing ACK count | `LEAST(no_ack_count,10) × 2` deducted |
| Push deprioritization | With boost on and unexpired deprioritization: 15 deducted |
| Existing late Start deductions | `_late_start_active_points(worker)` added to deductions; no new OTP or deduction rule |
| Final limits | Clamp to 0–100, then round to 2 decimals |

Heartbeat-age bonuses are already retired; movement/step penalties remain excluded. The ledger never restores them.

Recency currently uses the legacy recorded activity fields, not the additive genuine foreground-open ledger prepared in the previous task. It would be incorrect to say that this scoring factor necessarily means a genuine app opening. Worker explanations therefore say **recorded activity**, and this feature does not silently change the scoring source.

## V2 preview (unchanged and not mixed with history)

`get_my_priority_score` → `admin_private.psv2_my_score` → `psv2_private.psv2_compute` with `psv2_cfg`. Default weights: completed 40 (8-job target, 7 days), smoothed ratings 30 (prior count 5, neutral 4), acceptance 20 (30 days, minimum 5, neutral 0.8), OTP 10 (30 days, minimum 3, neutral 0.8; currently not live). Penalties capped at 40; component rounding 2 decimals; score limits 0–100. New-worker floor is for protected dispatch score, not the official performance-score headline. Admin mode/config/reversal functions exist, but `psv2_audit` and `psv2_penalties` both contained 0 records during inspection.

## History evidence and inconsistencies

51 workers; all had stored scores and score reasons. No `worker_performance_score_history` table existed. `psv2_snapshots` had 31,530 rows, 673 runs, 47 workers, from 25 Nov through 2 Dec 2026. These are periodic shadow samples, not a complete atomic chain of official score changes; intermediate changes and exact attribution cannot be reconstructed reliably. No historical backfill is prepared. Installation captures each existing stored score as an opening balance without updating workers or inventing events.

The current score reason rounds components to 1 decimal but final score to 2 decimals. Six of 51 component sums differed from the stored score by more than 0.005, with a maximum observed difference of 0.05. The headline reader copies the exact stored score; the existing breakdown remains unchanged. New history stores unrounded server components and a separate limit/final-rounding adjustment, so its before/after/delta reconcile exactly without using those rounded strings. Component changes are not individually rounded and then summed on the phone.

On the first transition after installation, previous exact component evidence may be absent. The ledger labels that uncertainty explicitly instead of guessing. After the calculator's first observation, exact component snapshots are retained even when the score did not change, without producing a fake change event.
