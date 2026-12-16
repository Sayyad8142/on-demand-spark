-- READ-ONLY post-change verification; no content rows are returned.
SELECT tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies
WHERE schemaname = 'public'
  AND tablename IN ('academy_quiz_questions', 'academy_worker_progress', 'events_ingestion', 'faqs')
ORDER BY tablename, policyname;

SELECT p.proname, pg_get_function_identity_arguments(p.oid) AS args,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute,
  has_function_privilege('service_role', p.oid, 'EXECUTE') AS service_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public'
  AND p.proname IN ('get_academy_lesson_quiz', 'submit_academy_lesson_quiz')
ORDER BY p.proname;

SELECT id, public FROM storage.buckets WHERE id = 'worker-upi-qr';
SELECT policyname, roles, cmd, qual FROM pg_policies
WHERE schemaname = 'storage' AND tablename = 'objects'
  AND (qual ILIKE '%worker-upi-qr%' OR with_check ILIKE '%worker-upi-qr%')
ORDER BY policyname;
SELECT count(*) AS preserved_qr_objects FROM storage.objects WHERE bucket_id = 'worker-upi-qr';
