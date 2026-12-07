-- STAGED ONLY: verified recoverable database backup and live definition drift check required. No financial data changes.
CREATE OR REPLACE FUNCTION public.imps_prepare_send(_payout_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE s payout_programme_settings; p worker_payouts; beneficiary text; fee int; gst int; paise bigint; in_flight bigint; mode text;
BEGIN
  IF NOT public._payout_trusted_caller() THEN RAISE EXCEPTION 'forbidden'; END IF;
  SELECT * INTO p FROM worker_payouts WHERE id=_payout_id;
  SELECT * INTO s FROM payout_programme_settings WHERE id=1;
  IF now()<s.cutoff_at OR p.id IS NULL OR s.cutoff_at IS NULL
     OR public._cashfree_booking_window(p,s.cutoff_at)<>'fresh' OR public._cashfree_in_period(
    p,greatest(s.cutoff_at,timestamptz '2026-12-03 20:51:59+00')) IS DISTINCT FROM true
    THEN RETURN jsonb_build_object('ok',false,'reason','ineligible_period_or_earning'); END IF;
  IF p.status NOT IN ('created','prepared','retry_scheduled')
    THEN RETURN jsonb_build_object('ok',false,'reason','status_'||p.status); END IF;
  IF public._cashfree_needs_transfer_review(p.worker_id,p.id)
    THEN RETURN jsonb_build_object('ok',false,'reason','unresolved_transfer_review'); END IF;
  IF p.payout_method='upi' OR public._cashfree_bank_eligible(p.worker_id) IS DISTINCT FROM true THEN
    RETURN jsonb_build_object('ok',false,'reason','beneficiary_not_ready');
  END IF;
  IF s.cashfree_transfer_method IS DISTINCT FROM 'neft' THEN RETURN jsonb_build_object('ok',false,'reason','transfer_method_unavailable'); END IF;
  mode:='neft';
  IF EXISTS (
    SELECT 1 FROM payout_holds h JOIN worker_payout_items i ON i.earning_id=h.earning_id AND i.active
    WHERE i.payout_id=p.id AND h.released_at IS NULL
      AND h.reason NOT IN ('beneficiary_not_ready','provider_disabled','insufficient_balance')
  ) THEN RETURN jsonb_build_object('ok',false,'reason','on_hold'); END IF;
  IF s.cashfree_imps_enabled IS DISTINCT FROM true
    THEN RETURN jsonb_build_object('ok',false,'reason','provider_disabled'); END IF;
  paise := round(p.payout_amount*100);
  IF paise NOT BETWEEN s.min_transfer_paise AND s.max_transfer_paise
    THEN RETURN jsonb_build_object('ok',false,'reason','amount_outside_imps_range'); END IF;
  fee := s.imps_fee_paise;
  gst := round(fee*s.gst_bps/10000.0);
  SELECT cashfree_beneficiary_id INTO beneficiary FROM workers WHERE id=p.worker_id;
  SELECT coalesce(sum(round(q.payout_amount*100)+fee+gst),0)::bigint INTO in_flight
    FROM worker_payouts q WHERE q.provider='cashfree' AND q.status IN ('initiating','processing');
  RETURN jsonb_build_object('ok',true,'worker_id',p.worker_id,'beneficiary_id',beneficiary,
    'amount_paise',paise,'fee_paise',fee,'gst_paise',gst,'company_expense_paise',paise+fee+gst,
    'in_flight_paise',in_flight,'payout_type',p.payout_type,'transfer_mode',mode);
END $function$;
