REVOKE EXECUTE ON FUNCTION public.get_academy_lesson_quiz(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.submit_academy_lesson_quiz(uuid, jsonb) FROM PUBLIC, anon;