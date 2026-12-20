-- Isolation rollback: stop new access, preserve all obligations, attempts, documents and journal.
BEGIN;
REVOKE ALL ON FUNCTION public.get_my_smart_payout_contract(bigint,uuid,integer,text) FROM authenticated,anon;
REVOKE ALL ON FUNCTION smart_payout.worker_v2(bigint,uuid,integer,text),smart_payout.isolated_claim(uuid) FROM authenticated,service_role;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA smart_payout FROM PUBLIC,authenticated,anon,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA smart_payout FROM authenticated,anon,service_role;
-- No deletes, drops, reseeding or changes to public workers/payout claims/schedulers.
COMMIT;
