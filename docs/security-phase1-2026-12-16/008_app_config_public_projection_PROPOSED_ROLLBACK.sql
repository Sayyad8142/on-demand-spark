-- Targeted rollback for PROPOSED STAGE A only.
-- Run only while legacy table reads remain available, or after Stage B rollback.
BEGIN;
DROP FUNCTION IF EXISTS public.get_public_app_config();
COMMIT;
