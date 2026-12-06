-- ROLLBACK for 002_completion_otp_column_lock.sql — NOT EXECUTED.
-- Restores the previous table-wide SELECT grant (re-exposes completion_otp).
BEGIN;
GRANT SELECT ON public.bookings TO anon, authenticated;
DROP FUNCTION IF EXISTS public.admin_get_booking_completion_otp(uuid);
COMMIT;
