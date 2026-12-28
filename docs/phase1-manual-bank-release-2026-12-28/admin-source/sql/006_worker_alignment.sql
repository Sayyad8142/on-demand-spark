-- Prepared only. Apply after 001,003,004 and verified provider-operation containment.
-- No enablement, historical bank writes, scheduler changes or financial changes.
BEGIN;
CREATE FUNCTION public.rpd_onboarding_verification_capability(p_actor uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.rpd_onboarding_authorize(p_actor)
 AND coalesce((SELECT enabled AND bank_apply_enabled FROM rpd_private.settings WHERE id),false)
 AND NOT public.worker_provider_operation_allowed('cashfree','register')
 AND NOT public.worker_provider_operation_allowed('razorpayx','register')
 AND (SELECT count(*) FROM rpd_private.sessions WHERE actor_id=p_actor AND creation_burned_at IS NOT NULL)<1
 AND NOT EXISTS(SELECT 1 FROM rpd_private.sessions WHERE actor_id=p_actor AND closed_at IS NULL)
 AND EXISTS(SELECT 1 FROM onboarding_private.drafts d
 JOIN public.workers w ON w.id=d.worker_id JOIN auth.users u ON u.id=d.actor_id
 WHERE d.actor_id=p_actor AND d.state='draft' AND w.user_id=p_actor::text
 AND w.deleted_at IS NULL AND NOT w.is_active AND NOT w.is_available AND NOT w.payout_ready
 AND w.approval_status='pending_approval' AND u.phone_confirmed_at IS NOT NULL
 AND '+'||regexp_replace(u.phone,'[^0-9]','','g')=d.phone AND w.phone=d.phone
 AND d.phone ~ '^\+91[6-9][0-9]{9}$')
$$;
REVOKE ALL ON FUNCTION public.rpd_onboarding_verification_capability(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rpd_onboarding_verification_capability(uuid) TO service_role;
CREATE FUNCTION onboarding_private.final_inactive_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$BEGIN
 IF EXISTS(SELECT 1 FROM onboarding_private.drafts WHERE worker_id=NEW.id)
 AND NEW.approval_status='pending_approval' THEN
  NEW.is_active:=false;NEW.is_available:=false;NEW.payout_ready:=false;
  IF NOT coalesce(NEW.bank_details_verified,false) THEN
   NEW.bank_verification_status:='pending';NEW.bank_verified_at:=NULL;
  END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION onboarding_private.final_inactive_guard() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER zzzzz_onboarding_pending_inactive BEFORE INSERT OR UPDATE ON public.workers
FOR EACH ROW EXECUTE FUNCTION onboarding_private.final_inactive_guard();
COMMIT;