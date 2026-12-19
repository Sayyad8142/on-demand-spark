-- SUPERSEDES 17 December package. STAGED ONLY: separate owner approval required.
-- Fresh-install only; reruns/partial installations fail atomically, never reset evidence.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '2min';
DO $guard$ BEGIN
 IF md5(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure)) <> '4fd08a605cd0c51f7b7c8df250fe1abe' THEN
  RAISE EXCEPTION 'Scoring baseline changed: re-audit before installation'; END IF;
 IF (SELECT count(*) FROM public.psv2_state)<>1 OR NOT EXISTS(SELECT 1 FROM public.psv2_state WHERE score_mode='current' AND dispatch_mode='equal') THEN
  RAISE EXCEPTION 'This ledger instruments the current policy, not active V2'; END IF;
END $guard$;
LOCK TABLE public.workers IN SHARE ROW EXCLUSIVE MODE;
CREATE TABLE public.worker_performance_score_history (
 worker_id uuid NOT NULL, sequence bigint NOT NULL, event_id uuid NOT NULL DEFAULT gen_random_uuid(),
 event_type text NOT NULL CHECK(event_type IN ('opening_balance','score_change')),
 reason_code text NOT NULL, reason_codes jsonb NOT NULL DEFAULT '[]', previous_score numeric,
 updated_score numeric, difference numeric NOT NULL,
 component_changes jsonb NOT NULL DEFAULT '{}', booking_id uuid,
 policy_version text NOT NULL, server_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(worker_id,sequence), UNIQUE(event_id),
 CHECK((event_type='opening_balance' AND sequence=0 AND difference=0 AND previous_score IS NULL)
 OR (event_type='score_change' AND sequence>0 AND difference<>0 AND previous_score IS NOT NULL
 AND updated_score IS NOT NULL AND difference=updated_score-previous_score))
);
-- No worker/booking FK: account or booking deletion must not delete evidence or be blocked by history.
REVOKE ALL ON public.worker_performance_score_history FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.worker_performance_score_history TO authenticated,service_role;
ALTER TABLE public.worker_performance_score_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_score_history ON public.worker_performance_score_history FOR SELECT TO authenticated
 USING(EXISTS(SELECT 1 FROM public.workers w WHERE w.id=worker_id AND w.user_id=auth.uid()::text AND w.deleted_at IS NULL)
 AND (SELECT count(*) FROM public.workers w WHERE w.user_id=auth.uid()::text AND w.deleted_at IS NULL)=1);
CREATE INDEX worker_score_booking_idx ON public.worker_performance_score_history(booking_id) WHERE booking_id IS NOT NULL;
CREATE TABLE public.worker_performance_score_snapshot (
 worker_id uuid PRIMARY KEY, sequence bigint NOT NULL DEFAULT 0, components jsonb NOT NULL DEFAULT '{}',
 evidence jsonb NOT NULL DEFAULT '{}', score numeric, policy_version text NOT NULL,
 tracking_start timestamptz NOT NULL DEFAULT clock_timestamp(), complete boolean NOT NULL DEFAULT true
);
REVOKE ALL ON public.worker_performance_score_snapshot FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.worker_performance_score_snapshot TO service_role;
ALTER TABLE public.worker_performance_score_snapshot ENABLE ROW LEVEL SECURITY;
INSERT INTO public.worker_performance_score_history(worker_id,sequence,event_type,reason_code,updated_score,difference,policy_version)
 SELECT id,0,'opening_balance','opening_balance',priority_score,0,'current-4fd08a605cd0c51f7b7c8df250fe1abe' FROM public.workers;
INSERT INTO public.worker_performance_score_snapshot(worker_id,score,policy_version)
 SELECT id,priority_score,'current-4fd08a605cd0c51f7b7c8df250fe1abe' FROM public.workers;
-- Best-effort failure marker; no private exception messages or scoring source rows.
CREATE TABLE public.worker_score_history_gaps (
 worker_id uuid PRIMARY KEY, first_at timestamptz NOT NULL DEFAULT clock_timestamp(), sqlstate text NOT NULL
);
REVOKE ALL ON public.worker_score_history_gaps FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.worker_score_history_gaps TO service_role;
ALTER TABLE public.worker_score_history_gaps ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public._deny_score_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
 BEGIN RAISE EXCEPTION 'Performance history is append-only' USING ERRCODE='42501'; END $$;
REVOKE ALL ON FUNCTION public._deny_score_history_mutation() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER score_history_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON public.worker_performance_score_history
 FOR EACH STATEMENT EXECUTE FUNCTION public._deny_score_history_mutation();
