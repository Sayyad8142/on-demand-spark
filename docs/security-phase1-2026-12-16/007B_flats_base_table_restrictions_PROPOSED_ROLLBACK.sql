-- Targeted rollback for PROPOSED STAGE B only.
-- Restores the captured legacy policies and anonymous SELECT grant. The Stage A
-- public reader remains available; no rows or authenticated grants are changed.
BEGIN;
DROP POLICY IF EXISTS "Public read flats" ON public.flats;
DROP POLICY IF EXISTS "public_read_flats" ON public.flats;
DROP POLICY IF EXISTS "admin_manage_flats" ON public.flats;
CREATE POLICY "Public read flats" ON public.flats FOR SELECT TO PUBLIC USING (true);
CREATE POLICY "public_read_flats" ON public.flats FOR SELECT TO PUBLIC USING (true);
CREATE POLICY "admin_manage_flats" ON public.flats FOR ALL TO PUBLIC
  USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT ON TABLE public.flats TO anon;
COMMIT;
