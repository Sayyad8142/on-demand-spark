-- STAGED ONLY. Requires owner approval and coordinated Admin function deployment.
BEGIN;
DO $$ BEGIN
 IF md5(pg_get_functiondef('public.verify_start_otp(uuid,text)'::regprocedure)) <> '916e8b71ce87b39bb9b113a348eda1fb'
 OR md5(pg_get_functiondef('public._issue_start_otp(uuid,uuid)'::regprocedure)) <> 'a663f26dfb5d4c178e8092eb95329e8c'
 OR md5(pg_get_functiondef('public._closing_otp_verify_and_complete(uuid,uuid,text)'::regprocedure)) <> '27e52f749b39d655e41390e88b8f96c9'
 OR md5(pg_get_functiondef('public.admin_reset_start_otp(uuid)'::regprocedure)) <> 'bd683a7d721da3a9c47a99b7cd002e59'
 OR md5(pg_get_functiondef('public.admin_reset_closing_otp_attempts(uuid,text)'::regprocedure)) <> '6b1c2e25dd4929e099e8a0c75f1114d4'
 THEN RAISE EXCEPTION 'Production OTP baseline changed. Re-audit before applying.'; END IF;
END $$;
CREATE TABLE public.otp_attempt_policy (
 booking_id uuid NOT NULL REFERENCES public.bookings(id), stage text NOT NULL CHECK(stage IN ('start','end')),
 failed_count int NOT NULL DEFAULT 0 CHECK(failed_count>=0), lifetime_count int NOT NULL DEFAULT 0 CHECK(lifetime_count>=0),
 last_attempt_at timestamptz, locked_until timestamptz, permanent_locked_at timestamptz,
 legacy_hold boolean NOT NULL DEFAULT false, verified_at timestamptz,
 PRIMARY KEY(booking_id,stage));
CREATE TABLE public.otp_verification_receipts (
 booking_id uuid NOT NULL REFERENCES public.bookings(id), stage text NOT NULL CHECK(stage IN ('start','end')),
 request_id uuid NOT NULL, worker_id uuid NOT NULL, response jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(booking_id,stage,request_id));
