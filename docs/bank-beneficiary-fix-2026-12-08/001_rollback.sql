-- Restores the live definitions captured read-only on 2026-12-08 (see live_definitions_2026-12-08.sql).
BEGIN;
DROP FUNCTION IF EXISTS public.request_shared_bank_verification(boolean);
\i live_definitions_2026-12-08.sql
-- Request rows are kept for audit; drop only with owner approval:
-- DROP TABLE public.shared_bank_verification_requests;
COMMIT;
