BEGIN;
DROP POLICY IF EXISTS public_read_faqs ON public.faqs;
CREATE POLICY public_read_faqs ON public.faqs FOR SELECT TO PUBLIC USING (true);
COMMIT;
