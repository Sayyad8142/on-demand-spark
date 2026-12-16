-- Targeted rollback for PROPOSED STAGE A only.
-- Run only while the legacy public table policies are still present, or after
-- the Stage B rollback has restored them. No table policy or grant is changed.
BEGIN;
DROP FUNCTION IF EXISTS public.get_community_flats(uuid,uuid);
COMMIT;
