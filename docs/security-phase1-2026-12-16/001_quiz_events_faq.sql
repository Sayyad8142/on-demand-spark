-- STAGED ONLY: Phase 1 quiz, ingestion metadata and FAQ protections.
-- Requires separate owner approval before production execution.
BEGIN;

-- Learners must use the safe delivery/submission RPCs below. Admin authors retain
-- their existing is_admin() management policy and authenticated table grants.
DROP POLICY IF EXISTS "Workers view quiz questions" ON public.academy_quiz_questions;
DROP POLICY IF EXISTS "Workers insert own progress" ON public.academy_worker_progress;
DROP POLICY IF EXISTS "Workers update own progress" ON public.academy_worker_progress;

REVOKE ALL ON TABLE public.academy_quiz_questions FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.academy_quiz_questions TO authenticated;
GRANT ALL ON TABLE public.academy_quiz_questions TO service_role;
REVOKE ALL ON TABLE public.academy_worker_progress FROM anon;
GRANT ALL ON TABLE public.academy_worker_progress TO service_role;

-- Operational ingestion metadata is Admin/server-only, not public content.
DROP POLICY IF EXISTS events_ingestion_public_read ON public.events_ingestion;
CREATE POLICY events_ingestion_admin_read ON public.events_ingestion
  FOR SELECT TO authenticated USING (public.is_admin());
REVOKE ALL ON TABLE public.events_ingestion FROM anon, authenticated;
GRANT SELECT ON TABLE public.events_ingestion TO authenticated;
GRANT ALL ON TABLE public.events_ingestion TO service_role;

-- Remove the overlapping unrestricted policy; faqs_public_read remains active-only.
DROP POLICY IF EXISTS public_read_faqs ON public.faqs;
REVOKE ALL ON TABLE public.faqs FROM anon, authenticated;
GRANT SELECT ON TABLE public.faqs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.faqs TO authenticated;
GRANT ALL ON TABLE public.faqs TO service_role;

CREATE OR REPLACE FUNCTION public.get_academy_lesson_quiz(p_lesson_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'pg_catalog,public'
AS $function$
DECLARE
  v_worker_id uuid;
  v_lesson_status public.academy_status;
  v_questions jsonb;
BEGIN
  v_worker_id := NULLIF(public.current_worker_id(), '')::uuid;
  IF v_worker_id IS NULL THEN
    RAISE EXCEPTION 'WORKER_REQUIRED' USING ERRCODE = '42501';
  END IF;

  SELECT status INTO v_lesson_status FROM public.academy_lessons WHERE id = p_lesson_id;
  IF NOT FOUND OR v_lesson_status <> 'active'::public.academy_status THEN
    RAISE EXCEPTION 'LESSON_UNAVAILABLE' USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_agg(
    jsonb_build_object(
      'question_id', q.id,
      'question_text', q.question_text,
      'question_image_url', q.question_image_url,
      'option_a_image_url', q.option_a_image_url,
      'option_b_image_url', q.option_b_image_url,
      'display_order', q.display_order
    ) ORDER BY q.display_order, q.id
  ) INTO v_questions
  FROM public.academy_quiz_questions q
  WHERE q.lesson_id = p_lesson_id;

  IF v_questions IS NULL THEN
    RAISE EXCEPTION 'QUIZ_UNAVAILABLE' USING ERRCODE = '42501';
  END IF;

  -- Deliberately no correct_option or voice_explanation_url before submission.
  RETURN jsonb_build_object('lesson_id', p_lesson_id, 'questions', v_questions);
END;
$function$;

CREATE OR REPLACE FUNCTION public.submit_academy_lesson_quiz(
  p_lesson_id uuid,
  p_answers jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path TO 'pg_catalog,public'
AS $function$
DECLARE
  v_worker_id uuid;
  v_lesson_status public.academy_status;
  v_total integer;
  v_correct integer;
  v_score numeric;
  v_results jsonb;
BEGIN
  v_worker_id := NULLIF(public.current_worker_id(), '')::uuid;
  IF v_worker_id IS NULL THEN
    RAISE EXCEPTION 'WORKER_REQUIRED' USING ERRCODE = '42501';
  END IF;

  SELECT status INTO v_lesson_status FROM public.academy_lessons WHERE id = p_lesson_id;
  IF NOT FOUND OR v_lesson_status <> 'active'::public.academy_status THEN
    RAISE EXCEPTION 'LESSON_UNAVAILABLE' USING ERRCODE = '42501';
  END IF;

  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' THEN
    RAISE EXCEPTION 'INVALID_ANSWERS' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) INTO v_total FROM public.academy_quiz_questions WHERE lesson_id = p_lesson_id;
  IF v_total = 0 THEN
    RAISE EXCEPTION 'QUIZ_UNAVAILABLE' USING ERRCODE = '42501';
  END IF;

  IF (SELECT count(*) FROM jsonb_object_keys(p_answers)) <> v_total OR EXISTS (
    SELECT 1
    FROM jsonb_object_keys(p_answers) AS submitted(question_id)
    LEFT JOIN public.academy_quiz_questions q
      ON q.lesson_id = p_lesson_id AND q.id::text = submitted.question_id
    WHERE q.id IS NULL
  ) OR EXISTS (
    SELECT 1 FROM jsonb_each_text(p_answers) AS answer(question_id, selected_option)
    WHERE answer.selected_option IS NULL OR answer.selected_option NOT IN ('A', 'B')
  ) THEN
    RAISE EXCEPTION 'INVALID_ANSWERS' USING ERRCODE = '22023';
  END IF;

  SELECT count(*) FILTER (WHERE q.correct_option = p_answers->>(q.id::text))
  INTO v_correct
  FROM public.academy_quiz_questions q
  WHERE q.lesson_id = p_lesson_id;

  v_score := round((100.0 * v_correct / v_total)::numeric, 2);

  INSERT INTO public.academy_worker_progress (
    worker_id, lesson_id, status, quiz_score, started_at, completed_at, last_activity_at
  ) VALUES (
    v_worker_id, p_lesson_id, 'completed'::public.academy_progress_status,
    v_score, now(), now(), now()
  )
  ON CONFLICT (worker_id, lesson_id) DO UPDATE SET
    status = EXCLUDED.status,
    quiz_score = EXCLUDED.quiz_score,
    completed_at = EXCLUDED.completed_at,
    last_activity_at = EXCLUDED.last_activity_at,
    updated_at = now();

  SELECT jsonb_agg(
    jsonb_build_object(
      'question_id', q.id,
      'selected_option', p_answers->>(q.id::text),
      'correct_option', q.correct_option,
      'is_correct', q.correct_option = p_answers->>(q.id::text),
      'voice_explanation_url', q.voice_explanation_url
    ) ORDER BY q.display_order, q.id
  ) INTO v_results
  FROM public.academy_quiz_questions q
  WHERE q.lesson_id = p_lesson_id;

  -- Answers/explanations become visible only after the server scores and saves.
  RETURN jsonb_build_object(
    'lesson_id', p_lesson_id,
    'score', v_score,
    'correct_count', v_correct,
    'question_count', v_total,
    'results', v_results
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.get_academy_lesson_quiz(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_academy_lesson_quiz(uuid,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_academy_lesson_quiz(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_academy_lesson_quiz(uuid,jsonb) TO authenticated, service_role;

COMMIT;
