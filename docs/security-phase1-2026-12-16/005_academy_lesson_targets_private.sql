-- STAGED ONLY: academy lesson-target protection; not deployed.
-- No current User, Worker or Admin application reads this base table.
-- Preserve authenticated Administrator management and service-role access.
BEGIN;
DROP POLICY IF EXISTS "Workers view lesson targets" ON public.academy_lesson_targets;
REVOKE ALL ON TABLE public.academy_lesson_targets FROM PUBLIC, anon;
COMMIT;
