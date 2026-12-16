-- PROPOSED STAGE B ONLY — NOT DEPLOYED.
-- Run only after updated User Apps and oldest supported installed apps pass
-- startup, registration, booking-admission and update/maintenance smoke tests.
BEGIN;

DO $guard$
BEGIN
  IF to_regprocedure('public.get_public_app_config()') IS NULL THEN
    RAISE EXCEPTION 'CONFIG_STAGE_A_REQUIRED';
  END IF;
  IF to_regclass('admin_private.app_operational_config') IS NOT NULL THEN
    RAISE EXCEPTION 'CONFLICTING_ADMIN_CONFIG_PACKAGE';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='app_config'
    GROUP BY table_name
    HAVING count(*) = 33
  ) THEN
    RAISE EXCEPTION 'APP_CONFIG_COLUMNS_CHANGED';
  END IF;
END
$guard$;

DROP POLICY IF EXISTS "Public can read app_config" ON public.app_config;
DROP POLICY IF EXISTS "app_config_authenticated_read" ON public.app_config;
DROP POLICY IF EXISTS "app_config_admin_read" ON public.app_config;
CREATE POLICY "app_config_admin_read" ON public.app_config
  FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "app_config_admin_update" ON public.app_config;
CREATE POLICY "app_config_admin_update" ON public.app_config
  FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Remove anonymous table reads only. Existing authenticated insert/update
-- privileges and the separate Admin insert policy remain unchanged.
REVOKE SELECT ON TABLE public.app_config FROM PUBLIC, anon;

COMMIT;
