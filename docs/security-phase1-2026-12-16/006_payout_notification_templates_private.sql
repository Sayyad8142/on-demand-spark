-- DEPLOYED 16 December 2026: ordinary signed-in users no longer read payout templates; do not rerun as a new correction.
-- Administrator read access and service-role management/notification rendering are preserved.
-- No template rows, notification functions, grants, payout processing or delivery logic are changed.
BEGIN;
DROP POLICY IF EXISTS "Signed-in read payout notification templates" ON public.payout_notification_templates;
CREATE POLICY "Admins read payout notification templates"
  ON public.payout_notification_templates
  FOR SELECT TO authenticated
  USING (public.is_admin());
COMMIT;
