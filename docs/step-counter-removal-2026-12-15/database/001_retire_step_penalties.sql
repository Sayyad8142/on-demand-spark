-- SUPERSEDED: do not execute; use final/001_final_score_policy.sql.
-- PREPARATION ONLY. Admin review + separate production migration approval required.
-- Preserves tables, records, existing priority terms and legacy telemetry endpoints.
BEGIN;
DO $guard$
BEGIN
  IF md5(regexp_replace(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure), '\s+$', '')) <> '4597a6b4ddce3e0ab8ac3baa745153d3' THEN
    RAISE EXCEPTION 'STEP_RETIREMENT_BASELINE_CHANGED:recalc_worker_priority_score_one';
  END IF;
  IF md5(regexp_replace(pg_get_functiondef('public.trg_auto_reach_event_from_movement()'::regprocedure), '\s+$', '')) <> 'b7db28f21d2d682535b60b04a3a5c87a' THEN
    RAISE EXCEPTION 'STEP_RETIREMENT_BASELINE_CHANGED:trg_auto_reach_event_from_movement';
  END IF;
END;
$guard$;
CREATE OR REPLACE FUNCTION public.is_step_generated_reach_event(p_source text, p_note text)
RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT COALESCE(p_source = 'auto' AND p_note LIKE 'auto-detected: %', false)
$$;
REVOKE ALL ON FUNCTION public.is_step_generated_reach_event(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_step_generated_reach_event(text,text) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.trg_auto_reach_event_from_movement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  -- Retain legacy movement submissions as historical telemetry, never as incidents.
  RETURN NEW;
END;
$$;
CREATE OR REPLACE FUNCTION public.recalc_worker_priority_score_one(p_worker_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_completed_7d integer;
  v_not_reached_7d integer;
  v_worker_fault_7d integer;
  v_effective_rating numeric;
  v_online_hours numeric;
  v_last_seen timestamptz;
  v_last_hb timestamptz;
  v_last_ack timestamptz;
  v_no_ack_count int;
  v_push_deprior timestamptz;
  v_total_req integer;
  v_accepted_req integer;
  v_acceptance numeric;
  v_completion_pts numeric;
  v_online_pts numeric;
  v_rating_pts numeric;
  v_recency_pts numeric;
  v_bucket_pts numeric;
  v_reach_pts numeric;
  v_penalty_pts numeric;
  v_final numeric;
  v_score numeric;
  v_bucket text;
  v_reason text;
  v_boost_enabled text;
BEGIN
  IF p_worker_id IS NULL THEN RETURN; END IF; PERFORM 1 FROM public.workers WHERE id=p_worker_id FOR UPDATE;

  SELECT COALESCE((SELECT value FROM ops_settings WHERE key='dispatch.priority_score_reachability_boost_enabled'),'on')
  INTO v_boost_enabled;

  SELECT COALESCE(admin_override_rating, rating, 0),
         COALESCE(last_7_days_online_hours, 0),
         COALESCE(last_seen_at, last_active_at),
         last_heartbeat_at,
         GREATEST(COALESCE(last_device_ack_at, 'epoch'::timestamptz),
                  COALESCE(last_popup_ack_at,  'epoch'::timestamptz),
                  COALESCE(last_acknowledged_booking_at,'epoch'::timestamptz)),
         COALESCE(no_ack_count, 0),
         push_deprioritized_until
    INTO v_effective_rating, v_online_hours, v_last_seen, v_last_hb, v_last_ack, v_no_ack_count, v_push_deprior
  FROM workers WHERE id = p_worker_id;

  SELECT COUNT(*)::int INTO v_completed_7d
  FROM bookings WHERE worker_id = p_worker_id
    AND status = 'completed' AND completed_at >= now() - interval '7 days';

  SELECT COUNT(*)::int INTO v_not_reached_7d
  FROM worker_reach_events WHERE worker_id = p_worker_id
    AND reach_outcome = 'not_reached' AND created_at >= now() - interval '7 days'
    AND NOT public.is_step_generated_reach_event(source, note);

  SELECT COUNT(*)::int INTO v_worker_fault_7d
  FROM worker_fault_events WHERE worker_id = p_worker_id
    AND created_at >= now() - interval '7 days';

  SELECT
    COUNT(*) FILTER (WHERE status IN ('accepted','rejected','timed_out'))::int,
    COUNT(*) FILTER (WHERE status = 'accepted')::int
  INTO v_total_req, v_accepted_req
  FROM booking_requests
  WHERE worker_id = p_worker_id
    AND created_at >= now() - interval '7 days';

  v_acceptance := CASE WHEN v_total_req > 0
    THEN ROUND((v_accepted_req::numeric / v_total_req) * 100, 2)
    ELSE 0 END;

  v_completion_pts := LEAST(v_completed_7d * 5, 40);
  v_online_pts    := LEAST(v_online_hours * 0.4, 20);
  v_rating_pts    := (v_effective_rating / 5.0) * 25;
  v_recency_pts   := CASE WHEN v_last_seen > now() - interval '24 hours' THEN 5 ELSE 0 END;
  v_bucket_pts    := CASE WHEN v_effective_rating >= 4.5 THEN 10 ELSE 0 END;

  v_reach_pts := 0;
  v_penalty_pts := (v_not_reached_7d * 5) + (v_worker_fault_7d * 20)
                 + LEAST(v_no_ack_count, 10) * 2;

  IF lower(v_boost_enabled) = 'on' THEN
    IF v_last_hb IS NOT NULL AND v_last_hb > now() - interval '3 minutes' THEN
      v_reach_pts := v_reach_pts + 8;
    ELSIF v_last_hb IS NOT NULL AND v_last_hb > now() - interval '10 minutes' THEN
      v_reach_pts := v_reach_pts + 3;
    END IF;
    IF v_last_ack IS NOT NULL AND v_last_ack > now() - interval '30 minutes' THEN
      v_reach_pts := v_reach_pts + 5;
    ELSIF v_last_ack IS NOT NULL AND v_last_ack > now() - interval '2 hours' THEN
      v_reach_pts := v_reach_pts + 2;
    END IF;
    IF v_acceptance >= 80 AND v_total_req >= 5 THEN
      v_reach_pts := v_reach_pts + 2;
    END IF;
    IF v_push_deprior IS NOT NULL AND v_push_deprior > now() THEN
      v_penalty_pts := v_penalty_pts + 15;
    END IF;
  END IF;

  v_penalty_pts := v_penalty_pts + public._late_start_active_points(p_worker_id); v_final := v_completion_pts + v_online_pts + v_rating_pts + v_recency_pts + v_bucket_pts + v_reach_pts - v_penalty_pts;
  v_score := GREATEST(0, LEAST(100, v_final));

  v_bucket := CASE WHEN v_effective_rating >= 4.5 THEN 'top' ELSE 'below_4_5' END;

  v_reason := 'completed_7d=' || v_completed_7d
           || ' online_h=' || ROUND(v_online_hours,1)
           || ' rating=' || ROUND(v_effective_rating,2)
           || ' accept%=' || v_acceptance
           || ' total_req=' || v_total_req
           || ' not_reached=' || v_not_reached_7d
           || ' fault=' || v_worker_fault_7d
           || ' no_ack=' || v_no_ack_count
           || ' bucket=' || v_bucket
           || ' pts(c/o/r/rec/b/reach/pen)=' || ROUND(v_completion_pts,1) || '/' || ROUND(v_online_pts,1) || '/' || ROUND(v_rating_pts,1) || '/' || v_recency_pts || '/' || v_bucket_pts || '/' || ROUND(v_reach_pts,1) || '/' || ROUND(v_penalty_pts,1)
           || ' late_start=' || public._late_start_active_points(p_worker_id) || ' final=' || ROUND(v_score,2);

  UPDATE workers
  SET priority_score = ROUND(v_score,2),
      last_7_days_completed_bookings = v_completed_7d,
      not_reached_7d = v_not_reached_7d,
      admin_fault_7d = v_worker_fault_7d,
      acceptance_rate_7d = v_acceptance,
      total_requests_7d = v_total_req,
      rating_bucket = v_bucket,
      priority_score_updated_at = now(),
      score_reason = v_reason
  WHERE id = p_worker_id;
END;
$function$;
COMMIT;
