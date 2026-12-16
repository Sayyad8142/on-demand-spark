-- Targeted rollback for the PROPOSED app-config correction.
BEGIN;
DROP POLICY IF EXISTS "Public can read app_config" ON public.app_config;
DROP POLICY IF EXISTS "app_config_authenticated_read" ON public.app_config;
DROP POLICY IF EXISTS "app_config_admin_read" ON public.app_config;
DROP POLICY IF EXISTS "app_config_admin_update" ON public.app_config;
CREATE POLICY "Public can read app_config" ON public.app_config FOR SELECT TO PUBLIC USING (true);
CREATE POLICY "app_config_authenticated_read" ON public.app_config FOR SELECT TO authenticated USING (true);
CREATE POLICY "app_config_admin_update" ON public.app_config FOR UPDATE TO PUBLIC
  USING (public.is_admin()) WITH CHECK (public.is_admin());
GRANT SELECT ON TABLE public.app_config TO anon;
DROP FUNCTION IF EXISTS public.get_public_app_config();
COMMIT;
