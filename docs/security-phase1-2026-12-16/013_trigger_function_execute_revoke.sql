-- Deployed 2026-12-16. Trigger functions cannot be called usefully over the API, and
-- PostgreSQL checks EXECUTE only when a trigger is created, never when it fires
-- (verified in an isolated PGlite fixture). Automatic behavior is unchanged.
BEGIN;
DO $guard$
DECLARE fn text; fns text[] := ARRAY['alert_system_cancel_unassigned_booking','block_auto_cancel_unassigned_booking','kick_waiting_on_worker_available','service_requests_after_update_audit','service_requests_before_insert','service_requests_before_update','set_booking_building_name'];
BEGIN
  FOREACH fn IN ARRAY fns LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname=fn AND p.pronargs=0 AND p.prorettype='trigger'::regtype) THEN
      RAISE EXCEPTION 'TRIGGER_FUNCTION_INVENTORY_CHANGED: %', fn;
    END IF;
    EXECUTE format('REVOKE EXECUTE ON FUNCTION public.%I() FROM PUBLIC, anon, authenticated', fn);
  END LOOP;
END
$guard$;
COMMIT;

-- ROLLBACK (restores the previous grants):
-- GRANT EXECUTE ON FUNCTION public.<name>() TO PUBLIC, anon, authenticated;  -- for each of the seven names above
