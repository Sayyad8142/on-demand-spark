-- Restore the captured baseline; no booking/table/policy changes.
BEGIN;
-- 001_get_my_active_booking.sql
-- Worker App start-up: one read answers "which worker am I" and "what is my active booking".
-- Additive only: creates ONE new read-only function. No table, policy, trigger, grant on a table,
-- or existing function is changed, so every installed Worker/User/Admin app keeps working unchanged.
--
-- Safety:
--  * SECURITY INVOKER: runs with the caller's own rights, so the existing row-level rules on
--    workers and bookings still decide what is visible. It cannot return anything the caller
--    could not already read directly.
--  * Identity comes only from the verified login (auth.uid()); there is NO parameter, so a caller
--    cannot name another worker, booking or status.
--  * Explicit column list = the Worker App's WORKER_BOOKING_COLUMNS. completion_otp is never returned.
--  * Signed-out callers are refused; only the "authenticated" role may execute it.
-- Rollback: 001_rollback.sql (drops the function; apps fall back to their previous two reads).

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

  SELECT to_jsonb(x) INTO v_booking FROM (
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
    ORDER BY b.created_at DESC
    LIMIT 1
  ) x;

  RETURN jsonb_build_object('v', 1, 'worker_id', v_worker, 'booking', v_booking);
END
$fn$;

REVOKE ALL ON FUNCTION public.get_my_active_booking() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_active_booking() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_active_booking() TO authenticated;

COMMENT ON FUNCTION public.get_my_active_booking() IS
  'Worker App start-up: caller''s own worker id and newest active booking in one read. Invoker rights, identity from auth.uid() only, never returns completion_otp.';

COMMIT;
