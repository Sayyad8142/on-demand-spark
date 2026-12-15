-- READ ONLY. Private per-worker projection for the approved combined policy.
-- Run before 001/002 and save the output privately. No RPCs, writes or OTP/payment reads.
-- Before is recomputed from current inputs; after excludes only proven step events
-- and removes the +8/+3 heartbeat-age bonus. Other terms remain unchanged.
WITH completed AS (
  SELECT b.worker_id, count(*)::numeric AS n
  FROM public.bookings b
  WHERE b.status='completed' AND b.completed_at >= statement_timestamp()-interval '7 days'
  GROUP BY b.worker_id
), reaches AS (
  SELECT e.worker_id,
    count(*) FILTER (WHERE e.reach_outcome='not_reached')::numeric AS n,
    count(*) FILTER (WHERE e.reach_outcome='not_reached'
      AND e.source='auto' AND e.note LIKE 'auto-detected: %')::numeric AS step_n
  FROM public.worker_reach_events e
  WHERE e.created_at >= statement_timestamp()-interval '7 days'
  GROUP BY e.worker_id
), faults AS (
  SELECT f.worker_id, count(*)::numeric AS n
  FROM public.worker_fault_events f
  WHERE f.created_at >= statement_timestamp()-interval '7 days'
  GROUP BY f.worker_id
), requests AS (
  SELECT r.worker_id,
    count(*) FILTER (WHERE r.status IN ('accepted','rejected','timed_out'))::numeric AS total,
    count(*) FILTER (WHERE r.status='accepted')::numeric AS accepted
  FROM public.booking_requests r
  WHERE r.created_at >= statement_timestamp()-interval '7 days'
  GROUP BY r.worker_id
), late AS (
  SELECT p.worker_id, sum(p.points)::numeric AS points
  FROM public.priority_late_start_penalties p
  WHERE p.expires_at > statement_timestamp() AND NOT EXISTS (
    SELECT 1 FROM public.priority_late_start_history h
    WHERE h.booking_id=p.booking_id AND h.event_type IN ('reversal','expiry')
  ) GROUP BY p.worker_id
), inputs AS (
  SELECT w.id AS worker_id, w.priority_score AS stored,
    coalesce(c.n,0) AS completed, coalesce(r.n,0) AS not_reached,
    coalesce(r.step_n,0) AS step_n, coalesce(f.n,0) AS faults,
    coalesce(w.admin_override_rating,w.rating,0)::numeric AS rating,
    coalesce(w.last_7_days_online_hours,0)::numeric AS online_h,
    coalesce(w.last_seen_at,w.last_active_at) AS seen, w.last_heartbeat_at AS hb,
    greatest(coalesce(w.last_device_ack_at,'epoch'::timestamptz),
      coalesce(w.last_popup_ack_at,'epoch'::timestamptz),
      coalesce(w.last_acknowledged_booking_at,'epoch'::timestamptz)) AS ack,
    coalesce(w.no_ack_count,0)::numeric AS no_ack,
    w.push_deprioritized_until AS push_deprior,
    coalesce(q.total,0) AS total,
    CASE WHEN q.total>0 THEN round(q.accepted/q.total*100,2) ELSE 0 END AS acceptance,
    coalesce(l.points,0) AS late_points,
    lower(coalesce((SELECT value FROM public.ops_settings
      WHERE key='dispatch.priority_score_reachability_boost_enabled'),'on'))='on' AS boost
  FROM public.workers w
  LEFT JOIN completed c ON c.worker_id=w.id
  LEFT JOIN reaches r ON r.worker_id=w.id
  LEFT JOIN faults f ON f.worker_id=w.id
  LEFT JOIN requests q ON q.worker_id=w.id
  LEFT JOIN late l ON l.worker_id=w.id
), terms AS (
  SELECT *,
    least(completed*5,40)+least(online_h*0.4,20)+(rating/5)*25
      +CASE WHEN seen>statement_timestamp()-interval '24 hours' THEN 5 ELSE 0 END
      +CASE WHEN rating>=4.5 THEN 10 ELSE 0 END AS base_pts,
    CASE WHEN boost AND hb>statement_timestamp()-interval '3 minutes' THEN 8
      WHEN boost AND hb>statement_timestamp()-interval '10 minutes' THEN 3 ELSE 0 END AS hb_pts,
    CASE WHEN boost AND ack>statement_timestamp()-interval '30 minutes' THEN 5
      WHEN boost AND ack>statement_timestamp()-interval '2 hours' THEN 2 ELSE 0 END AS ack_pts,
    CASE WHEN boost AND acceptance>=80 AND total>=5 THEN 2 ELSE 0 END AS acceptance_pts,
    faults*20+least(no_ack,10)*2+late_points
      +CASE WHEN boost AND push_deprior>statement_timestamp() THEN 15 ELSE 0 END AS other_penalties
  FROM inputs
), comparison AS (
  SELECT *, round(greatest(0,least(100,
      base_pts+hb_pts+ack_pts+acceptance_pts-(not_reached*5+other_penalties))),2) AS recomputed_before,
    round(greatest(0,least(100,
      base_pts+ack_pts+acceptance_pts-((not_reached-step_n)*5+other_penalties))),2) AS projected_after
  FROM terms
)
SELECT worker_id, stored AS stored_before, recomputed_before, projected_after,
  projected_after-recomputed_before AS projected_delta,
  step_n::int AS recent_step_events, hb_pts::int AS heartbeat_bonus_removed,
  (step_n>0 OR hb_pts>0) AS directly_policy_affected
FROM comparison
ORDER BY directly_policy_affected DESC, projected_delta DESC, worker_id;
