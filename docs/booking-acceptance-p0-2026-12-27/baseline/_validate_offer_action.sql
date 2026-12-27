CREATE OR REPLACE FUNCTION public._validate_offer_action(p_booking_id uuid, p_booking_request_id uuid, p_offer_generation integer, p_action text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_worker uuid := public.worker_id_for_login();
  v_req public.booking_requests;
  v_reason text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'not-authenticated'); END IF;
  IF v_worker IS NULL THEN RETURN jsonb_build_object('ok', false, 'error', 'worker-not-found'); END IF;
  IF p_booking_id IS NULL OR p_booking_request_id IS NULL OR p_offer_generation IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'offer-identity-required');
  END IF;
  PERFORM 1 FROM public.bookings WHERE id = p_booking_id FOR UPDATE;
  SELECT * INTO v_req FROM public.booking_requests WHERE id = p_booking_request_id FOR UPDATE;
  v_reason := CASE
    WHEN v_req.id IS NULL OR v_req.booking_id <> p_booking_id THEN 'request-not-found'
    WHEN v_req.worker_id <> v_worker THEN 'request-not-found'
    WHEN v_req.offer_generation <> p_offer_generation AND public.offer_generation_check_on() THEN 'stale-offer-generation'
    WHEN v_req.status NOT IN ('pending','sent','queued') THEN 'offer-closed'
    WHEN v_req.timeout_at IS NULL OR v_req.timeout_at <= clock_timestamp() THEN 'offer-expired'
    ELSE NULL END;
  IF v_reason IS NOT NULL THEN
    IF v_req.id IS NOT NULL AND v_req.worker_id = v_worker THEN
      INSERT INTO public.booking_events(booking_id, type, meta) VALUES (p_booking_id, 'stale_offer_action_refused',
        jsonb_build_object('action', p_action, 'reason', v_reason, 'booking_request_id', v_req.id,
          'sent_generation', p_offer_generation, 'current_generation', v_req.offer_generation, 'at', clock_timestamp()));
    END IF;
    RETURN jsonb_build_object('ok', false, 'error', v_reason, 'current_generation',
      CASE WHEN v_req.worker_id = v_worker THEN v_req.offer_generation END);
  END IF;
  RETURN jsonb_build_object('ok', true, 'worker_id', v_worker);
END $function$;
