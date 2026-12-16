-- Targeted rollback for PROPOSED STAGE B only.
-- Restores the captured legacy policies and anonymous SELECT grant. The Stage A
-- public reader, configuration values and authenticated grants remain unchanged.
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
COMMIT;
