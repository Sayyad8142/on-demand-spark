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
$function$
