-- SUPERSEDED: owner approved the combined policy; use final/001 only.
-- PREPARATION ONLY: explicit Admin/owner scoring-policy approval required.
-- Apply after 001, before the separately approved correction 002.
-- Neutralize ONLY the heartbeat-age bonus for every worker. Keep ACK bonuses,
-- acceptance, rating, genuine incidents, no-ACK and late-Start terms unchanged.
-- This is not a new heartbeat cadence, a dispatch change or automatic activation.
BEGIN;
DO $guard$
DECLARE
  v_definition text := pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure);
  v_old text := $old$    IF v_last_hb IS NOT NULL AND v_last_hb > now() - interval '3 minutes' THEN
      v_reach_pts := v_reach_pts + 8;
    ELSIF v_last_hb IS NOT NULL AND v_last_hb > now() - interval '10 minutes' THEN
      v_reach_pts := v_reach_pts + 3;
    END IF;$old$;
BEGIN
  IF md5(regexp_replace(v_definition, '\s+$', '')) <> 'b6cda0f8b725ae55b0fc65b8175613a9' THEN
    RAISE EXCEPTION 'STEP_RETIREMENT_BASELINE_CHANGED:heartbeat_fairness';
  END IF;
  IF strpos(v_definition, v_old) = 0 THEN
    RAISE EXCEPTION 'STEP_RETIREMENT_HEARTBEAT_BLOCK_CHANGED';
  END IF;
  EXECUTE replace(v_definition, v_old,
    '    -- Heartbeat-age bonus retired equally: Android scheduling is not worker performance.');
END;
$guard$;
COMMIT;