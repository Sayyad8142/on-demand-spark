-- STAGED ONLY: requires explicit production execution approval.
BEGIN;
DO $guard$ BEGIN
  IF md5(pg_get_functiondef('public.get_my_active_booking()'::regprocedure)) <> '5572a311264d801fdb9bc8f6fe559c6c' THEN
    RAISE EXCEPTION 'Active booking baseline changed; re-audit before execution';
  END IF;
END $guard$;
CREATE OR REPLACE FUNCTION public.get_my_active_booking()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $fn$
DECLARE
  v_uid uuid := auth.uid();
  v_worker uuid;
  v_booking jsonb;
  v_candidates jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;

  SELECT w.id INTO v_worker FROM public.workers w WHERE w.user_id = v_uid::text LIMIT 1;
  IF v_worker IS NULL THEN
    -- Legacy rows where the worker id equals the login id (same fallback the app already uses).
    SELECT w.id INTO v_worker FROM public.workers w WHERE w.id = v_uid LIMIT 1;
  END IF;
  IF v_worker IS NULL THEN
    RETURN jsonb_build_object('v', 1, 'worker_id', NULL, 'booking', NULL);
  END IF;

  SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY
    CASE WHEN x.status IN ('started','in_progress') THEN 0 WHEN x.status IN ('accepted','on_the_way') THEN 1 ELSE 2 END,
    x.created_at DESC NULLS LAST, x.id ASC), '[]'::jsonb) INTO v_candidates FROM (
    SELECT
      b.accepted_at, b.assigned_at, b.assigned_by_admin, b.assignment_method, b.assignment_reason, b.auto_complete_after_minutes,
      b.auto_complete_at, b.base_price_inr, b.bathroom_count, b.booking_type, b.building_name, b.can_cancel_until,
      b.cancel_fault_party, b.cancel_reason, b.cancel_reason_code, b.cancel_source, b.cancelled_at, b.community,
      b.completed_at, b.completed_by, b.completed_count_at_booking, b.completion_source, b.confirmed_at, b.cook_cuisine_pref,
      b.cook_gender_pref, b.created_at, b.cust_name, b.cust_phone, b.discount_inr, b.discount_reason,
      b.dish_intensity, b.dish_intensity_extra_inr, b.dispatch_anomaly, b.dispatch_anomaly_at, b.dispatch_attempts, b.dispatch_expires_at,
      b.dispatch_lock_until, b.dispatch_started_at, b.dispatch_status, b.family_count, b.flat_no, b.flat_size,
      b.food_pref, b.glass_partition_fee, b.has_glass_partition, b.id, b.is_demo, b.last_dispatch_at,
      b.loyalty_surcharge_inr, b.loyalty_surge_amount, b.loyalty_tier_id, b.maid_tasks, b.manual_assignment_reason, b.manual_assignment_required,
      b.manual_assignment_required_at, b.notes, b.on_the_way_at, b.otp_verified_at, b.paid_confirmed_at, b.paid_confirmed_by_user,
      b.pay_enabled_at, b.payment_method, b.payment_status, b.payout_amount, b.start_otp_required, b.prealert_sent,
      b.preferred_worker_id, b.previous_booking_id, b.price_inr, b.razorpay_order_id, b.razorpay_payment_id, b.razorpay_signature,
      b.reach_confirmed_at, b.reach_confirmed_by, b.reach_status, b.scheduled_date, b.scheduled_time, b.service_type,
      b.slot_surge_amount, b.slot_surge_time, b.started_at, b.status, b.surcharge_amount, b.surcharge_reason,
      b.updated_at, b.user_id, b.user_marked_paid_at, b.user_payment_utr, b.user_reminder_sent, b.waiting_busy_worker_count,
      b.waiting_started_at, b.waiting_until, b.worker_collected_at, b.worker_collected_payment, b.worker_collection_method, b.worker_id,
      b.worker_name, b.worker_phone, b.worker_photo_url, b.worker_rejected_count, b.worker_upi
    FROM public.bookings b
    WHERE b.worker_id = v_worker
      AND b.status IN ('assigned', 'accepted', 'on_the_way', 'started', 'in_progress')

  ) x;

  -- Legacy booking field remains usable by installed clients. Same rounded 10-minute
  -- Home display boundary, interpreted in business IST; no dispatch/OTP decision.
  SELECT value INTO v_booking FROM jsonb_array_elements(v_candidates) WITH ORDINALITY c(value, n)
  WHERE value->>'status' <> 'assigned'
    OR value->>'scheduled_date' IS NULL OR value->>'scheduled_time' IS NULL
    OR floor(extract(epoch FROM (
      ((value->>'scheduled_date')::date + (value->>'scheduled_time')::time)
      - (statement_timestamp() AT TIME ZONE 'Asia/Kolkata'))) / 60 + 0.5) <= 10
  ORDER BY n LIMIT 1;
  RETURN jsonb_build_object('v', 1, 'worker_id', v_worker, 'booking', v_booking,
    'selection_version', 2, 'candidates', v_candidates);

END
$fn$;

REVOKE ALL ON FUNCTION public.get_my_active_booking() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_active_booking() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_active_booking() TO authenticated;

COMMENT ON FUNCTION public.get_my_active_booking() IS
  'Worker App start-up: caller''s own worker id and priority-ranked safe active candidates in one read. Invoker rights, identity from auth.uid() only, never returns completion_otp.';

COMMIT;
