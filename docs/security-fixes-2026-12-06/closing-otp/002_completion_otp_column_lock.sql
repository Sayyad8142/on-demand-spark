-- WORKER-SECURITY-OTP-0612 / WM-LIVE-08 — STAGED, NOT APPLIED.
-- Hides bookings.completion_otp from every app login (anon, authenticated).
-- Postgres cannot revoke one column while a table-wide SELECT grant exists, so
-- the table grant is replaced by a grant on every OTHER column.
--
-- PREREQUISITE (blocking): User App and Admin Panel must no longer read
-- completion_otp directly or use select("*") / select() without a column list
-- on bookings as anon/authenticated — those requests would fail with
-- "permission denied". Service-role and SECURITY DEFINER code is unaffected.
-- Apply AFTER 001_completion_lock.sql.

BEGIN;

REVOKE SELECT ON public.bookings FROM anon, authenticated;

DO $$
DECLARE cols text;
BEGIN
  SELECT string_agg(quote_ident(attname), ', ' ORDER BY attnum) INTO cols
  FROM pg_attribute
  WHERE attrelid = 'public.bookings'::regclass AND attnum > 0
    AND NOT attisdropped AND attname <> 'completion_otp';
  EXECUTE format('GRANT SELECT (%s) ON public.bookings TO anon, authenticated', cols);
END $$;

-- Admin read path (replaces Admin Panel direct column reads).
CREATE OR REPLACE FUNCTION public.admin_get_booking_completion_otp(p_booking_id uuid)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE v text;
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  SELECT completion_otp INTO v FROM public.bookings WHERE id = p_booking_id;
  RETURN v;
END $$;

REVOKE ALL ON FUNCTION public.admin_get_booking_completion_otp(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_booking_completion_otp(uuid) TO authenticated;

-- Customer reveal stays on the existing SECURITY DEFINER RPC
-- submit_worker_rating_verified (rating-to-reveal), which is not changed.

COMMIT;

-- NOTE: a column added to bookings later is NOT readable by app logins until it
-- is granted explicitly: GRANT SELECT (new_col) ON public.bookings TO anon, authenticated;
-- Verify (expect false, false, true):
--   SELECT has_column_privilege('authenticated','public.bookings','completion_otp','SELECT'),
--          has_column_privilege('anon','public.bookings','completion_otp','SELECT'),
--          has_column_privilege('authenticated','public.bookings','status','SELECT');
