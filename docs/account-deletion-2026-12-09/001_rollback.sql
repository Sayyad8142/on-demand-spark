-- STAGED ROLLBACK FOR ADMIN REVIEW ONLY. NOT APPLIED.
BEGIN;
DROP FUNCTION IF EXISTS public.admin_review_worker_account_deletion(uuid, text, text);
DROP FUNCTION IF EXISTS public.get_my_worker_account_deletion_status();
DROP FUNCTION IF EXISTS public.request_worker_account_deletion();
DROP FUNCTION IF EXISTS public._my_worker_id_for_deletion();
DROP TABLE IF EXISTS public.worker_account_deletion_requests;
COMMIT;
