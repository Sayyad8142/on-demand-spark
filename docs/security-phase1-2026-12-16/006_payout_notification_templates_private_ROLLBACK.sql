-- Targeted rollback for the payout-notification-template permission correction.
-- Restores only the captured signed-in read policy; no rows, functions or grants are changed.
BEGIN;
DROP POLICY IF EXISTS "Admins read payout notification templates" ON public.payout_notification_templates;
CREATE POLICY "Signed-in read payout notification templates"
  ON public.payout_notification_templates
  FOR SELECT TO authenticated
  USING (true);
COMMIT;
