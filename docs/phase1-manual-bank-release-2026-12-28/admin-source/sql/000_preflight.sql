-- READ ONLY: review results before separately approving 001. Any drift requires a new rehearsal.
SELECT to_regclass('public.workers') IS NOT NULL AS worker_master_exists,
 to_regprocedure('public.has_role(uuid,public.app_role)') IS NOT NULL AS role_check_exists,
 to_regprocedure('public._cashfree_needs_transfer_review(uuid,uuid)') IS NOT NULL AS transfer_guard_exists,
 to_regnamespace('rpd_private') IS NULL AS new_install;
SELECT p.proname,md5(pg_get_functiondef(p.oid)) AS installed_fingerprint FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('reset_beneficiary_state_on_bank_change','guard_worker_bank_client_write','payout_v2_attempt_guard','_cashfree_needs_transfer_review');
-- Expected: d58ab0e0a6ad55fc5e7c524b7690ccf3, c96786cd365d7c9f57aa28741fb4b86d,
-- 2db01bdbd16ff860228024123c5bfd4b, 7b6141b20bc3ba6a4f14d632f2033b11 respectively.
SELECT tgname,pg_get_triggerdef(oid) FROM pg_trigger WHERE tgrelid='public.workers'::regclass AND NOT tgisinternal;
