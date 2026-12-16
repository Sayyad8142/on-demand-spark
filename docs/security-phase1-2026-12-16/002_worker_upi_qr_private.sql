-- STAGED ONLY: preserve every object while removing public QR enumeration/read.
-- Coordinate Admin and User App signed-image reads before production execution.
BEGIN;

-- At verification there were no stored QR URLs. Stop rather than break a newly
-- added legacy reference while this coordinated change is waiting for approval.
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM public.workers WHERE upi_qr_url IS NOT NULL) THEN
    RAISE EXCEPTION 'QR_COMPATIBILITY_REVIEW_REQUIRED: a worker upi_qr_url now exists';
  END IF;
END;
$guard$;

UPDATE storage.buckets SET public = false WHERE id = 'worker-upi-qr';
DROP POLICY IF EXISTS worker_upi_qr_public_read ON storage.objects;

-- Existing owner-folder SELECT/INSERT/UPDATE/DELETE policies remain untouched.
CREATE POLICY worker_upi_qr_admin_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'worker-upi-qr' AND public.is_admin());

COMMIT;
