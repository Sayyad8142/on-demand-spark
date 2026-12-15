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
END $function$
