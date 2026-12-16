BEGIN;
DROP POLICY IF EXISTS events_ingestion_public_read ON public.events_ingestion;
DROP POLICY IF EXISTS "Admins read ingestion events" ON public.events_ingestion;
CREATE POLICY "Admins read ingestion events" ON public.events_ingestion FOR SELECT TO authenticated USING ((SELECT public.is_admin()));
REVOKE ALL ON TABLE public.events_ingestion FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.events_ingestion TO authenticated;
GRANT ALL ON TABLE public.events_ingestion TO service_role;
COMMIT;