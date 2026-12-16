-- Emergency targeted rollback only; restores the pre-Phase-1 exposure.
-- This does not alter quiz content or historical progress rows.
BEGIN;

DROP POLICY IF EXISTS "Workers view quiz questions" ON public.academy_quiz_questions;
CREATE POLICY "Workers view quiz questions" ON public.academy_quiz_questions FOR SELECT TO PUBLIC USING (true);
DROP POLICY IF EXISTS "Workers insert own progress" ON public.academy_worker_progress;
CREATE POLICY "Workers insert own progress" ON public.academy_worker_progress
  FOR INSERT TO authenticated WITH CHECK ((worker_id)::text = public.current_worker_id());
DROP POLICY IF EXISTS "Workers update own progress" ON public.academy_worker_progress;
CREATE POLICY "Workers update own progress" ON public.academy_worker_progress
  FOR UPDATE TO authenticated USING ((worker_id)::text = public.current_worker_id());
GRANT ALL ON TABLE public.academy_quiz_questions, public.academy_worker_progress TO anon, authenticated;

DROP POLICY IF EXISTS events_ingestion_admin_read ON public.events_ingestion;
CREATE POLICY events_ingestion_public_read ON public.events_ingestion FOR SELECT TO anon, authenticated USING (true);
GRANT ALL ON TABLE public.events_ingestion TO anon, authenticated;

CREATE POLICY public_read_faqs ON public.faqs FOR SELECT TO PUBLIC USING (true);
GRANT ALL ON TABLE public.faqs TO anon, authenticated;

DROP FUNCTION IF EXISTS public.get_academy_lesson_quiz(uuid);
DROP FUNCTION IF EXISTS public.submit_academy_lesson_quiz(uuid,jsonb);
COMMIT;
