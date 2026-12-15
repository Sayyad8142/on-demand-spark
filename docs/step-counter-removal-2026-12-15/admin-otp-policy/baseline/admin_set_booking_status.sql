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
$function$
