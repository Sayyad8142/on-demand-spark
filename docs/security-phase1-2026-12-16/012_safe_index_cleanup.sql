-- Exact duplicate ordinary indexes and four unindexed foreign keys verified live.
-- No constraint-backed unique index, query, policy, or business rule is changed.
BEGIN;

DO $guard$
DECLARE
  required_index text;
  required_indexes text[] := ARRAY[
    'idx_booking_assignments_worker','idx_booking_assignments_worker_id',
    'idx_booking_assignments_booking','idx_booking_assignments_booking_id',
    'idx_booking_requests_booking_status_timeout','idx_booking_requests_status_timeout',
    'bookings_status_idx','idx_bookings_status','bookings_worker_idx','idx_bookings_worker_id',
    'idx_bookings_worker_id_status','idx_bookings_worker_status',
    'idx_buildings_community','idx_buildings_community_id',
    'idx_flats_community','idx_flats_community_id',
    'idx_flats_building','idx_flats_building_id',
    'idx_worker_ratings_worker','idx_worker_ratings_worker_id',
    'idx_worker_status_history_worker_changed','idx_worker_status_history_worker_time',
    'idx_workers_name','workers_name_trgm','idx_workers_phone','workers_phone_idx',
    'idx_workers_community','workers_community_idx','idx_workers_is_available','workers_status_idx'
  ];
  new_index text;
  new_indexes text[] := ARRAY[
    'vm_order_items_order_id_idx','vm_order_items_product_id_idx',
    'worker_payout_attempt_outcomes_attempt_id_idx','worker_payout_provider_checks_attempt_id_idx'
  ];
BEGIN
  FOREACH required_index IN ARRAY required_indexes LOOP
    IF to_regclass('public.' || quote_ident(required_index)) IS NULL THEN
      RAISE EXCEPTION 'INDEX_INVENTORY_CHANGED: missing %', required_index;
    END IF;
  END LOOP;
  FOREACH new_index IN ARRAY new_indexes LOOP
    IF to_regclass('public.' || quote_ident(new_index)) IS NOT NULL THEN
      RAISE EXCEPTION 'INDEX_ALREADY_EXISTS: %', new_index;
    END IF;
  END LOOP;
END
$guard$;

CREATE INDEX vm_order_items_order_id_idx ON public.vm_order_items (order_id);
CREATE INDEX vm_order_items_product_id_idx ON public.vm_order_items (product_id);
CREATE INDEX worker_payout_attempt_outcomes_attempt_id_idx ON public.worker_payout_attempt_outcomes (attempt_id);
CREATE INDEX worker_payout_provider_checks_attempt_id_idx ON public.worker_payout_provider_checks (attempt_id);

DROP INDEX public.idx_booking_assignments_worker_id;
DROP INDEX public.idx_booking_assignments_booking_id;
DROP INDEX public.idx_booking_requests_status_timeout;
DROP INDEX public.idx_bookings_status;
DROP INDEX public.idx_bookings_worker_id;
DROP INDEX public.idx_bookings_worker_status;
DROP INDEX public.idx_buildings_community_id;
DROP INDEX public.idx_flats_community_id;
DROP INDEX public.idx_flats_building_id;
DROP INDEX public.idx_worker_ratings_worker_id;
DROP INDEX public.idx_worker_status_history_worker_time;
DROP INDEX public.workers_name_trgm;
DROP INDEX public.workers_phone_idx;
DROP INDEX public.workers_community_idx;
DROP INDEX public.workers_status_idx;

COMMIT;
