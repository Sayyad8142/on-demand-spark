-- PREPARATION ONLY. Separate production score-correction approval is required.
-- Run once after final 001. This all-worker correction includes step-history workers;
-- do NOT run legacy 002 or 005 as well. Save returned rows privately.
BEGIN;
DO $$ BEGIN
  IF md5(regexp_replace(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure), '\s+$', ''))
      <> 'f3fcdfaf14d2b4a2e215764d1838ed8f' THEN
    RAISE EXCEPTION 'FINAL_SCORE_POLICY_REQUIRED';
  END IF;
  IF md5(regexp_replace(pg_get_functiondef('public.trg_auto_reach_event_from_movement()'::regprocedure), '\s+$', ''))
      <> '21d24f7ff617b572000635f3737e46f9' THEN
    RAISE EXCEPTION 'FINAL_LEGACY_PENALTY_SHIELD_REQUIRED';
  END IF;
END $$;
CREATE TEMP TABLE final_score_policy_before ON COMMIT DROP AS
SELECT w.id AS worker_id, w.priority_score AS before_score,
  w.not_reached_7d AS before_not_reached, w.score_reason AS before_reason,
  (SELECT count(*) FROM public.worker_reach_events e
    WHERE e.worker_id=w.id AND e.reach_outcome='not_reached'
      AND public.is_step_generated_reach_event(e.source,e.note)) AS historical_step_events,
  (SELECT count(*) FROM public.worker_reach_events e
    WHERE e.worker_id=w.id AND e.reach_outcome='not_reached'
      AND e.created_at>=now()-interval '7 days'
      AND public.is_step_generated_reach_event(e.source,e.note)) AS recent_step_events,
  CASE WHEN lower(coalesce((SELECT value FROM public.ops_settings
      WHERE key='dispatch.priority_score_reachability_boost_enabled'),'on'))='on'
    AND w.last_heartbeat_at>now()-interval '3 minutes' THEN 8
    WHEN lower(coalesce((SELECT value FROM public.ops_settings
      WHERE key='dispatch.priority_score_reachability_boost_enabled'),'on'))='on'
    AND w.last_heartbeat_at>now()-interval '10 minutes' THEN 3 ELSE 0 END AS heartbeat_bonus_removed
FROM public.workers w;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT worker_id FROM final_score_policy_before ORDER BY worker_id LOOP
    PERFORM public.recalc_worker_priority_score_one(r.worker_id);
  END LOOP;
END $$;
SELECT b.*, w.priority_score AS after_score, w.not_reached_7d AS after_not_reached,
  w.priority_score-b.before_score AS score_delta, w.score_reason AS after_reason
FROM final_score_policy_before b
JOIN public.workers w ON w.id=b.worker_id
ORDER BY b.worker_id;
COMMIT;
