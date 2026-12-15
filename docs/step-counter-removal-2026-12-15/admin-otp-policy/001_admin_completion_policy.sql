-- PREPARATION ONLY. Policy approved by the owner on 2026-12-15; production execution is NOT approved.
-- Admin completion policy:
--   1. Normal Admin End-OTP completion enforces the same verified Start requirement as Worker completion.
--   2. Completion without End OTP is only possible through a separate, audited emergency override
--      (Admin identity, mandatory reason, explicit confirmation). It never writes started_at or Start evidence.
--   3. Direct Admin table updates cannot bypass either path. Server/Worker completion paths are unchanged.
-- No payout, earnings, commission or provider object is touched.
BEGIN;
DO $guard$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('public.admin_complete_booking_with_otp(uuid,text)', 'e108244677f1d77e1498d01579749083'),
    ('public.admin_set_booking_status(uuid,text,text)',   'b728fd105ff582329bc03291530c9f5b'),
    ('public.start_otp_bookings_guard()',                 '236c438dd470237af8afd75e9c036c64'),
    ('public.guard_booking_completion_lock()',            '02dd2248dd7553f2527334025b1f85f1')) v(sig, fp)
  LOOP
    IF md5(regexp_replace(pg_get_functiondef(r.sig::regprocedure), '\s+$', '')) <> r.fp THEN
      RAISE EXCEPTION 'ADMIN_OTP_POLICY_BASELINE_CHANGED:%', r.sig;
    END IF;
  END LOOP;
END;
$guard$;

-- Append-only audit of emergency overrides. One override per booking, ever.
CREATE TABLE public.admin_completion_overrides (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL,
  admin_user_id uuid NOT NULL,
  worker_id uuid,
  previous_status text NOT NULL,
  start_otp_required boolean NOT NULL,
  start_otp_verified boolean NOT NULL,
  reason text NOT NULL CHECK (length(btrim(reason)) >= 10),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_completion_overrides_booking_unique UNIQUE (booking_id)
);
CREATE INDEX admin_completion_overrides_admin_idx ON public.admin_completion_overrides (admin_user_id, created_at DESC);
GRANT SELECT ON public.admin_completion_overrides TO authenticated;
GRANT ALL ON public.admin_completion_overrides TO service_role;
ALTER TABLE public.admin_completion_overrides ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read completion overrides" ON public.admin_completion_overrides
  FOR SELECT TO authenticated USING (auth.uid() IS NOT NULL AND public.is_admin());

CREATE FUNCTION public._admin_completion_overrides_append_only()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'Admin completion overrides are append-only' USING ERRCODE = '42501';
END;
$$;
CREATE TRIGGER admin_completion_overrides_append_only
  BEFORE UPDATE OR DELETE ON public.admin_completion_overrides
  FOR EACH ROW EXECUTE FUNCTION public._admin_completion_overrides_append_only();

