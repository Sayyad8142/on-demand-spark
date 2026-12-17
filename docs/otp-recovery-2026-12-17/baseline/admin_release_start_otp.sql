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
