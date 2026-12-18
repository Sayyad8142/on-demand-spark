CREATE OR REPLACE FUNCTION public._create_worker_payout_core(p_booking_id uuid, p_note text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  b bookings;
  v_pct numeric; v_fee integer; v_service integer; v_tip integer; v_method text; v_pid uuid;
BEGIN
  -- Same lock key as start/confirm tip and credit_wallet_on_cancel => serialised.
  PERFORM pg_advisory_xact_lock(hashtext(p_booking_id::text));

  SELECT * INTO b FROM bookings WHERE id = p_booking_id;
  IF b.id IS NULL OR b.status <> 'completed' OR b.worker_id IS NULL OR b.price_inr IS NULL THEN RETURN; END IF;
  IF EXISTS (SELECT 1 FROM worker_payouts WHERE booking_id = b.id) THEN RETURN; END IF;
  IF NOT (COALESCE(b.payment_status,'pending') IN ('paid','captured','settled','wallet_paid','partial_wallet')
          OR COALESCE(b.worker_collected_payment,false)) THEN
    -- Explicit, auditable state: confirmed tip waits for the booking's payment; picked up by the
    -- ONE normal payout when payment is collected, or refunded once on cancellation.
    UPDATE booking_tips SET payout_status='awaiting_booking_payment', updated_at=now()
    WHERE booking_id = b.id AND amount_inr > 0 AND refund_status='none' AND payout_status='unpaid';
    RETURN;
  END IF;

  SELECT COALESCE(platform_fee_percent,0) INTO v_pct FROM communities WHERE LOWER(value)=LOWER(b.community) LIMIT 1;
  v_pct := COALESCE(v_pct,0);
  v_fee := FLOOR(b.price_inr * (v_pct/100.0));
  v_service := b.price_inr - v_fee;

  SELECT COALESCE(amount_inr,0) INTO v_tip FROM booking_tips
  WHERE booking_id = b.id AND refund_status = 'none' FOR UPDATE;
  v_tip := COALESCE(v_tip,0);

  IF v_service + v_tip <= 0 THEN RETURN; END IF;

  SELECT COALESCE(preferred_payout_method,'upi') INTO v_method FROM workers WHERE id = b.worker_id;

  INSERT INTO worker_payouts (booking_id, worker_id, gross_amount, platform_fee, service_earning_inr,
    tip_amount, payout_amount, status, payout_method, created_at, idempotency_key, currency)
  VALUES (b.id, b.worker_id, b.price_inr, v_fee, v_service, v_tip, v_service + v_tip, 'created',
    COALESCE(v_method,'upi'), now(), 'payout_' || b.id::text, 'INR')
  ON CONFLICT (booking_id) DO NOTHING
  RETURNING id INTO v_pid;

  IF v_pid IS NOT NULL THEN
    IF v_tip > 0 THEN
      UPDATE booking_tips SET payout_status='included_in_payout', payout_id=v_pid, updated_at=now()
      WHERE booking_id = b.id;
    END IF;
    INSERT INTO worker_payout_events (payout_id, from_status, to_status, notes)
    VALUES (v_pid, NULL, 'created', p_note || CASE WHEN v_tip>0 THEN ' (incl. tip ₹'||v_tip||')' ELSE '' END);
  END IF;
END $function$;