CREATE FUNCTION public._record_performance_score() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $ledger$
#variable_conflict use_variable
DECLARE s public.worker_performance_score_snapshot; ctx jsonb; components jsonb := '{}'; evidence jsonb := '{}';
 changes jsonb := '{}'; reasons jsonb := '[]'; penalty_reasons jsonb := '[]'; key text; previous numeric; updated numeric;
 next_seq bigint; policy text; related uuid; changed_ids uuid[]; oldscore numeric; failed_state text;
BEGIN
 SELECT * INTO s FROM public.worker_performance_score_snapshot WHERE worker_id=NEW.id FOR UPDATE;
 -- An earlier INSERT trigger may already have recalculated this newly-created worker.
 IF TG_OP='INSERT' AND FOUND THEN RETURN NEW; END IF;
 IF NOT FOUND THEN
  INSERT INTO public.worker_performance_score_history(worker_id,sequence,event_type,reason_code,updated_score,difference,policy_version)
  VALUES(NEW.id,0,'opening_balance','opening_balance',CASE WHEN TG_OP='UPDATE' THEN OLD.priority_score ELSE NEW.priority_score END,0,'current-4fd08a605cd0c51f7b7c8df250fe1abe');
  INSERT INTO public.worker_performance_score_snapshot(worker_id,score,policy_version)
  VALUES(NEW.id,CASE WHEN TG_OP='UPDATE' THEN OLD.priority_score ELSE NEW.priority_score END,'current-4fd08a605cd0c51f7b7c8df250fe1abe') RETURNING * INTO s;
 END IF;
 oldscore := CASE WHEN TG_OP='UPDATE' THEN OLD.priority_score ELSE NEW.priority_score END;
 -- Never attribute intervening unrecorded changes to the next observed cause.
 IF s.score IS DISTINCT FROM oldscore OR TG_OP='UPDATE' AND (OLD.priority_score IS NULL OR NEW.priority_score IS NULL) THEN
  UPDATE public.worker_performance_score_snapshot SET complete=false WHERE worker_id=NEW.id;
  s.components:='{}'; s.evidence:='{}';
 END IF;
 ctx := nullif(current_setting('app.score_history_context',true),'')::jsonb;
 IF ctx->>'worker_id'=NEW.id::text AND (ctx->>'score')::numeric IS NOT DISTINCT FROM NEW.priority_score THEN
  components:=ctx->'components'; evidence:=jsonb_strip_nulls(ctx->'evidence');
 END IF;
 policy:= 'current-' || md5(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure)) || ':boost=' || coalesce(evidence->>'boost','unknown');
 IF TG_OP='UPDATE' AND OLD.priority_score IS DISTINCT FROM NEW.priority_score AND OLD.priority_score IS NOT NULL AND NEW.priority_score IS NOT NULL THEN
  FOR key IN SELECT jsonb_object_keys(components) LOOP
   updated:=(components->>key)::numeric; previous:=(s.components->>key)::numeric;
   IF previous IS DISTINCT FROM updated THEN
    changes:=changes || jsonb_build_object(key,jsonb_build_object('previous',previous::text,'updated',updated::text,
       'difference',CASE WHEN previous IS NOT NULL THEN (updated-previous)::text END));
    IF previous IS NOT NULL THEN
     reasons:=reasons || jsonb_build_array(CASE key
      WHEN 'completed' THEN CASE WHEN updated>previous THEN 'booking_completed'
        WHEN s.evidence ? 'completed_ids' AND evidence ? 'completed_ids'
         AND NOT EXISTS(SELECT value FROM jsonb_array_elements_text(evidence->'completed_ids')
           EXCEPT SELECT value FROM jsonb_array_elements_text(s.evidence->'completed_ids'))
         AND EXISTS(SELECT value FROM jsonb_array_elements_text(s.evidence->'completed_ids')
           EXCEPT SELECT value FROM jsonb_array_elements_text(evidence->'completed_ids'))
         AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements_text(s.evidence->'completed_ids') x
           WHERE NOT evidence->'completed_ids' ? x.value AND NOT EXISTS(
             SELECT 1 FROM public.bookings b WHERE b.id=x.value::uuid AND b.completed_at<now()-interval '7 days'))
         THEN 'completed_expired' ELSE 'completed_changed' END
      WHEN 'rating' THEN 'rating_changed' WHEN 'recent' THEN CASE WHEN updated<previous THEN 'activity_expired' ELSE 'activity_restored' END
      WHEN 'topRating' THEN 'rating_changed' WHEN 'online' THEN 'online_changed' WHEN 'connection' THEN 'connection_changed'
      WHEN 'penalties' THEN CASE WHEN updated>previous THEN 'penalty_reduced' ELSE 'penalty_added' END ELSE 'automatic_recalculation' END);
    END IF;
   END IF;
  END LOOP;
  IF changes ? 'penalties' THEN
   FOR key IN SELECT unnest(ARRAY['late_start_points','not_reached','fault','no_ack','push_penalty']) LOOP
    previous:=(s.evidence->>key)::numeric; updated:=(evidence->>key)::numeric;
    IF previous IS NOT NULL AND updated IS NOT NULL AND previous<>updated THEN
     penalty_reasons:=penalty_reasons || jsonb_build_array(CASE key
      WHEN 'late_start_points' THEN CASE WHEN updated>previous THEN 'late_start_added' ELSE 'late_start_reduced' END
      WHEN 'not_reached' THEN CASE WHEN updated>previous THEN 'not_reached_added' ELSE 'penalty_reduced' END
      WHEN 'fault' THEN CASE WHEN updated>previous THEN 'worker_fault_added' ELSE 'penalty_reduced' END
      WHEN 'no_ack' THEN 'alert_deductions_changed'
      WHEN 'push_penalty' THEN 'connection_deductions_changed' END);
    END IF;
   END LOOP;
   IF penalty_reasons<>'[]' THEN
    SELECT coalesce(jsonb_agg(value),'[]') INTO reasons FROM jsonb_array_elements_text(reasons) WHERE value NOT IN ('penalty_added','penalty_reduced');
    reasons:=reasons || penalty_reasons;
   END IF;
  END IF;
  IF components='{}' OR s.components='{}' THEN reasons:='["recorded_adjustment"]'; changes:='{}';
  ELSIF reasons='[]' THEN reasons:='["automatic_recalculation"]'; END IF;
  SELECT coalesce(jsonb_agg(v ORDER BY v),'[]') INTO reasons FROM (SELECT DISTINCT value v FROM jsonb_array_elements_text(reasons)) q;
  IF changes ? 'completed' AND s.evidence ? 'completed_ids' AND evidence ? 'completed_ids' THEN
  SELECT array_agg(value::uuid) INTO changed_ids FROM (
   (SELECT value FROM jsonb_array_elements_text(evidence->'completed_ids')
    EXCEPT SELECT value FROM jsonb_array_elements_text(s.evidence->'completed_ids'))
   UNION (SELECT value FROM jsonb_array_elements_text(s.evidence->'completed_ids')
    EXCEPT SELECT value FROM jsonb_array_elements_text(evidence->'completed_ids'))) q;
  END IF;
  -- Never attribute a first observation or a multi-booking change to an invented booking.
  IF (changes ? 'completed' AND s.evidence ? 'completed_ids' AND evidence ? 'completed_ids')
   OR (changes ? 'penalties' AND s.evidence ? 'incident_ids' AND evidence ? 'incident_ids') THEN
   SELECT array_agg(DISTINCT booking_id) FILTER(WHERE booking_id IS NOT NULL) INTO changed_ids FROM (
    SELECT unnest(changed_ids) booking_id
    UNION SELECT booking_id FROM public.worker_reach_events WHERE changes ? 'penalties' AND s.evidence ? 'incident_ids' AND evidence ? 'incident_ids' AND worker_id=NEW.id AND id::text IN (
      SELECT value FROM jsonb_array_elements_text(evidence->'incident_ids') EXCEPT SELECT value FROM jsonb_array_elements_text(s.evidence->'incident_ids'))
    UNION SELECT booking_id FROM public.worker_fault_events WHERE changes ? 'penalties' AND s.evidence ? 'incident_ids' AND evidence ? 'incident_ids' AND worker_id=NEW.id AND id::text IN (
      SELECT value FROM jsonb_array_elements_text(evidence->'incident_ids') EXCEPT SELECT value FROM jsonb_array_elements_text(s.evidence->'incident_ids'))) refs;
   IF cardinality(changed_ids)=1 THEN related:=changed_ids[1]; END IF;
  END IF;
  next_seq:=s.sequence+1;
  INSERT INTO public.worker_performance_score_history(worker_id,sequence,event_type,reason_code,reason_codes,previous_score,updated_score,difference,component_changes,booking_id,policy_version)
  VALUES(NEW.id,next_seq,'score_change',CASE WHEN jsonb_array_length(reasons)=1 THEN reasons->>0 ELSE 'multiple_changes' END,reasons,
   OLD.priority_score,NEW.priority_score,NEW.priority_score-OLD.priority_score,changes,related,policy);
 ELSE next_seq:=s.sequence; END IF;
 UPDATE public.worker_performance_score_snapshot SET sequence=next_seq,components=components,evidence=evidence,score=NEW.priority_score,policy_version=policy WHERE worker_id=NEW.id;
 RETURN NEW;
