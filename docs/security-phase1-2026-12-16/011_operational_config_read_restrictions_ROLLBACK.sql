-- Restore only the three captured read policies; remove the added Start OTP Admin policy.
BEGIN;
DROP POLICY IF EXISTS start_otp_config_admin_all ON public.start_otp_config;
CREATE POLICY surge_read_authenticated ON public.surge_pricing_rules
  FOR SELECT TO public USING (auth.uid() IS NOT NULL);
CREATE POLICY dispatch_config_authenticated_read ON public.dispatch_config
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Signed-in users can read start code settings" ON public.start_otp_config
  FOR SELECT TO authenticated USING (true);
COMMIT;
