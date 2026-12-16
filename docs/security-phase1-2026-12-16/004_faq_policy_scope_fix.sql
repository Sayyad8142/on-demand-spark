-- STAGED ONLY: corrected FAQ compatibility change; not deployed.
-- Requires fresh owner approval after the 2026-12-16 FAQ rollback.
-- faqs_admin_all already preserves authenticated Admin management. Removing the
-- redundant PUBLIC Admin policy prevents anon from needing EXECUTE on is_admin().
BEGIN;
DROP POLICY IF EXISTS admin_write_faqs ON public.faqs;
DROP POLICY IF EXISTS public_read_faqs ON public.faqs;
COMMIT;
