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
