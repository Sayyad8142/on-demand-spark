-- Containment first. Do not reopen creation, reverse bank association or re-enable dispatch.
BEGIN;
UPDATE onboarding_private.controls SET enabled=false WHERE id;
UPDATE rpd_private.settings SET enabled=false,bank_apply_enabled=false WHERE id;
REVOKE ALL ON FUNCTION public.rpd_onboarding_verification_capability(uuid) FROM service_role;
COMMIT;
-- Then run 005_mandatory_rollback.sql. Retain final inactive guard for unfinished/pending applicants.
-- Restore set_worker_payout_ready from the private pinned hosted original only after containment.
-- Restore original Edge function bundles/configuration, with new onboarding/creation OFF.
-- Preserve signed webhook/status reconciliation, candidates, history and original financial records.