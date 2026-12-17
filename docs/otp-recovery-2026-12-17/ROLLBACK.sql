-- Approval required. Restore function definitions; retain ledger, request receipts and audit evidence.
BEGIN;
CREATE OR REPLACE FUNCTION public.verify_start_otp(p_booking_id uuid, p_otp text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid(); v_worker uuid; b record; o record; c record; v_left int;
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
  IF o.locked_at IS NOT NULL OR o.attempts >= c.max_attempts THEN
    RETURN jsonb_build_object('success', false, 'code', 'LOCKED'); END IF;
  IF o.expires_at <= now() THEN RETURN jsonb_build_object('success', false, 'code', 'EXPIRED'); END IF;
  IF o.last_attempt_at IS NOT NULL
     AND o.last_attempt_at > now() - make_interval(secs => c.min_seconds_between_attempts) THEN
    RETURN jsonb_build_object('success', false, 'code', 'TOO_FAST'); END IF;

  IF public._start_otp_hash(p_otp, o.code_salt) <> o.code_hash THEN
    v_left := GREATEST(c.max_attempts - o.attempts - 1, 0);
    UPDATE public.booking_start_otps
       SET attempts = attempts + 1, last_attempt_at = now(),
           locked_at = CASE WHEN v_left = 0 THEN now() END, updated_at = now()
     WHERE booking_id = b.id;
    RETURN jsonb_build_object('success', false,
      'code', CASE WHEN v_left = 0 THEN 'LOCKED' ELSE 'WRONG_CODE' END, 'attempts_left', v_left);
  END IF;

  UPDATE public.booking_start_otps
     SET verified_at = now(), verified_by_worker_id = v_worker, last_attempt_at = now(), updated_at = now()
   WHERE booking_id = b.id;
  UPDATE public.bookings SET status = 'started', started_at = now(), updated_at = now() WHERE id = b.id;
  RETURN jsonb_build_object('success', true);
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
    expires_at = EXCLUDED.expires_at, attempts = 0, last_attempt_at = NULL, locked_at = NULL,
    verified_at = NULL, verified_by_worker_id = NULL, updated_at = now();
END $function$;
CREATE OR REPLACE FUNCTION public._closing_otp_verify_and_complete(p_booking_id uuid, p_worker_id uuid, p_otp text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  c_max_wrong   constant int := 5;
  c_max_lifetime constant int := 10;
  c_lock        constant interval := interval '15 minutes';
  c_interval    constant interval := interval '3 seconds';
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

  INSERT INTO public.closing_otp_attempts(booking_id) VALUES (p_booking_id) ON CONFLICT (booking_id) DO NOTHING;
  SELECT * INTO a FROM public.closing_otp_attempts WHERE booking_id = p_booking_id FOR UPDATE;

  IF a.lifetime_locked_at IS NOT NULL THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_lifetime_locked');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_LIFETIME_LOCKED', 'attempts_remaining', 0);
  END IF;

  IF a.locked_until IS NOT NULL AND a.locked_until > v_now THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_locked');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_LOCKED',
      'retry_after_seconds', ceil(extract(epoch FROM a.locked_until - v_now))::int);
  END IF;
  IF a.locked_until IS NOT NULL THEN
    a.failed_count := 0;
    a.locked_until := NULL;
  END IF;

  IF a.last_attempt_at IS NOT NULL AND v_now - a.last_attempt_at < c_interval THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_too_fast');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_TOO_FAST',
      'retry_after_seconds', greatest(1, ceil(extract(epoch FROM c_interval - (v_now - a.last_attempt_at)))::int));
  END IF;

  IF length(v_entered) <> 4 OR v_entered <> lpad(regexp_replace(b.completion_otp, '\D', '', 'g'), 4, '0') THEN
    a.failed_count := a.failed_count + 1;
    a.lifetime_failed_count := a.lifetime_failed_count + 1;

    IF a.lifetime_failed_count >= c_max_lifetime THEN
      UPDATE public.closing_otp_attempts
         SET failed_count = a.failed_count, lifetime_failed_count = a.lifetime_failed_count,
             last_attempt_at = v_now, locked_until = NULL, lifetime_locked_at = v_now, updated_at = v_now
       WHERE booking_id = p_booking_id;
      INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'lifetime_locked_out');
      RETURN jsonb_build_object('ok', false, 'code', 'OTP_LIFETIME_LOCKED', 'attempts_remaining', 0);
    END IF;

    IF a.failed_count >= c_max_wrong THEN
      UPDATE public.closing_otp_attempts
         SET failed_count = a.failed_count, lifetime_failed_count = a.lifetime_failed_count,
             last_attempt_at = v_now, locked_until = v_now + c_lock, updated_at = v_now
       WHERE booking_id = p_booking_id;
      INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'locked_out');
      RETURN jsonb_build_object('ok', false, 'code', 'OTP_LOCKED',
        'retry_after_seconds', extract(epoch FROM c_lock)::int,
        'lifetime_attempts_remaining', c_max_lifetime - a.lifetime_failed_count);
    END IF;

    UPDATE public.closing_otp_attempts
       SET failed_count = a.failed_count, lifetime_failed_count = a.lifetime_failed_count,
           last_attempt_at = v_now, locked_until = NULL, updated_at = v_now
     WHERE booking_id = p_booking_id;
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'wrong');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_INCORRECT',
      'attempts_remaining', least(c_max_wrong - a.failed_count, c_max_lifetime - a.lifetime_failed_count),
      'lifetime_attempts_remaining', c_max_lifetime - a.lifetime_failed_count);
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
  RETURN jsonb_build_object('ok', true, 'completed', true, 'from_status', b.status, 'verified_at', v_now);
