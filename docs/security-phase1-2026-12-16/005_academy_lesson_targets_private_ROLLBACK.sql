-- Targeted rollback for the staged academy lesson-target protection.
BEGIN;
DROP POLICY IF EXISTS "Workers view lesson targets" ON public.academy_lesson_targets;
CREATE POLICY "Workers view lesson targets" ON public.academy_lesson_targets
  FOR SELECT TO PUBLIC USING (true);
GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER
  ON TABLE public.academy_lesson_targets TO anon;
COMMIT;