CREATE TABLE public.otp_admin_reset_log (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, booking_id uuid NOT NULL REFERENCES public.bookings(id),
 stage text NOT NULL CHECK(stage IN ('start','end')), admin_uid uuid NOT NULL, reason text NOT NULL,
 previous_attempt_count int NOT NULL, previous_state jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX otp_admin_reset_booking ON public.otp_admin_reset_log(booking_id);
CREATE INDEX otp_receipts_worker ON public.otp_verification_receipts(worker_id);
REVOKE ALL ON public.otp_attempt_policy,public.otp_verification_receipts,public.otp_admin_reset_log FROM PUBLIC,anon,authenticated;
GRANT ALL ON public.otp_attempt_policy,public.otp_verification_receipts,public.otp_admin_reset_log TO service_role;
ALTER TABLE public.otp_attempt_policy ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_verification_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otp_admin_reset_log ENABLE ROW LEVEL SECURITY;
-- Preserve every existing lock. Never reinterpret old Start locks as expired temporary locks.
INSERT INTO public.otp_attempt_policy(booking_id,stage,failed_count,lifetime_count,last_attempt_at,legacy_hold,verified_at)
 SELECT booking_id,'start',attempts,attempts,last_attempt_at,locked_at IS NOT NULL,verified_at FROM public.booking_start_otps;
INSERT INTO public.otp_attempt_policy(booking_id,stage,failed_count,lifetime_count,last_attempt_at,locked_until,permanent_locked_at,verified_at)
 SELECT booking_id,'end',failed_count,lifetime_failed_count,last_attempt_at,locked_until,lifetime_locked_at,verified_at FROM public.closing_otp_attempts;

CREATE FUNCTION public._otp_attempt_state(p_booking uuid,p_stage text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.otp_attempt_policy%ROWTYPE; n timestamptz:=clock_timestamp(); f int;
BEGIN
 SELECT * INTO a FROM public.otp_attempt_policy WHERE booking_id=p_booking AND stage=p_stage;
 f:=CASE WHEN a.locked_until IS NOT NULL AND a.locked_until<=n THEN 0 ELSE coalesce(a.failed_count,0) END;
 RETURN jsonb_build_object('policy_version',2,'server_now',n,'locked_until',a.locked_until,
  'permanent_locked',coalesce(a.legacy_hold OR a.permanent_locked_at IS NOT NULL OR a.lifetime_count>=10,false),
  'attempts_remaining',greatest(0,least(5-f,10-coalesce(a.lifetime_count,0))),
  'lifetime_attempts_remaining',greatest(0,10-coalesce(a.lifetime_count,0)),
  'retry_after_seconds',greatest(0,ceil(extract(epoch FROM coalesce(a.locked_until,n)-n))::int),
  'code',CASE WHEN a.legacy_hold OR a.permanent_locked_at IS NOT NULL OR a.lifetime_count>=10 THEN 'OTP_LIFETIME_LOCKED'
   WHEN a.locked_until>n THEN 'OTP_LOCKED' ELSE 'READY' END);
END $$;
CREATE FUNCTION public._otp_apply_attempt(p_booking uuid,p_stage text,p_outcome text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.otp_attempt_policy%ROWTYPE; n timestamptz:=clock_timestamp();
BEGIN
 INSERT INTO public.otp_attempt_policy(booking_id,stage) VALUES(p_booking,p_stage) ON CONFLICT DO NOTHING;
 SELECT * INTO a FROM public.otp_attempt_policy WHERE booking_id=p_booking AND stage=p_stage FOR UPDATE;
 IF p_outcome='verified' THEN
  UPDATE public.otp_attempt_policy SET failed_count=0,lifetime_count=0,locked_until=NULL,permanent_locked_at=NULL,legacy_hold=false,verified_at=n,last_attempt_at=n WHERE booking_id=p_booking AND stage=p_stage;
 ELSE
  IF a.locked_until IS NOT NULL AND a.locked_until<=n THEN a.failed_count:=0; END IF;
  a.failed_count:=a.failed_count+1; a.lifetime_count:=a.lifetime_count+1;
  UPDATE public.otp_attempt_policy SET failed_count=a.failed_count,lifetime_count=a.lifetime_count,last_attempt_at=n,
   locked_until=CASE WHEN a.lifetime_count<10 AND a.failed_count>=5 THEN n+interval '5 minutes' END,
   permanent_locked_at=CASE WHEN a.lifetime_count>=10 THEN n END WHERE booking_id=p_booking AND stage=p_stage;
 END IF;
 RETURN public._otp_attempt_state(p_booking,p_stage) || jsonb_build_object('code',CASE WHEN p_outcome='verified' THEN 'VERIFIED'
  WHEN a.lifetime_count>=10 THEN 'OTP_LIFETIME_LOCKED' WHEN a.failed_count>=5 THEN 'OTP_LOCKED' ELSE 'OTP_INCORRECT' END);
END $$;
CREATE FUNCTION public._otp_request_receipt(p_booking uuid,p_stage text,p_worker uuid,p_request uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 SELECT response FROM public.otp_verification_receipts WHERE booking_id=p_booking AND stage=p_stage AND request_id=p_request AND worker_id=p_worker $$;
CREATE FUNCTION public._otp_save_receipt(p_booking uuid,p_stage text,p_worker uuid,p_request uuid,p_response jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF p_request IS NOT NULL THEN
  INSERT INTO public.otp_verification_receipts(booking_id,stage,request_id,worker_id,response) VALUES(p_booking,p_stage,p_request,p_worker,p_response) ON CONFLICT DO NOTHING;
 END IF;
 RETURN p_response;
END $$;
CREATE FUNCTION public.get_my_otp_attempt_status(p_booking_id uuid,p_stage text,p_request_id uuid DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE w uuid; b record; r jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RETURN jsonb_build_object('code','UNAUTHORIZED'); END IF;
 SELECT id INTO w FROM public.workers WHERE user_id=auth.uid()::text LIMIT 1;
 IF w IS NULL THEN RETURN jsonb_build_object('code','UNAUTHORIZED'); END IF;
 -- Same booking lock serialises reads with verification and reset transactions.
 SELECT worker_id INTO b FROM public.bookings WHERE id=p_booking_id FOR UPDATE;
 IF NOT FOUND OR b.worker_id IS DISTINCT FROM w THEN RETURN jsonb_build_object('code','NOT_ASSIGNED'); END IF;
 IF p_stage NOT IN ('start','end') OR p_stage IS NULL THEN RETURN jsonb_build_object('code','INVALID_REQUEST'); END IF;
 r:=public._otp_request_receipt(p_booking_id,p_stage,w,p_request_id);
 RETURN public._otp_attempt_state(p_booking_id,p_stage) || jsonb_build_object('request_response',r);
END $$;
CREATE OR REPLACE FUNCTION public._verify_start_otp_policy(p_booking_id uuid, p_otp text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid(); v_worker uuid; b record; o record; c record; v_left int; v_gate jsonb; v_reply jsonb;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED'); END IF;
  SELECT id INTO v_worker FROM public.workers WHERE user_id = v_uid::text LIMIT 1;
  IF v_worker IS NULL THEN RETURN jsonb_build_object('success', false, 'code', 'UNAUTHORIZED'); END IF;
  IF p_otp IS NULL OR p_otp !~ '^[0-9]{4}$' THEN
    RETURN jsonb_build_object('success', false, 'code', 'INVALID_FORMAT'); END IF;

  SELECT id, worker_id, status, start_otp_required INTO b FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'code', 'BOOKING_NOT_FOUND'); END IF;
  IF b.worker_id IS DISTINCT FROM v_worker THEN RETURN jsonb_build_object('success', false, 'code', 'NOT_ASSIGNED'); END IF;
  IF NOT b.start_otp_required THEN RETURN jsonb_build_object('success', false, 'code', 'LEGACY_BOOKING'); END IF;
  IF b.status = 'started' THEN RETURN jsonb_build_object('success', true, 'already_started', true); END IF;
  IF b.status NOT IN ('assigned', 'accepted', 'on_the_way') THEN
    RETURN jsonb_build_object('success', false, 'code', 'INVALID_STATUS'); END IF;

  SELECT * INTO c FROM public.start_otp_config;
  SELECT * INTO o FROM public.booking_start_otps WHERE booking_id = b.id FOR UPDATE;
  IF NOT FOUND OR o.issued_for_worker_id IS DISTINCT FROM v_worker THEN
    RETURN jsonb_build_object('success', false, 'code', 'CODE_UNAVAILABLE'); END IF;
  v_reply := public._otp_request_receipt(b.id, 'start', v_worker, p_request_id);
  IF v_reply IS NOT NULL THEN RETURN v_reply; END IF;
  v_gate := public._otp_attempt_state(b.id, 'start');
  IF v_gate->>'code' IN ('OTP_LOCKED','OTP_LIFETIME_LOCKED') THEN
    RETURN public._otp_save_receipt(b.id,'start',v_worker,p_request_id,
      v_gate || jsonb_build_object('success',false,'code','LOCKED'));
  END IF;
  IF o.expires_at <= now() THEN RETURN jsonb_build_object('success', false, 'code', 'EXPIRED'); END IF;
  IF (SELECT last_attempt_at FROM public.otp_attempt_policy WHERE booking_id=b.id AND stage='start') > clock_timestamp() - interval '3 seconds' THEN
    RETURN public._otp_save_receipt(b.id,'start',v_worker,p_request_id,
      jsonb_build_object('success',false,'code','TOO_FAST'));
  END IF;

  IF public._start_otp_hash(p_otp, o.code_salt) <> o.code_hash THEN
    v_gate := public._otp_apply_attempt(b.id,'start','wrong');
    UPDATE public.booking_start_otps SET attempts=attempts+1,last_attempt_at=clock_timestamp(),
      locked_at=CASE WHEN v_gate->>'code' IN ('OTP_LOCKED','OTP_LIFETIME_LOCKED') THEN clock_timestamp() END,
      updated_at=clock_timestamp() WHERE booking_id=b.id;
    RETURN public._otp_save_receipt(b.id,'start',v_worker,p_request_id,
      v_gate || jsonb_build_object('success',false,'code',CASE WHEN v_gate->>'code' IN ('OTP_LOCKED','OTP_LIFETIME_LOCKED') THEN 'LOCKED' ELSE 'WRONG_CODE' END,
      'attempts_left',(v_gate->>'attempts_remaining')::int));
  END IF;

  UPDATE public.booking_start_otps
     SET verified_at = now(), verified_by_worker_id = v_worker, last_attempt_at = now(), updated_at = now()
   WHERE booking_id = b.id;
  UPDATE public.bookings SET status = 'started', started_at = now(), updated_at = now() WHERE id = b.id;
  PERFORM public._otp_apply_attempt(b.id,'start','verified');
  RETURN public._otp_save_receipt(b.id,'start',v_worker,p_request_id,jsonb_build_object('success',true));
END $function$;
CREATE OR REPLACE FUNCTION public._closing_otp_verify_and_complete_request(p_booking_id uuid, p_worker_id uuid, p_otp text, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c_max_wrong   constant int := 5;
  c_max_lifetime constant int := 10;
  c_lock        constant interval := interval '5 minutes';
  c_interval    constant interval := interval '3 seconds';
  v_gate jsonb; v_reply jsonb;
  b             record;
  a             public.closing_otp_attempts%ROWTYPE;
  v_entered     text := regexp_replace(coalesce(p_otp, ''), '\D', '', 'g');
  v_now         timestamptz := clock_timestamp();
BEGIN
  IF p_booking_id IS NULL OR p_worker_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_REQUEST');
  END IF;

  SELECT id, status, worker_id, completion_otp, start_otp_required, started_at INTO b
    FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'code', 'BOOKING_NOT_FOUND');
  END IF;

  IF b.worker_id IS DISTINCT FROM p_worker_id THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_not_assigned');
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_ASSIGNED');
  END IF;

  IF b.status = 'completed' THEN
    RETURN jsonb_build_object('ok', true, 'already_completed', true);
  END IF;

  IF b.status NOT IN ('assigned', 'accepted', 'on_the_way', 'started') THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_status');
    RETURN jsonb_build_object('ok', false, 'code', 'BOOKING_NOT_COMPLETABLE', 'status', b.status);
  END IF;

  IF b.start_otp_required = true AND (b.started_at IS NULL OR b.status <> 'started') THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_start_not_verified');
    RETURN jsonb_build_object('ok', false, 'code', 'START_NOT_VERIFIED');
  END IF;

  IF b.completion_otp IS NULL OR length(trim(b.completion_otp)) = 0 THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_no_otp');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_NOT_GENERATED');
  END IF;

  v_reply := public._otp_request_receipt(b.id,'end',p_worker_id,p_request_id);
  IF v_reply IS NOT NULL THEN RETURN v_reply; END IF;
  v_gate := public._otp_attempt_state(b.id,'end');
  IF v_gate->>'code' IN ('OTP_LOCKED','OTP_LIFETIME_LOCKED') THEN
    RETURN public._otp_save_receipt(b.id,'end',p_worker_id,p_request_id,v_gate || jsonb_build_object('ok',false));
  END IF;
  IF (SELECT last_attempt_at FROM public.otp_attempt_policy WHERE booking_id=b.id AND stage='end') > clock_timestamp() - interval '3 seconds' THEN
    RETURN public._otp_save_receipt(b.id,'end',p_worker_id,p_request_id,jsonb_build_object('ok',false,'code','OTP_TOO_FAST'));
  END IF;
  IF v_entered !~ '^[0-9]{4}$' THEN RETURN jsonb_build_object('ok',false,'code','INVALID_FORMAT'); END IF;
  IF v_entered <> lpad(regexp_replace(b.completion_otp, '\D', '', 'g'),4,'0') THEN
    v_gate := public._otp_apply_attempt(b.id,'end','wrong');
    INSERT INTO public.closing_otp_attempts(booking_id,failed_count,lifetime_failed_count,last_attempt_at,locked_until,lifetime_locked_at)
      SELECT b.id,failed_count,lifetime_count,last_attempt_at,locked_until,permanent_locked_at FROM public.otp_attempt_policy WHERE booking_id=b.id AND stage='end'
      ON CONFLICT (booking_id) DO UPDATE SET failed_count=excluded.failed_count,lifetime_failed_count=excluded.lifetime_failed_count,
      last_attempt_at=excluded.last_attempt_at,locked_until=excluded.locked_until,lifetime_locked_at=excluded.lifetime_locked_at;
    INSERT INTO public.closing_otp_attempt_log(booking_id,worker_id,outcome) VALUES (b.id,p_worker_id,'wrong');
    RETURN public._otp_save_receipt(b.id,'end',p_worker_id,p_request_id,v_gate || jsonb_build_object('ok',false));
  END IF;

  UPDATE public.bookings
     SET status = 'completed', completed_at = v_now, completed_by = 'worker',
         completion_source = 'otp', otp_verified_at = v_now, updated_at = v_now
   WHERE id = p_booking_id;
  UPDATE public.closing_otp_attempts
     SET failed_count = 0, lifetime_failed_count = 0, locked_until = NULL,
         lifetime_locked_at = NULL, last_attempt_at = v_now, verified_at = v_now, updated_at = v_now
   WHERE booking_id = p_booking_id;
  INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'verified');
  PERFORM public._otp_apply_attempt(b.id,'end','verified');
  RETURN public._otp_save_receipt(b.id,'end',p_worker_id,p_request_id,jsonb_build_object('ok', true, 'completed', true, 'from_status', b.status, 'verified_at', v_now));
END $function$;
CREATE OR REPLACE FUNCTION public._issue_start_otp(p_booking_id uuid, p_worker_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_code text := lpad(((('x' || encode(extensions.gen_random_bytes(4), 'hex'))::bit(32)::bigint) % 10000)::text, 4, '0');
  v_salt text := encode(extensions.gen_random_bytes(16), 'hex');
  v_ttl int := COALESCE((SELECT ttl_minutes FROM public.start_otp_config), 720);
BEGIN
  INSERT INTO public.booking_start_otps AS o
    (booking_id, code_hash, code_salt, code_enc, issued_for_worker_id, issued_at, expires_at)
  VALUES (p_booking_id, public._start_otp_hash(v_code, v_salt), v_salt,
          extensions.pgp_sym_encrypt(v_code, public._start_otp_key()), p_worker_id, now(),
          now() + make_interval(mins => v_ttl))
  ON CONFLICT (booking_id) DO UPDATE SET
    code_hash = EXCLUDED.code_hash, code_salt = EXCLUDED.code_salt, code_enc = EXCLUDED.code_enc,
    issued_for_worker_id = EXCLUDED.issued_for_worker_id, issued_at = EXCLUDED.issued_at,
    expires_at = EXCLUDED.expires_at,
    verified_at = NULL, verified_by_worker_id = NULL, updated_at = now();
END $function$;
CREATE OR REPLACE FUNCTION public.verify_start_otp(p_booking_id uuid,p_otp text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 SELECT public._verify_start_otp_policy(p_booking_id,p_otp,NULL) $$;
CREATE FUNCTION public.verify_start_otp_request(p_booking_id uuid,p_otp text,p_request_id uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 SELECT public._verify_start_otp_policy(p_booking_id,p_otp,p_request_id) $$;
CREATE OR REPLACE FUNCTION public._closing_otp_verify_and_complete(p_booking_id uuid,p_worker_id uuid,p_otp text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 SELECT public._closing_otp_verify_and_complete_request(p_booking_id,p_worker_id,p_otp,NULL) $$;
CREATE FUNCTION public.admin_reset_otp_attempts(p_booking_id uuid,p_stage text,p_reason text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE a public.otp_attempt_policy%ROWTYPE; b record;
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_admin(),false) THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501'; END IF;
 IF p_stage IS NULL OR p_stage NOT IN ('start','end') THEN RETURN jsonb_build_object('ok',false,'code','INVALID_REQUEST'); END IF;
 IF p_reason IS NULL OR length(btrim(p_reason))<5 OR length(btrim(p_reason))>500 THEN RETURN jsonb_build_object('ok',false,'success',false,'code','REASON_REQUIRED'); END IF;
 SELECT * INTO b FROM public.bookings WHERE id=p_booking_id FOR UPDATE;
 IF NOT FOUND OR b.status NOT IN ('assigned','accepted','on_the_way','started') THEN RETURN jsonb_build_object('ok',false,'code','NOT_RESETTABLE'); END IF;
 INSERT INTO public.otp_attempt_policy(booking_id,stage) VALUES(p_booking_id,p_stage) ON CONFLICT DO NOTHING;
 SELECT * INTO a FROM public.otp_attempt_policy WHERE booking_id=p_booking_id AND stage=p_stage FOR UPDATE;
 INSERT INTO public.otp_admin_reset_log(booking_id,stage,admin_uid,reason,previous_attempt_count,previous_state)
 VALUES(p_booking_id,p_stage,auth.uid(),btrim(p_reason),a.lifetime_count,to_jsonb(a));
 UPDATE public.otp_attempt_policy SET failed_count=0,lifetime_count=0,locked_until=NULL,permanent_locked_at=NULL,legacy_hold=false,last_attempt_at=NULL WHERE booking_id=p_booking_id AND stage=p_stage;
 IF p_stage='start' THEN
  UPDATE public.booking_start_otps SET attempts=0,locked_at=NULL,last_attempt_at=NULL WHERE booking_id=p_booking_id;
 ELSE
  UPDATE public.closing_otp_attempts SET failed_count=0,lifetime_failed_count=0,locked_until=NULL,lifetime_locked_at=NULL,last_attempt_at=NULL WHERE booking_id=p_booking_id;
  INSERT INTO public.closing_otp_attempt_log(booking_id,admin_uid,outcome,reason) VALUES(p_booking_id,auth.uid(),'admin_reset',btrim(p_reason));
 END IF;
 -- Retain receipts, OTP material, expiry, verification evidence and booking status.
 RETURN jsonb_build_object('ok',true,'success',true);
END $$;
-- Retain old one-argument Start signature but refuse unreasoned reset. Panel must add a reason.
CREATE OR REPLACE FUNCTION public.admin_reset_start_otp(p_booking_id uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_admin(),false) THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501'; END IF;
 RETURN jsonb_build_object('success',false,'code','REASON_REQUIRED');
END $$;
CREATE FUNCTION public.admin_reset_start_otp(p_booking_id uuid,p_reason text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 SELECT public.admin_reset_otp_attempts(p_booking_id,'start',p_reason) $$;
CREATE OR REPLACE FUNCTION public.admin_reset_closing_otp_attempts(p_booking_id uuid,p_reason text) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$
 SELECT public.admin_reset_otp_attempts(p_booking_id,'end',p_reason) $$;
REVOKE ALL ON FUNCTION public._otp_attempt_state(uuid,text),public._otp_apply_attempt(uuid,text,text),public._otp_request_receipt(uuid,text,uuid,uuid),public._otp_save_receipt(uuid,text,uuid,uuid,jsonb),public._verify_start_otp_policy(uuid,text,uuid),public._closing_otp_verify_and_complete_request(uuid,uuid,text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public._closing_otp_verify_and_complete_request(uuid,uuid,text,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.get_my_otp_attempt_status(uuid,text,uuid),public.verify_start_otp_request(uuid,text,uuid),public.admin_reset_otp_attempts(uuid,text,text),public.admin_reset_start_otp(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_otp_attempt_status(uuid,text,uuid),public.verify_start_otp_request(uuid,text,uuid),public.admin_reset_otp_attempts(uuid,text,text),public.admin_reset_start_otp(uuid,text) TO authenticated;
COMMIT;
