-- Emergency targeted rollback only; restores public legacy QR access.
BEGIN;
DROP POLICY IF EXISTS worker_upi_qr_admin_read ON storage.objects;
CREATE POLICY worker_upi_qr_public_read ON storage.objects
  FOR SELECT TO PUBLIC USING (bucket_id = 'worker-upi-qr');
UPDATE storage.buckets SET public = true WHERE id = 'worker-upi-qr';
COMMIT;
