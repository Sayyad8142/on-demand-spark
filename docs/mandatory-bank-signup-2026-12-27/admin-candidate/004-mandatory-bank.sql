-- NOT INSTALLED. Additive Admin candidate for a private isolated target only.
-- Requires Admin 003_onboarding, provider-operation controls OFF, no real keys or dispatch.
BEGIN;
DO $$ BEGIN
 IF current_setting('didi.approved_isolated_staging',true) IS DISTINCT FROM 'mandatory-bank-v1' THEN RAISE EXCEPTION 'isolated_staging_required';END IF;
END $$;
CREATE OR REPLACE FUNCTION public.rpd_validate_onboarding_bank(p_bank jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_bank IS NULL OR jsonb_typeof(p_bank)<>'object' THEN RAISE EXCEPTION 'bank_details_required';END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p_bank) k WHERE k NOT IN ('holder','account','confirmation','ifsc','bankName')) THEN RAISE EXCEPTION 'invalid_bank';END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['holder','account','confirmation','ifsc','bankName']) k WHERE jsonb_typeof(p_bank->k) IS DISTINCT FROM 'string') THEN RAISE EXCEPTION 'invalid_bank';END IF;
 IF length(btrim(p_bank->>'holder')) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'account_holder_required';END IF;
 IF (p_bank->>'account') !~ '^[0-9]{9,18}$' THEN RAISE EXCEPTION 'invalid_account';END IF;
 IF (p_bank->>'confirmation') IS DISTINCT FROM (p_bank->>'account') THEN RAISE EXCEPTION 'account_mismatch';END IF;
 IF upper(btrim(p_bank->>'ifsc')) !~ '^[A-Z]{4}0[A-Z0-9]{6}$' THEN RAISE EXCEPTION 'invalid_ifsc';END IF;
 IF length(btrim(p_bank->>'bankName')) NOT BETWEEN 2 AND 60 THEN RAISE EXCEPTION 'bank_name_required';END IF;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.rpd_validate_onboarding_bank(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rpd_validate_onboarding_bank(jsonb) TO service_role;
CREATE OR REPLACE FUNCTION public.rpd_onboarding_complete(p_actor uuid,p_services text[],p_community text,p_session uuid DEFAULT NULL,p_bank jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_phone text; d onboarding_private.drafts; w public.workers; s rpd_private.sessions; result jsonb;BEGIN
 v_phone:=onboarding_private.phone(p_actor);
 IF p_services IS NULL OR cardinality(p_services) NOT BETWEEN 1 AND 20 OR EXISTS(SELECT 1 FROM unnest(p_services)x WHERE x IS NULL OR btrim(x)='' OR length(x)>100 OR lower(x)='cook') THEN RAISE EXCEPTION 'service_required';END IF;
 IF length(btrim(coalesce(p_community,''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'community_required';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('worker_signup:'||v_phone,0));
 SELECT * INTO STRICT d FROM onboarding_private.drafts WHERE actor_id=p_actor AND drafts.phone=v_phone FOR UPDATE;
 IF d.state='completed' THEN RETURN jsonb_build_object('ok',true,'worker_id',d.worker_id,'onboarding_state','completed','approval_status','pending_approval','replayed',true);END IF;
 -- Match existing rpd_apply order: session -> canonical worker advisory lock -> worker row.
 IF p_session IS NOT NULL THEN
  SELECT * INTO STRICT s FROM rpd_private.sessions WHERE id=p_session AND actor_id=p_actor AND worker_id=d.worker_id FOR UPDATE;
  IF s.state<>'confirmed' OR s.confirmed_at IS NULL THEN RAISE EXCEPTION 'approval_required';END IF;
 ELSE
  PERFORM public.rpd_validate_onboarding_bank(p_bank);
 END IF;
 PERFORM pg_advisory_xact_lock(hashtext('hybrid_worker:'||d.worker_id::text));
 SELECT * INTO STRICT w FROM public.workers WHERE id=d.worker_id AND user_id=p_actor::text AND deleted_at IS NULL FOR UPDATE;
 IF w.phone<>v_phone THEN RAISE EXCEPTION 'identity_changed';END IF;
 IF EXISTS(SELECT 1 FROM public.workers WHERE id<>w.id AND (workers.phone=v_phone OR user_id=p_actor::text)) THEN RAISE EXCEPTION 'duplicate_worker';END IF;
 -- Installation dependency must suppress the existing bank-change registration side effect.
 IF public.worker_provider_operation_allowed('cashfree','register') OR public.worker_provider_operation_allowed('razorpayx','register') THEN RAISE EXCEPTION 'registration_controls_must_be_off';END IF;
 UPDATE onboarding_private.drafts SET state='completed',completed_at=now(),updated_at=now() WHERE actor_id=p_actor;
 UPDATE public.workers SET service_types=p_services,community=btrim(p_community),communities=ARRAY[btrim(p_community)],is_active=false,is_available=false,approval_status='pending_approval' WHERE id=w.id;
 IF p_session IS NOT NULL THEN result:=public.rpd_apply(p_actor,p_session,p_bank);
 ELSE
  -- Canonical bank columns only. Installation requires BOTH registration providers OFF.
  -- Never create a beneficiary or payout; matching values are not bank verification.
  UPDATE public.workers SET account_holder_name=btrim(p_bank->>'holder'),bank_account_number=p_bank->>'account',
   ifsc_code=upper(btrim(p_bank->>'ifsc')),bank_name=btrim(p_bank->>'bankName') WHERE id=w.id;
 END IF;
 RETURN jsonb_build_object('ok',true,'worker_id',w.id,'onboarding_state','completed','approval_status','pending_approval','bank_details_provided',true,'verification',result);
END $$;

REVOKE ALL ON FUNCTION public.rpd_onboarding_complete(uuid,text[],text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rpd_onboarding_complete(uuid,text[],text,uuid,jsonb) TO service_role;
COMMIT;
