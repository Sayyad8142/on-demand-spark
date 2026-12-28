-- STAGED ONLY. No data writes, provider calls, policy activation or production installation.
BEGIN;
DO $$BEGIN
 IF current_setting('didi.approved_isolated_staging',true) IS DISTINCT FROM 'mandatory-bank-v1'
 THEN RAISE EXCEPTION 'isolated_staging_approval_required';END IF;
END$$;
CREATE OR REPLACE FUNCTION public.rpd_onboarding_verification_capability(p_actor uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT public.rpd_onboarding_authorize(p_actor)
 AND (SELECT count(*) FROM rpd_private.sessions WHERE actor_id=p_actor AND creation_burned_at IS NOT NULL)
     < coalesce((SELECT creation_limit FROM onboarding_private.controls WHERE id=true),0)
 AND coalesce((SELECT enabled AND bank_apply_enabled FROM rpd_private.settings WHERE id=true),false)
 AND NOT public.worker_provider_operation_allowed('cashfree','register')
 AND NOT public.worker_provider_operation_allowed('razorpayx','register')
 AND EXISTS(SELECT 1 FROM onboarding_private.drafts d
  JOIN public.workers w ON w.id=d.worker_id
  JOIN auth.users u ON u.id=d.actor_id
  WHERE d.actor_id=p_actor AND d.state='draft' AND w.user_id=p_actor::text
   AND w.deleted_at IS NULL AND w.is_active=false AND w.is_available=false AND w.payout_ready=false
   AND w.approval_status='pending_approval' AND u.phone_confirmed_at IS NOT NULL
   AND '+'||regexp_replace(u.phone,'[^0-9]','','g')=d.phone AND w.phone=d.phone
   AND d.phone ~ '^\+91[6-9][0-9]{9}$')
$$;
REVOKE ALL ON FUNCTION public.rpd_onboarding_verification_capability(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rpd_onboarding_verification_capability(uuid) TO service_role;
COMMIT;
