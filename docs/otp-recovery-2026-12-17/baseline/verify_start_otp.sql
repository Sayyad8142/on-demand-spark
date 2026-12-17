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
