-- SUPERSEDED: do not execute; use final/002 once for all workers.
-- PREPARATION ONLY: separate approval for ALL-worker score recalculation.
-- Only needed if 004 is explicitly approved/applied; includes historical step workers.
-- Keep returned audit rows private. Does not edit incident history or availability.
BEGIN;
DO $$ BEGIN
  IF md5(regexp_replace(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure), '\s+$', ''))
      <> 'f3fcdfaf14d2b4a2e215764d1838ed8f' THEN
    RAISE EXCEPTION 'STEP_RETIREMENT_BASELINE_CHANGED:fairness_correction_requires_policy';
  END IF;
END $$;
CREATE TEMP TABLE heartbeat_fairness_before ON COMMIT DROP AS
SELECT id AS worker_id, priority_score AS before_score, score_reason AS before_reason
FROM public.workers;
DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT worker_id FROM heartbeat_fairness_before ORDER BY worker_id LOOP
    PERFORM public.recalc_worker_priority_score_one(r.worker_id);
  END LOOP;
END $$;
SELECT b.*, w.priority_score AS after_score, w.priority_score-b.before_score AS score_delta,
       w.score_reason AS after_reason
FROM heartbeat_fairness_before b JOIN public.workers w ON w.id=b.worker_id ORDER BY b.worker_id;
COMMIT;