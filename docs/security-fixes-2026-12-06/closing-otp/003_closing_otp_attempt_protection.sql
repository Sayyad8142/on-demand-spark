-- WORKER-CLOSING-OTP-RATE-LIMIT-0612 — STAGED, NOT APPLIED.
-- Server-side Closing OTP attempt protection. Apply AFTER 001 (and before or after 002).
-- Rules: 5 wrong attempts per booking → 15-minute lock; ≥3 s between attempts;
-- state is per booking on the server (app restart, device switch or re-login do
-- not reset it); the booking row is locked FOR UPDATE so concurrent requests are
-- serialised; a correct code completes the booking in the same transaction.
-- The OTP value is never stored or logged here. Start OTP is not touched.

BEGIN;

CREATE TABLE IF NOT EXISTS public.closing_otp_attempts (
  booking_id      uuid PRIMARY KEY REFERENCES public.bookings(id) ON DELETE CASCADE,
  failed_count    integer NOT NULL DEFAULT 0 CHECK (failed_count >= 0),
  last_attempt_at timestamptz,
  locked_until    timestamptz,
  verified_at     timestamptz,
  updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.closing_otp_attempt_log (
  id         bigserial PRIMARY KEY,
  booking_id uuid NOT NULL,
  worker_id  uuid,
  admin_uid  uuid,
  outcome    text NOT NULL CHECK (outcome IN
    ('wrong','locked_out','refused_locked','refused_too_fast','refused_not_assigned',
     'refused_status','refused_no_otp','verified','admin_reset')),
  reason     text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS closing_otp_attempt_log_booking_idx ON public.closing_otp_attempt_log(booking_id, created_at);

ALTER TABLE public.closing_otp_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.closing_otp_attempt_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.closing_otp_attempts, public.closing_otp_attempt_log FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.closing_otp_attempts, public.closing_otp_attempt_log TO service_role;
GRANT USAGE ON SEQUENCE public.closing_otp_attempt_log_id_seq TO service_role;
CREATE POLICY closing_otp_attempt_log_admin_read ON public.closing_otp_attempt_log
  FOR SELECT TO authenticated USING (COALESCE(public.is_admin(), false));
GRANT SELECT ON public.closing_otp_attempt_log TO authenticated;

-- Called only by complete-booking-with-otp (service role) after it has verified the
-- worker's login. p_worker_id is the worker resolved from that verified login.
CREATE OR REPLACE FUNCTION public._closing_otp_verify_and_complete(
  p_booking_id uuid, p_worker_id uuid, p_otp text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  c_max_wrong  constant int := 5;
  c_lock       constant interval := interval '15 minutes';
  c_interval   constant interval := interval '3 seconds';
  b            record;
  a            public.closing_otp_attempts%ROWTYPE;
  v_entered    text := regexp_replace(coalesce(p_otp, ''), '\D', '', 'g');
  v_now        timestamptz := clock_timestamp();
BEGIN
  IF p_booking_id IS NULL OR p_worker_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'code', 'INVALID_REQUEST');
  END IF;

  -- Serialises every attempt (and completion) for this booking.
  SELECT id, status, worker_id, completion_otp INTO b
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

  IF b.completion_otp IS NULL OR length(trim(b.completion_otp)) = 0 THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_no_otp');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_NOT_GENERATED');
  END IF;

  INSERT INTO public.closing_otp_attempts(booking_id) VALUES (p_booking_id) ON CONFLICT (booking_id) DO NOTHING;
  SELECT * INTO a FROM public.closing_otp_attempts WHERE booking_id = p_booking_id FOR UPDATE;

  IF a.locked_until IS NOT NULL AND a.locked_until > v_now THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_locked');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_LOCKED',
      'retry_after_seconds', ceil(extract(epoch FROM a.locked_until - v_now))::int);
  END IF;
  IF a.locked_until IS NOT NULL THEN            -- lock expired: fresh set of attempts
    a.failed_count := 0; a.locked_until := NULL;
  END IF;

  IF a.last_attempt_at IS NOT NULL AND v_now - a.last_attempt_at < c_interval THEN
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'refused_too_fast');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_TOO_FAST',
      'retry_after_seconds', greatest(1, ceil(extract(epoch FROM c_interval - (v_now - a.last_attempt_at)))::int));
  END IF;

  IF length(v_entered) <> 4 OR v_entered <> lpad(regexp_replace(b.completion_otp, '\D', '', 'g'), 4, '0') THEN
    a.failed_count := a.failed_count + 1;
    IF a.failed_count >= c_max_wrong THEN
      UPDATE public.closing_otp_attempts SET failed_count = a.failed_count, last_attempt_at = v_now,
        locked_until = v_now + c_lock, updated_at = v_now WHERE booking_id = p_booking_id;
      INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'locked_out');
      RETURN jsonb_build_object('ok', false, 'code', 'OTP_LOCKED',
        'retry_after_seconds', extract(epoch FROM c_lock)::int);
    END IF;
    UPDATE public.closing_otp_attempts SET failed_count = a.failed_count, last_attempt_at = v_now,
      locked_until = NULL, updated_at = v_now WHERE booking_id = p_booking_id;
    INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'wrong');
    RETURN jsonb_build_object('ok', false, 'code', 'OTP_INCORRECT', 'attempts_remaining', c_max_wrong - a.failed_count);
  END IF;

  -- Correct code: complete in this same transaction (row is locked; payout triggers
  -- fire exactly once on this transition; worker_payouts is unique per booking).
  UPDATE public.bookings
     SET status = 'completed', completed_at = v_now, completed_by = 'worker',
         completion_source = 'otp', otp_verified_at = v_now, updated_at = v_now
   WHERE id = p_booking_id;
  UPDATE public.closing_otp_attempts SET failed_count = 0, locked_until = NULL,
    last_attempt_at = v_now, verified_at = v_now, updated_at = v_now WHERE booking_id = p_booking_id;
  INSERT INTO public.closing_otp_attempt_log(booking_id, worker_id, outcome) VALUES (p_booking_id, p_worker_id, 'verified');
  RETURN jsonb_build_object('ok', true, 'completed', true, 'from_status', b.status, 'verified_at', v_now);
END $$;

REVOKE ALL ON FUNCTION public._closing_otp_verify_and_complete(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._closing_otp_verify_and_complete(uuid, uuid, text) TO service_role;

-- Audited Admin recovery: clears the lock and counter for one booking.
CREATE OR REPLACE FUNCTION public.admin_reset_closing_otp_attempts(p_booking_id uuid, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_reason IS NULL OR length(btrim(p_reason)) < 5 THEN
    RETURN jsonb_build_object('ok', false, 'code', 'REASON_REQUIRED');
  END IF;
  UPDATE public.closing_otp_attempts SET failed_count = 0, locked_until = NULL,
    last_attempt_at = NULL, updated_at = now() WHERE booking_id = p_booking_id;
  INSERT INTO public.closing_otp_attempt_log(booking_id, admin_uid, outcome, reason)
    VALUES (p_booking_id, auth.uid(), 'admin_reset', left(btrim(p_reason), 500));
  RETURN jsonb_build_object('ok', true);
END $$;

REVOKE ALL ON FUNCTION public.admin_reset_closing_otp_attempts(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reset_closing_otp_attempts(uuid, text) TO authenticated;

COMMIT;
