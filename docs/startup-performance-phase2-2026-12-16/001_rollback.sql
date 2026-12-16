-- 001_rollback.sql — removes the start-up read added by 001.
-- Safe at any time: Worker App builds that use it fall back to their previous two reads automatically.
DROP FUNCTION IF EXISTS public.get_my_active_booking();