EXCEPTION WHEN query_canceled OR assert_failure OR OTHERS THEN
 -- This subtransaction rolls back history work only, not the worker/booking write.
 failed_state:=SQLSTATE;
 BEGIN
  INSERT INTO public.worker_score_history_gaps(worker_id,sqlstate) VALUES(NEW.id,failed_state)
    ON CONFLICT(worker_id) DO NOTHING;
 EXCEPTION WHEN query_canceled OR assert_failure OR OTHERS THEN NULL; END;
 RETURN NEW;
END $ledger$;
REVOKE ALL ON FUNCTION public._record_performance_score() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER score_history_record AFTER INSERT OR UPDATE OF priority_score,score_reason ON public.workers
 FOR EACH ROW EXECUTE FUNCTION public._record_performance_score();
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
    -- Heartbeat-age bonus retired equally: Android scheduling is not worker performance.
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

  BEGIN
  PERFORM set_config('app.score_history_context',jsonb_build_object(
    'worker_id',p_worker_id,'score',ROUND(v_score,2),
    'components',jsonb_build_object('completed',v_completion_pts,'online',v_online_pts,'rating',v_rating_pts,
      'recent',v_recency_pts,'topRating',v_bucket_pts,'connection',v_reach_pts,'penalties',-v_penalty_pts,
      'limit_adjustment',ROUND(v_score,2)-v_final),
    'evidence',jsonb_build_object('boost',v_boost_enabled,'completed_count',v_completed_7d,
      'completed_ids',(SELECT CASE WHEN count(*)=v_completed_7d THEN coalesce(jsonb_agg(id ORDER BY id),'[]') END FROM public.bookings
       WHERE worker_id=p_worker_id AND status='completed' AND completed_at>=now()-interval '7 days'),
      'rating',v_effective_rating,'last_seen',v_last_seen,'no_ack',LEAST(v_no_ack_count,10),
      -- Capture the points actually used, not another live read that could change.
      'late_start_points',v_penalty_pts-((v_not_reached_7d*5)+(v_worker_fault_7d*20)+LEAST(v_no_ack_count,10)*2
        +CASE WHEN lower(v_boost_enabled)='on' AND v_push_deprior>now() THEN 15 ELSE 0 END),
      'push_penalty',CASE WHEN lower(v_boost_enabled)='on' AND v_push_deprior>now() THEN 15 ELSE 0 END,
      'not_reached',v_not_reached_7d,'fault',v_worker_fault_7d,
      'incident_ids',(SELECT CASE WHEN count(*)=v_not_reached_7d+v_worker_fault_7d THEN coalesce(jsonb_agg(id ORDER BY id),'[]') END FROM (
        SELECT id FROM public.worker_reach_events WHERE worker_id=p_worker_id AND reach_outcome='not_reached'
        AND created_at>=now()-interval '7 days' AND NOT public.is_step_generated_reach_event(source,note)
        UNION SELECT id FROM public.worker_fault_events WHERE worker_id=p_worker_id AND created_at>=now()-interval '7 days') x)))::text,true);
  EXCEPTION WHEN query_canceled OR assert_failure OR OTHERS THEN
   BEGIN INSERT INTO public.worker_score_history_gaps(worker_id,sqlstate) VALUES(p_worker_id,SQLSTATE) ON CONFLICT(worker_id) DO NOTHING;
   EXCEPTION WHEN query_canceled OR assert_failure OR OTHERS THEN NULL; END;
   BEGIN PERFORM set_config('app.score_history_context','',true);
   EXCEPTION WHEN query_canceled OR assert_failure OR OTHERS THEN NULL; END;
  END;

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
  BEGIN PERFORM set_config('app.score_history_context','',true);
  EXCEPTION WHEN query_canceled OR assert_failure OR OTHERS THEN NULL; END;
