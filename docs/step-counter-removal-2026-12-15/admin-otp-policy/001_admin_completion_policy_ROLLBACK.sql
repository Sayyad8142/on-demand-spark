-- ROLLBACK for 001_admin_completion_policy.sql. Restores the four previous function bodies exactly.
-- The override audit table and its rows are deliberately preserved (historical records).
BEGIN;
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
  v_provided text := lpad(trim(coalesce(p_otp,'')), 4, '0');
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT status, worker_id, completion_otp
    INTO v_status, v_worker_id, v_expected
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

  IF v_expected IS NULL OR length(trim(v_expected)) = 0 THEN
    RETURN jsonb_build_object('success', false, 'error', 'OTP not generated for this booking');
  END IF;

  IF v_provided <> v_expected THEN
    RETURN jsonb_build_object('success', false, 'error', 'Incorrect OTP');
  END IF;

  -- Complete via OTP path so worker payout is generated as a normal completion.
  UPDATE public.bookings
     SET status = 'completed',
         completion_source = 'otp',
         completed_by = 'worker',
         otp_verified_at = now(),
         completed_at = now(),
         updated_at = now()
   WHERE id = p_booking_id;

  RETURN jsonb_build_object('success', true);
END;
$function$;
CREATE OR REPLACE FUNCTION public.admin_set_booking_status(p_booking_id uuid, p_new_status text, p_note text DEFAULT NULL::text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT (current_user IN ('service_role','postgres','supabase_admin') OR COALESCE(public.is_admin(), false)) THEN
    RAISE EXCEPTION 'forbidden: admin only' USING ERRCODE = '42501';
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
    ELSIF OLD.status IS DISTINCT FROM 'started' AND NOT public.is_admin() THEN
      RAISE EXCEPTION 'Booking must be started with the Start code first' USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END $function$;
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
      INSERT INTO public.booking_events (booking_id, type, meta)
      VALUES (NEW.id, 'admin_completion', jsonb_build_object(
        'admin_uid', auth.uid(),
        'completion_source', NEW.completion_source,
        'completed_by', NEW.completed_by,
        'from_status', OLD.status));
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
DROP FUNCTION IF EXISTS public.admin_emergency_complete_booking(uuid, text, text);
COMMIT;
