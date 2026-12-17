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