END;
$function$;

CREATE TABLE public.worker_score_history_contract (singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), scoring_fingerprint text NOT NULL);
REVOKE ALL ON public.worker_score_history_contract FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.worker_score_history_contract TO service_role;
ALTER TABLE public.worker_score_history_contract ENABLE ROW LEVEL SECURITY;
INSERT INTO public.worker_score_history_contract(scoring_fingerprint)
SELECT md5(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure));
CREATE FUNCTION public.get_my_performance_score_history(p_limit integer DEFAULT 3,p_before bigint DEFAULT NULL,p_direction text DEFAULT 'all',p_days integer DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $read$
DECLARE wid uuid; n integer; result jsonb; opening numeric; current_score numeric; delta numeric; last_seq bigint; coverage_start timestamptz; coverage_ok boolean; revision bigint;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required' USING ERRCODE='42501'; END IF;
 SELECT count(*),min(id::text)::uuid INTO n,wid FROM public.workers WHERE user_id=auth.uid()::text AND deleted_at IS NULL;
 IF n<>1 THEN RAISE EXCEPTION 'Unique worker required' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 20 OR p_direction IS NULL OR p_direction NOT IN ('all','earned','deducted')
 OR (p_days IS NOT NULL AND p_days NOT IN (7,30)) OR (p_before IS NOT NULL AND p_before<1) THEN
  RAISE EXCEPTION 'Invalid history filters' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.psv2_state WHERE score_mode='current') OR NOT EXISTS(SELECT 1 FROM public.worker_score_history_contract WHERE scoring_fingerprint=md5(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure))) THEN
  RETURN jsonb_build_object('contract_version',1,'available',false,'reason','policy_changed'); END IF;
 SELECT updated_score INTO opening FROM public.worker_performance_score_history WHERE worker_id=wid AND sequence=0;
 SELECT priority_score INTO current_score FROM public.workers WHERE id=wid;
 SELECT s.tracking_start,s.complete AND s.score IS NOT DISTINCT FROM current_score
   AND NOT EXISTS(SELECT 1 FROM public.worker_score_history_gaps g WHERE g.worker_id=wid),s.sequence
 INTO coverage_start,coverage_ok,revision FROM public.worker_performance_score_snapshot s WHERE s.worker_id=wid;
 -- Telescoping totals alone miss a down/up gap; check every adjacent transition.
 coverage_ok:=coalesce(coverage_ok,false) AND NOT EXISTS(
  SELECT 1 FROM (SELECT previous_score,lag(updated_score) OVER(ORDER BY sequence) prior,
   sequence,row_number() OVER(ORDER BY sequence)-1 expected
   FROM public.worker_performance_score_history WHERE worker_id=wid) chain
  WHERE sequence<>expected OR sequence>0 AND previous_score IS DISTINCT FROM prior);
 SELECT coalesce(sum(difference),0) INTO delta FROM public.worker_performance_score_history WHERE worker_id=wid AND event_type='score_change';
 SELECT coalesce(jsonb_agg(jsonb_build_object('event_id',event_id,'sequence',sequence::text,'reason_code',reason_code,'reason_codes',reason_codes,
   'previous_score',previous_score::text,'updated_score',updated_score::text,'difference',difference::text,
   'component_changes',component_changes,'booking_id',booking_id,'policy_version',policy_version,'server_at',server_at) ORDER BY sequence DESC),'[]'),min(sequence)
 INTO result,last_seq FROM (SELECT * FROM public.worker_performance_score_history WHERE worker_id=wid AND event_type='score_change'
   AND (p_before IS NULL OR sequence<p_before) AND (p_direction='all' OR p_direction='earned' AND difference>0 OR p_direction='deducted' AND difference<0)
   AND (p_days IS NULL OR server_at>=now()-make_interval(days=>p_days)) ORDER BY sequence DESC LIMIT p_limit) h;
 RETURN jsonb_build_object('contract_version',1,'available',true,'items',result,'next_cursor',CASE WHEN EXISTS(
 SELECT 1 FROM public.worker_performance_score_history WHERE worker_id=wid AND sequence<last_seq AND event_type='score_change'
 AND (p_direction='all' OR p_direction='earned' AND difference>0 OR p_direction='deducted' AND difference<0)
 AND (p_days IS NULL OR server_at>=now()-make_interval(days=>p_days))) THEN last_seq::text END,
 'opening_score',opening::text,'current_score',current_score::text,'total_difference',delta::text,
 'tracking_start',coverage_start,'history_complete',coverage_ok,'history_revision',revision::text,
 'reconciled',coverage_ok AND opening IS NOT NULL AND current_score IS NOT NULL AND opening+delta=current_score);
END $read$;
REVOKE ALL ON FUNCTION public.get_my_performance_score_history(integer,bigint,text,integer) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_performance_score_history(integer,bigint,text,integer) TO authenticated;
COMMIT;
