BEGIN;
ALTER POLICY authenticated_insert_own_diagnostics ON public.worker_missed_booking_diagnostics WITH CHECK (
 worker_id IN (SELECT workers.id FROM public.workers WHERE workers.user_id=auth.uid()::text) OR user_id=auth.uid()::text);
ALTER POLICY workers_read_own_diagnostics ON public.worker_missed_booking_diagnostics USING (
 worker_id IN (SELECT workers.id FROM public.workers WHERE workers.user_id=auth.uid()::text) OR user_id=auth.uid()::text);
COMMIT;
