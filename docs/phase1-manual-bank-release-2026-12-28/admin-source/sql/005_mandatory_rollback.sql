-- Containment, not deletion or bank reversal. No provider/financial policy changes.
BEGIN;
UPDATE onboarding_private.controls SET enabled=false WHERE id=true;
UPDATE rpd_private.settings SET enabled=false,bank_apply_enabled=false WHERE id=true;
REVOKE ALL ON FUNCTION public.rpd_onboarding_prepare(uuid,text),public.rpd_onboarding_save_manual(uuid,uuid,jsonb),
 public.rpd_onboarding_confirm_manual(uuid,uuid),public.rpd_onboarding_complete(uuid,text[],text,uuid,jsonb),
 public.rpd_onboarding_complete_manual(uuid,text[],text,uuid,jsonb) FROM service_role;
COMMIT;
-- Retain inactive-draft guard, required-bank insert guard, private candidates and audit.
-- Keep signed webhook + authenticated RPD status reconciliation for claimed/unknown sessions.
-- Never restore whole financial data or reopen a burned verification creation claim.