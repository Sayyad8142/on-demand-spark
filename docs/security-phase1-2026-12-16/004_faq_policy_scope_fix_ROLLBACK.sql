-- Targeted rollback for the staged FAQ compatibility change.
BEGIN;
DROP POLICY IF EXISTS admin_write_faqs ON public.faqs;
CREATE POLICY admin_write_faqs ON public.faqs
  FOR ALL TO PUBLIC USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS public_read_faqs ON public.faqs;
CREATE POLICY public_read_faqs ON public.faqs
  FOR SELECT TO PUBLIC USING (true);
COMMIT;
