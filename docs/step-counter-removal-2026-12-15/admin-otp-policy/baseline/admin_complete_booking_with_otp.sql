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
$function$
