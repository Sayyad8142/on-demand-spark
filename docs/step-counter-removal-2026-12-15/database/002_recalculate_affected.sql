-- SUPERSEDED: do not execute; final/002 already includes these workers exactly once.
-- PREPARATION ONLY. Run AFTER 001, only with separate score-correction approval.
-- Capture returned before/after rows in the private Admin audit, never in a public report.
BEGIN;
DO $$ BEGIN
  IF md5(regexp_replace(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure), '\s+$', ''))
      NOT IN ('b6cda0f8b725ae55b0fc65b8175613a9', 'f3fcdfaf14d2b4a2e215764d1838ed8f') THEN
    RAISE EXCEPTION 'STEP_RETIREMENT_BASELINE_CHANGED:correction_requires_retirement';
  END IF;
END $$;
CREATE TEMP TABLE step_retirement_before ON COMMIT DROP AS
SELECT w.id AS worker_id, w.priority_score AS before_score, w.not_reached_7d AS before_not_reached,
       w.score_reason AS before_reason, count(e.id) AS historical_step_events,
       count(e.id) FILTER (WHERE e.created_at >= now()-interval '7 days') AS recent_step_events
FROM public.workers w JOIN public.worker_reach_events e ON e.worker_id=w.id
WHERE public.is_step_generated_reach_event(e.source,e.note) AND e.reach_outcome='not_reached'
GROUP BY w.id;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT worker_id FROM step_retirement_before ORDER BY worker_id LOOP
    PERFORM public.recalc_worker_priority_score_one(r.worker_id);
  END LOOP;
END $$;
SELECT b.*, w.priority_score AS after_score, w.not_reached_7d AS after_not_reached,
       w.priority_score-b.before_score AS score_delta, w.score_reason AS after_reason
FROM step_retirement_before b JOIN public.workers w ON w.id=b.worker_id ORDER BY b.worker_id;
COMMIT;