-- 1. Normal Admin End-OTP completion: now requires verified Start where the booking requires it.
CREATE OR REPLACE FUNCTION public.admin_complete_booking_with_otp(p_booking_id uuid, p_otp text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
  v_worker_id uuid;
  v_expected text;
  v_start_required boolean;
  v_started_at timestamptz;
  v_provided text := lpad(trim(coalesce(p_otp,'')), 4, '0');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT status, worker_id, completion_otp, COALESCE(start_otp_required, false), started_at
    INTO v_status, v_worker_id, v_expected, v_start_required, v_started_at
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Booking not found');
  END IF;

  IF v_status IN ('completed', 'cancelled') THEN
    RETURN jsonb_build_object('success', false, 'error', 'Booking is already ' || v_status);
  END IF;

  IF v_worker_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Booking has no assigned worker');
  END IF;

  -- Same Start requirement as the Worker verifier. Checked before the End OTP so a refused
  -- request never reveals whether the supplied End OTP was correct.
  IF v_start_required AND (
       v_status IS DISTINCT FROM 'started'
       OR v_started_at IS NULL
       OR NOT EXISTS (SELECT 1 FROM public.booking_start_otps o
                       WHERE o.booking_id = p_booking_id AND o.verified_at IS NOT NULL
                         AND o.issued_for_worker_id = v_worker_id
                         AND o.verified_by_worker_id = v_worker_id)) THEN
    RETURN jsonb_build_object('success', false, 'code', 'START_OTP_REQUIRED',
      'error', 'Start OTP has not been verified for this booking');
  END IF;

  IF v_expected IS NULL OR length(trim(v_expected)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'OTP not generated for this booking');
  END IF;

  IF v_provided <> v_expected THEN
    RETURN jsonb_build_object('success', false, 'error', 'Incorrect OTP');
  END IF;

  -- Complete via OTP path so worker payout is generated as a normal completion.
  PERFORM set_config('app.admin_end_otp_verified', p_booking_id::text, true);
  UPDATE public.bookings
     SET status = 'completed',
         completion_source = 'otp',
         completed_by = 'worker',
         otp_verified_at = now(),
         completed_at = now(),
         updated_at = now()
   WHERE id = p_booking_id;
  PERFORM set_config('app.admin_end_otp_verified', '', true);

  RETURN jsonb_build_object('success', true);
END;
$function$;

-- 2. Separate emergency override. Recorded as Admin completion, never as Worker OTP completion.
CREATE FUNCTION public.admin_emergency_complete_booking(p_booking_id uuid, p_reason text, p_confirmation text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_admin uuid := auth.uid();
  v_reason text := btrim(coalesce(p_reason, ''));
  v_status text;
  v_worker_id uuid;
  v_start_required boolean;
  v_start_verified boolean;
  v_override_id uuid;
BEGIN
  IF v_admin IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_confirmation IS DISTINCT FROM 'EMERGENCY OVERRIDE' THEN
    RETURN jsonb_build_object('success', false, 'code', 'CONFIRMATION_REQUIRED',
      'error', 'Type EMERGENCY OVERRIDE to confirm');
  END IF;
  IF length(v_reason) < 10 THEN
    RETURN jsonb_build_object('success', false, 'code', 'REASON_REQUIRED',
      'error', 'A reason of at least 10 characters is required');
  END IF;

  SELECT status, worker_id, COALESCE(start_otp_required, false)
    INTO v_status, v_worker_id, v_start_required
  FROM public.bookings
  WHERE id = p_booking_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'Booking not found');
  END IF;
  IF v_status IN ('completed', 'cancelled') THEN
    RETURN jsonb_build_object('success', false, 'code', 'ALREADY_FINAL',
      'error', 'Booking is already ' || v_status);
  END IF;
  IF v_worker_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'Booking has no assigned worker');
  END IF;

  v_start_verified := EXISTS (SELECT 1 FROM public.booking_start_otps o
                               WHERE o.booking_id = p_booking_id AND o.verified_at IS NOT NULL
                                 AND o.issued_for_worker_id = v_worker_id
                                 AND o.verified_by_worker_id = v_worker_id);

  INSERT INTO public.admin_completion_overrides
    (booking_id, admin_user_id, worker_id, previous_status, start_otp_required, start_otp_verified, reason)
  VALUES (p_booking_id, v_admin, v_worker_id, v_status, v_start_required, v_start_verified, v_reason)
  RETURNING id INTO v_override_id;

  -- Same completion columns the previous manual Admin completion wrote. started_at and
  -- Start OTP records are deliberately left exactly as they are.
  PERFORM set_config('app.bsh_note', left('EMERGENCY ADMIN OVERRIDE: ' || v_reason, 500), true);
  UPDATE public.bookings
     SET status = 'completed',
         completed_at = now(),
         completed_by = 'admin',
         completion_source = 'admin',
         otp_verified_at = NULL,
         updated_at = now()
   WHERE id = p_booking_id;
  PERFORM set_config('app.bsh_note', '', true);

  RETURN jsonb_build_object('success', true, 'override_id', v_override_id, 'previous_status', v_status);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_emergency_complete_booking(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_emergency_complete_booking(uuid, text, text) TO authenticated;

-- 3. The old unreasoned manual completion is closed for signed-in Admins. Server callers are unchanged.
CREATE OR REPLACE FUNCTION public.admin_set_booking_status(p_booking_id uuid, p_new_status text, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (current_user IN ('service_role','postgres','supabase_admin') OR COALESCE(public.is_admin(), false)) THEN
    RAISE EXCEPTION 'forbidden: admin only' USING ERRCODE = '42501';
  END IF;
  IF p_new_status = 'completed' AND auth.uid() IS NOT NULL THEN
    RAISE EXCEPTION 'Admin completion without End OTP requires the emergency override with a reason'
      USING ERRCODE = '42501';
  END IF;
  PERFORM set_config('app.bsh_note', COALESCE(p_note, ''), true);
  IF p_new_status = 'assigned' THEN
    UPDATE public.bookings SET status = 'assigned', confirmed_at = now(), updated_at = now() WHERE id = p_booking_id;
  ELSIF p_new_status = 'completed' THEN
    UPDATE public.bookings SET status = 'completed', completed_at = now(), completed_by = 'admin', completion_source = 'admin', otp_verified_at = NULL, updated_at = now() WHERE id = p_booking_id;
  ELSIF p_new_status = 'cancelled' THEN
    UPDATE public.bookings SET status = 'cancelled', cancelled_at = COALESCE(cancelled_at, now()), cancel_source = 'admin', cancel_reason = COALESCE(NULLIF(p_note, ''), cancel_reason, 'cancelled_by_admin'), updated_at = now() WHERE id = p_booking_id;
  ELSE
    UPDATE public.bookings SET status = p_new_status, updated_at = now() WHERE id = p_booking_id;
  END IF;
  PERFORM set_config('app.bsh_note', '', true);
END;
$function$;

-- 4. Start guard: an Admin no longer skips the Start requirement on an OTP-sourced completion.
CREATE OR REPLACE FUNCTION public.start_otp_bookings_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_server boolean := auth.uid() IS NULL;
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.start_otp_required := COALESCE((SELECT enabled FROM public.start_otp_config), false);
    IF NEW.start_otp_required AND NEW.status IN ('started', 'completed') THEN
      RAISE EXCEPTION 'New bookings cannot be created as started or completed' USING ERRCODE = '23514';
    END IF;
    IF NEW.start_otp_required THEN NEW.started_at := NULL; END IF;
    RETURN NEW;
  END IF;

  IF NEW.start_otp_required IS DISTINCT FROM OLD.start_otp_required THEN
    IF OLD.start_otp_required AND NOT NEW.start_otp_required
       AND EXISTS (SELECT 1 FROM public.start_otp_releases r WHERE r.booking_id = OLD.id) THEN
      RETURN NEW;
    END IF;
    NEW.start_otp_required := OLD.start_otp_required;
  END IF;

  IF NOT OLD.start_otp_required THEN RETURN NEW; END IF;

  IF NEW.started_at IS DISTINCT FROM OLD.started_at
     AND NOT (NEW.status = 'started' AND OLD.status IS DISTINCT FROM 'started') THEN
    NEW.started_at := OLD.started_at;
  END IF;

  IF NEW.status = 'started' AND OLD.status IS DISTINCT FROM 'started' THEN
    IF NOT EXISTS (SELECT 1 FROM public.booking_start_otps o
                    WHERE o.booking_id = NEW.id AND o.verified_at IS NOT NULL
                      AND o.issued_for_worker_id = NEW.worker_id
                      AND o.verified_by_worker_id = NEW.worker_id) THEN
      RAISE EXCEPTION 'Start code required' USING ERRCODE = '23514';
    END IF;
    NEW.started_at := COALESCE(NEW.started_at, now());
  END IF;

  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    IF COALESCE(NEW.completion_source, '') = 'admin' THEN
      IF NOT (v_server OR public.is_admin()) THEN
        RAISE EXCEPTION 'Admin completion requires an admin' USING ERRCODE = '42501';
      END IF;
    ELSIF OLD.status IS DISTINCT FROM 'started' THEN
      RAISE EXCEPTION 'Booking must be started with the Start code first' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END $function$;

-- 5. Completion lock: a signed-in Admin can complete only through one of the two functions above.
CREATE OR REPLACE FUNCTION public.guard_booking_completion_lock()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_trusted boolean := public._is_trusted_completion_caller();
  v_admin   boolean := COALESCE(public.is_admin(), false);
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT v_trusted AND (
      NEW.status = 'completed'
      OR NEW.completion_source IS NOT NULL
      OR NEW.completed_by IS NOT NULL
      OR NEW.otp_verified_at IS NOT NULL
      OR NEW.completed_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Completed bookings and completion evidence require server verification'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF v_trusted THEN
    IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' AND v_admin
       AND COALESCE(
             NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
             NULLIF(current_setting('request.jwt.claim.role', true), ''), '') <> 'service_role' THEN
      IF COALESCE(NEW.completion_source, '') = 'admin' THEN
        IF NOT EXISTS (SELECT 1 FROM public.admin_completion_overrides o
                        WHERE o.booking_id = NEW.id AND o.admin_user_id = auth.uid()) THEN
          RAISE EXCEPTION 'Admin completion requires a recorded emergency override'
            USING ERRCODE = '42501';
        END IF;
      ELSIF COALESCE(current_setting('app.admin_end_otp_verified', true), '') <> NEW.id::text THEN
        RAISE EXCEPTION 'Admin OTP completion requires End OTP verification'
          USING ERRCODE = '42501';
      END IF;
      INSERT INTO public.booking_events (booking_id, type, meta)
      VALUES (NEW.id, 'admin_completion', jsonb_build_object(
        'admin_uid', auth.uid(),
        'completion_source', NEW.completion_source,
        'completed_by', NEW.completed_by,
        'from_status', OLD.status,
        'emergency_override', COALESCE(NEW.completion_source, '') = 'admin'));
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    RAISE EXCEPTION 'Booking can only be completed through End OTP verification'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.completion_source IS DISTINCT FROM OLD.completion_source
     OR NEW.completed_by    IS DISTINCT FROM OLD.completed_by
     OR NEW.otp_verified_at IS DISTINCT FROM OLD.otp_verified_at
     OR NEW.completed_at    IS DISTINCT FROM OLD.completed_at
     OR NEW.completion_otp  IS DISTINCT FROM OLD.completion_otp THEN
    RAISE EXCEPTION 'Completion fields are server-managed'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.status = 'completed' AND NEW.status IS DISTINCT FROM 'completed' THEN
    RAISE EXCEPTION 'Completed bookings cannot be re-opened' USING ERRCODE = '42501';
  END IF;

  IF OLD.status = 'completed'
     AND NEW.worker_collected_payment IS DISTINCT FROM OLD.worker_collected_payment THEN
    RAISE EXCEPTION 'Collected-payment evidence is server-managed after completion'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$function$;
COMMIT;
