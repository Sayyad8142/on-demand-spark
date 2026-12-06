-- WORKER-SECURITY-OTP-0612 / WORKER-CLOSING-OTP-FINAL-FIX-0612
-- WM-LIVE-01 — STAGED, NOT APPLIED.
-- Shared database (Worker App + User App + Admin Panel). Apply only after Admin
-- verification and owner approval, in the order given in README.md.
--
-- Only trusted callers may create an already-completed booking, move a booking
-- into 'completed', touch completion evidence, re-open a completed booking, or
-- change collected-payment evidence after completion. Trusted = service_role,
-- database owner/maintenance roles, or is_admin(). This guard is independent of
-- the Start OTP master switch and of every client-supplied completion label.

CREATE OR REPLACE FUNCTION public._is_trusted_completion_caller()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    COALESCE(
      NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
      NULLIF(current_setting('request.jwt.claim.role', true), '')
    ) = 'service_role'
    OR (
      NULLIF(current_setting('request.jwt.claims', true), '') IS NULL
      AND NULLIF(current_setting('request.jwt.claim.role', true), '') IS NULL
      AND session_user IN ('postgres', 'supabase_admin')
    )
    OR COALESCE(public.is_admin(), false);
$$;

REVOKE ALL ON FUNCTION public._is_trusted_completion_caller() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.guard_booking_completion_lock()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_trusted boolean := public._is_trusted_completion_caller();
  v_admin   boolean := COALESCE(public.is_admin(), false);
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NOT v_trusted AND (
      NEW.status = 'completed'
      OR NEW.completion_source IS NOT NULL
      OR NEW.completed_by IS NOT NULL
      OR NEW.otp_verified_at IS NOT NULL
      OR NEW.completed_at IS NOT NULL
    ) THEN
      RAISE EXCEPTION 'Completed bookings and completion evidence require server verification'
        USING ERRCODE = '42501';
    END IF;
    -- completion_otp is deliberately not blocked on INSERT: the authoritative
    -- customer booking flow may need to generate it. Migration 002 hides it.
    RETURN NEW;
  END IF;

  IF v_trusted THEN
    IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' AND v_admin
       AND COALESCE(
             NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role',
             NULLIF(current_setting('request.jwt.claim.role', true), ''), '') <> 'service_role' THEN
      INSERT INTO public.booking_events (booking_id, type, meta)
      VALUES (NEW.id, 'admin_completion', jsonb_build_object(
        'admin_uid', auth.uid(),
        'completion_source', NEW.completion_source,
        'completed_by', NEW.completed_by,
        'from_status', OLD.status));
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status = 'completed' AND OLD.status IS DISTINCT FROM 'completed' THEN
    RAISE EXCEPTION 'Booking can only be completed through End OTP verification'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.completion_source IS DISTINCT FROM OLD.completion_source
     OR NEW.completed_by    IS DISTINCT FROM OLD.completed_by
     OR NEW.otp_verified_at IS DISTINCT FROM OLD.otp_verified_at
     OR NEW.completed_at    IS DISTINCT FROM OLD.completed_at
     OR NEW.completion_otp  IS DISTINCT FROM OLD.completion_otp THEN
    RAISE EXCEPTION 'Completion fields are server-managed'
      USING ERRCODE = '42501';
  END IF;

  IF OLD.status = 'completed' AND NEW.status IS DISTINCT FROM 'completed' THEN
    RAISE EXCEPTION 'Completed bookings cannot be re-opened' USING ERRCODE = '42501';
  END IF;

  -- Collection before completion remains available to the assigned worker.
  -- Once completed, only trusted server/Admin paths may correct this evidence;
  -- otherwise flipping it could fire the payout-on-collection trigger.
  IF OLD.status = 'completed'
     AND NEW.worker_collected_payment IS DISTINCT FROM OLD.worker_collected_payment THEN
    RAISE EXCEPTION 'Collected-payment evidence is server-managed after completion'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_booking_completion_lock() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS aaa1_guard_booking_completion_lock ON public.bookings;
CREATE TRIGGER aaa1_guard_booking_completion_lock
  BEFORE INSERT OR UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.guard_booking_completion_lock();

REVOKE EXECUTE ON FUNCTION public.update_booking_status(uuid, text) FROM PUBLIC, anon, authenticated;

-- Rollback: see 001_completion_lock_ROLLBACK.sql. It removes this trigger and
-- both functions without changing bookings, OTPs, payouts or audit history.
