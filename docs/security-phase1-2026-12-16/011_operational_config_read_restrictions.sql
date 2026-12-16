-- Permission-only corrections. No prices, OTP rules, dispatch values or configuration rows change.
BEGIN;

DO $guard$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='surge_pricing_rules'
      AND policyname='surge_read_authenticated' AND cmd='SELECT'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='dispatch_config'
      AND policyname='dispatch_config_authenticated_read' AND cmd='SELECT'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='start_otp_config'
      AND policyname='Signed-in users can read start code settings' AND cmd='SELECT'
  ) THEN
    RAISE EXCEPTION 'OPERATIONAL_CONFIG_POLICY_INVENTORY_CHANGED';
  END IF;
END
$guard$;

DROP POLICY surge_read_authenticated ON public.surge_pricing_rules;
DROP POLICY dispatch_config_authenticated_read ON public.dispatch_config;
DROP POLICY "Signed-in users can read start code settings" ON public.start_otp_config;

CREATE POLICY start_otp_config_admin_all ON public.start_otp_config
  FOR ALL TO authenticated
  USING ((SELECT public.is_admin()))
  WITH CHECK ((SELECT public.is_admin()));

COMMIT;