END $function$;
CREATE OR REPLACE FUNCTION public.admin_reset_start_otp(p_booking_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE b record; BEGIN
  IF NOT (auth.uid() IS NULL OR public.is_admin()) THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501'; END IF;
  SELECT id, worker_id, status, start_otp_required INTO b FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  IF NOT FOUND OR NOT b.start_otp_required OR b.worker_id IS NULL OR b.status NOT IN ('assigned','accepted','on_the_way') THEN
    RETURN jsonb_build_object('success', false, 'code', 'NOT_RESETTABLE'); END IF;
  PERFORM public._issue_start_otp(b.id, b.worker_id);
  RETURN jsonb_build_object('success', true);
END $function$;
CREATE OR REPLACE FUNCTION public.admin_reset_closing_otp_attempts(p_booking_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) < 5 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'REASON_REQUIRED');
  END IF;
  UPDATE public.closing_otp_attempts
     SET failed_count = 0, lifetime_failed_count = 0, locked_until = NULL,
         lifetime_locked_at = NULL, last_attempt_at = NULL, updated_at = now()
   WHERE booking_id = p_booking_id;
  INSERT INTO public.closing_otp_attempt_log(booking_id, admin_uid, outcome, reason)
    VALUES (p_booking_id, auth.uid(), 'admin_reset', left(btrim(p_reason), 500));
  RETURN jsonb_build_object('ok', true);
END $function$;
CREATE OR REPLACE FUNCTION public.admin_release_start_otp(p_booking_id uuid, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (auth.uid() IS NULL OR public.is_admin()) THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501'; END IF;
  INSERT INTO public.start_otp_releases (booking_id, released_by, reason)
  VALUES (p_booking_id, auth.uid(), p_reason) ON CONFLICT (booking_id) DO NOTHING;
  UPDATE public.bookings SET start_otp_required = false WHERE id = p_booking_id AND start_otp_required;
  DELETE FROM public.booking_start_otps WHERE booking_id = p_booking_id;
  RETURN jsonb_build_object('success', true);
END $function$;
DROP FUNCTION IF EXISTS public.verify_start_otp_request(uuid,text,uuid);
DROP FUNCTION IF EXISTS public.get_my_otp_attempt_status(uuid,text,uuid);
REVOKE ALL ON FUNCTION public._closing_otp_verify_and_complete_request(uuid,uuid,text,uuid) FROM service_role;
REVOKE ALL ON FUNCTION public.admin_reset_otp_attempts(uuid,text,text),public.admin_reset_start_otp(uuid,text) FROM authenticated;
-- Restore the Admin-owned Edge function FIRST: it must no longer call the request-aware verifier.
COMMIT;
