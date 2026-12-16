BEGIN;
DROP POLICY IF EXISTS "Workers view quiz questions" ON public.academy_quiz_questions;
DROP POLICY IF EXISTS "Workers insert own progress" ON public.academy_worker_progress;
DROP POLICY IF EXISTS "Workers update own progress" ON public.academy_worker_progress;
REVOKE ALL ON TABLE public.academy_quiz_questions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.academy_worker_progress FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.academy_quiz_questions TO authenticated;
GRANT SELECT ON TABLE public.academy_worker_progress TO authenticated;
GRANT ALL ON TABLE public.academy_quiz_questions TO service_role;
GRANT ALL ON TABLE public.academy_worker_progress TO service_role;
CREATE OR REPLACE FUNCTION public.get_academy_lesson_quiz(p_lesson_id uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_worker_id uuid;
BEGIN
  v_worker_id := public.current_worker_id();
  IF v_worker_id IS NULL THEN RAISE EXCEPTION 'WORKER_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.academy_lessons l WHERE l.id = p_lesson_id AND l.is_active = true) THEN
    RAISE EXCEPTION 'LESSON_UNAVAILABLE';
  END IF;
  RETURN jsonb_build_object('lesson_id', p_lesson_id, 'questions', COALESCE((
    SELECT jsonb_agg(jsonb_build_object('id', q.id, 'question_text', q.question_text, 'display_order', q.display_order) ORDER BY q.display_order)
    FROM public.academy_quiz_questions q WHERE q.lesson_id = p_lesson_id
  ), '[]'::jsonb));
END;
$$;
REVOKE ALL ON FUNCTION public.get_academy_lesson_quiz(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_academy_lesson_quiz(uuid) TO authenticated, service_role;
CREATE OR REPLACE FUNCTION public.submit_academy_lesson_quiz(p_lesson_id uuid, p_answers jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_worker_id uuid; v_total integer; v_correct integer; v_score numeric(5,2); v_passed boolean;
BEGIN
  v_worker_id := public.current_worker_id();
  IF v_worker_id IS NULL THEN RAISE EXCEPTION 'WORKER_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.academy_lessons l WHERE l.id = p_lesson_id AND l.is_active = true) THEN
    RAISE EXCEPTION 'LESSON_UNAVAILABLE';
  END IF;
  IF p_answers IS NULL OR jsonb_typeof(p_answers) <> 'object' THEN RAISE EXCEPTION 'INVALID_ANSWERS'; END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_object_keys(p_answers) k
    LEFT JOIN public.academy_quiz_questions q ON q.lesson_id = p_lesson_id AND q.id::text = k
    WHERE q.id IS NULL
  ) OR EXISTS (
    SELECT 1 FROM public.academy_quiz_questions q WHERE q.lesson_id = p_lesson_id
      AND NOT (p_answers ? q.id::text)
  ) OR EXISTS (
    SELECT 1 FROM jsonb_each(p_answers) a
    WHERE jsonb_typeof(a.value) <> 'string' OR a.value #>> '{}' NOT IN ('A', 'B')
  ) THEN RAISE EXCEPTION 'INVALID_ANSWERS'; END IF;
  SELECT count(*), count(*) FILTER (WHERE p_answers->>q.id::text = q.correct_option)
    INTO v_total, v_correct FROM public.academy_quiz_questions q WHERE q.lesson_id = p_lesson_id;
  IF v_total = 0 THEN RAISE EXCEPTION 'QUIZ_UNAVAILABLE'; END IF;
  v_score := round((v_correct::numeric / v_total::numeric) * 100, 2);
  v_passed := v_score >= 70;
  INSERT INTO public.academy_worker_progress (worker_id, lesson_id, quiz_score, quiz_passed, completed_at)
  VALUES (v_worker_id, p_lesson_id, v_score, v_passed, CASE WHEN v_passed THEN now() ELSE NULL END)
  ON CONFLICT (worker_id, lesson_id) DO UPDATE SET
    quiz_score = EXCLUDED.quiz_score, quiz_passed = EXCLUDED.quiz_passed,
    completed_at = CASE WHEN EXCLUDED.quiz_passed THEN now() ELSE public.academy_worker_progress.completed_at END,
    updated_at = now();
  RETURN jsonb_build_object('lesson_id', p_lesson_id, 'score', v_score, 'passed', v_passed,
    'answers', (SELECT jsonb_object_agg(q.id, jsonb_build_object('correct_option', q.correct_option, 'voice_explanation_url', q.voice_explanation_url))
      FROM public.academy_quiz_questions q WHERE q.lesson_id = p_lesson_id));
END;
$$;
REVOKE ALL ON FUNCTION public.submit_academy_lesson_quiz(uuid, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_academy_lesson_quiz(uuid, jsonb) TO authenticated, service_role;
COMMIT;