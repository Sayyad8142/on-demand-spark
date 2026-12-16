BEGIN;
DROP POLICY IF EXISTS admin_write_faqs ON public.faqs;
DROP POLICY IF EXISTS public_read_faqs ON public.faqs;
COMMIT;