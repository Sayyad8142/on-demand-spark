-- Targeted rollback for the PROPOSED flat-catalogue correction.
BEGIN;
DROP POLICY IF EXISTS "Public read flats" ON public.flats;
DROP POLICY IF EXISTS "public_read_flats" ON public.flats;
DROP POLICY IF EXISTS "admin_manage_flats" ON public.flats;
CREATE POLICY "Public read flats" ON public.flats FOR SELECT TO PUBLIC USING (true);
CREATE POLICY "public_read_flats" ON public.flats FOR SELECT TO PUBLIC USING (true);
CREATE POLICY "admin_manage_flats" ON public.flats FOR ALL TO PUBLIC
  USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.flats TO anon;
DROP FUNCTION IF EXISTS public.get_community_flats(uuid,uuid);
DROP FUNCTION IF EXISTS public.get_my_flat_size();
COMMIT;
