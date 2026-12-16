-- Diagnostic-only policy correction. No booking/worker/value writes.
BEGIN;
ALTER POLICY authenticated_insert_own_diagnostics ON public.worker_missed_booking_diagnostics
 WITH CHECK (
   worker_id IN (SELECT w.id FROM public.workers w WHERE w.user_id=auth.uid()::text AND w.deleted_at IS NULL)
   AND (user_id IS NULL OR user_id=auth.uid()::text)
   AND ((booking_id IS NULL AND booking_request_id IS NULL) OR EXISTS (
     SELECT 1 FROM public.booking_requests r WHERE r.worker_id=worker_missed_booking_diagnostics.worker_id
     AND (worker_missed_booking_diagnostics.booking_id IS NULL OR r.booking_id=worker_missed_booking_diagnostics.booking_id)
     AND (worker_missed_booking_diagnostics.booking_request_id IS NULL OR r.id=worker_missed_booking_diagnostics.booking_request_id)
   ))
 );
ALTER POLICY workers_read_own_diagnostics ON public.worker_missed_booking_diagnostics
 USING (worker_id IN (SELECT w.id FROM public.workers w WHERE w.user_id=auth.uid()::text AND w.deleted_at IS NULL));
COMMIT;
