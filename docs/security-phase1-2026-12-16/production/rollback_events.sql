BEGIN;
DROP POLICY IF EXISTS events_ingestion_public_read ON public.events_ingestion;
CREATE POLICY events_ingestion_public_read ON public.events_ingestion FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Admins read ingestion events" ON public.events_ingestion;
REVOKE ALL ON TABLE public.events_ingestion FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE, REFERENCES, TRIGGER ON TABLE public.events_ingestion TO anon, authenticated;
GRANT ALL ON TABLE public.events_ingestion TO service_role;
COMMIT;
