-- Restore the exact prior index inventory without changing any rows.
BEGIN;

CREATE INDEX IF NOT EXISTS idx_booking_assignments_worker_id ON public.booking_assignments USING btree (worker_id);
CREATE INDEX IF NOT EXISTS idx_booking_assignments_booking_id ON public.booking_assignments USING btree (booking_id);
CREATE INDEX IF NOT EXISTS idx_booking_requests_status_timeout ON public.booking_requests USING btree (booking_id, status, timeout_at);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON public.bookings USING btree (status);
CREATE INDEX IF NOT EXISTS idx_bookings_worker_id ON public.bookings USING btree (worker_id);
CREATE INDEX IF NOT EXISTS idx_bookings_worker_status ON public.bookings USING btree (worker_id, status);
CREATE INDEX IF NOT EXISTS idx_buildings_community_id ON public.buildings USING btree (community_id);
CREATE INDEX IF NOT EXISTS idx_flats_community_id ON public.flats USING btree (community_id);
CREATE INDEX IF NOT EXISTS idx_flats_building_id ON public.flats USING btree (building_id);
CREATE INDEX IF NOT EXISTS idx_worker_ratings_worker_id ON public.worker_ratings USING btree (worker_id);
CREATE INDEX IF NOT EXISTS idx_worker_status_history_worker_time ON public.worker_status_history USING btree (worker_id, changed_at DESC);
CREATE INDEX IF NOT EXISTS workers_name_trgm ON public.workers USING gin (full_name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS workers_phone_idx ON public.workers USING btree (phone);
CREATE INDEX IF NOT EXISTS workers_community_idx ON public.workers USING btree (community);
CREATE INDEX IF NOT EXISTS workers_status_idx ON public.workers USING btree (is_available);

DROP INDEX IF EXISTS public.vm_order_items_order_id_idx;
DROP INDEX IF EXISTS public.vm_order_items_product_id_idx;
DROP INDEX IF EXISTS public.worker_payout_attempt_outcomes_attempt_id_idx;
DROP INDEX IF EXISTS public.worker_payout_provider_checks_attempt_id_idx;

COMMIT;
