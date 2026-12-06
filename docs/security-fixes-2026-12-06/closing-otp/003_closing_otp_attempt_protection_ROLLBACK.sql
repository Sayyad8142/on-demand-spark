-- ROLLBACK for 003_closing_otp_attempt_protection.sql — NOT EXECUTED.
-- Restore the previous complete-booking-with-otp source FIRST (it calls the function below).
-- Drops attempt counters and the attempt audit log; no booking or payout is changed.
BEGIN;
DROP FUNCTION IF EXISTS public.admin_reset_closing_otp_attempts(uuid, text);
DROP FUNCTION IF EXISTS public._closing_otp_verify_and_complete(uuid, uuid, text);
DROP TABLE IF EXISTS public.closing_otp_attempt_log;
DROP TABLE IF EXISTS public.closing_otp_attempts;
COMMIT;
