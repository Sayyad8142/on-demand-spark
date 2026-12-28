-- READ ONLY: catalog checks, not installation approval. No worker bank values returned.
SELECT has_column_privilege('anon','public.workers','bank_account_number','SELECT') AS anon_full_account_read,
       has_column_privilege('authenticated','public.workers','bank_account_number','SELECT') AS authenticated_full_account_read,
       to_regnamespace('bank_privacy') IS NOT NULL AS encrypted_master_installed,
       to_regnamespace('onboarding_private') IS NOT NULL AS onboarding_installed;
SELECT p.oid::regprocedure::text AS signature,md5(pg_get_functiondef(p.oid)) AS fingerprint,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE p.prokind='f' AND n.nspname NOT IN ('pg_catalog','information_schema')
  AND pg_get_functiondef(p.oid) ILIKE '%bank_account_number%' ORDER BY 1;
SELECT jobid,active FROM cron.job WHERE jobid IN(16,17,26,37,38,48) ORDER BY jobid;
-- On an installed isolated rehearsal only, verify private onboarding controls, RPD settings,
-- fresh backup/recovery evidence, complete egress containment and signed manifest separately.
-- Never infer GO from a masked UI or encrypted new candidates.
