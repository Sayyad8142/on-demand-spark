CREATE OR REPLACE FUNCTION public.try_accept_booking_v2(p_booking_id uuid, p_booking_request_id uuid, p_offer_generation integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v jsonb; r jsonb;
BEGIN
  v := public._validate_offer_action(p_booking_id, p_booking_request_id, p_offer_generation, 'accept');
  IF NOT (v->>'ok')::boolean THEN
    RETURN jsonb_build_object('success', false, 'accepted', false, 'stale', true, 'error', v->>'error',
      'message', v->>'error', 'booking_request_id', p_booking_request_id, 'current_generation', v->'current_generation');
  END IF;
  r := public.accept_booking_authoritative(p_booking_id, NULL);
  RETURN r || jsonb_build_object('booking_request_id', p_booking_request_id, 'offer_generation', p_offer_generation, 'contract', 'offer-v2');
END $function$;
