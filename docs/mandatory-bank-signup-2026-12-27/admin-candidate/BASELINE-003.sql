-- ISOLATED STAGING ONLY. Requires existing RPD sessions and Cashfree registration suppression.
BEGIN;
CREATE SCHEMA onboarding_private;
REVOKE ALL ON SCHEMA onboarding_private FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE onboarding_private.drafts(
 actor_id uuid PRIMARY KEY, worker_id uuid NOT NULL UNIQUE, phone text NOT NULL UNIQUE,
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','completed')),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),completed_at timestamptz
);
ALTER TABLE onboarding_private.drafts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON onboarding_private.drafts FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION onboarding_private.phone(p_actor uuid) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE value text;BEGIN
 SELECT '+'||regexp_replace(u.phone,'[^0-9]','','g') INTO value FROM auth.users u WHERE u.id=p_actor AND u.phone_confirmed_at IS NOT NULL;
 IF value IS NULL OR value !~ '^\+91[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'verified_mobile_required';END IF;
 RETURN value;END $$;
CREATE FUNCTION public.rpd_onboarding_prepare(p_actor uuid,p_name text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_phone text; d onboarding_private.drafts; w public.workers; wid uuid:=gen_random_uuid();BEGIN
 v_phone:=onboarding_private.phone(p_actor);
 IF length(btrim(coalesce(p_name,''))) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'invalid_name';END IF;
 -- Same phone lock serializes repeat OTP/login and concurrent draft creation.
 PERFORM pg_advisory_xact_lock(hashtextextended('worker_signup:'||v_phone,0));
 SELECT * INTO d FROM onboarding_private.drafts WHERE actor_id=p_actor;
 IF FOUND THEN
  IF d.phone<>v_phone THEN RAISE EXCEPTION 'identity_changed';END IF;
  SELECT * INTO STRICT w FROM public.workers WHERE id=d.worker_id AND user_id=p_actor::text AND deleted_at IS NULL;
  IF w.full_name<>btrim(p_name) THEN RAISE EXCEPTION 'identity_changed';END IF;
  RETURN jsonb_build_object('worker_id',d.worker_id,'onboarding_state',d.state,'restricts_work',d.state='draft');
 END IF;
 IF EXISTS(SELECT 1 FROM onboarding_private.drafts WHERE drafts.phone=v_phone) THEN RAISE EXCEPTION 'phone_already_registered';END IF;
 IF EXISTS(SELECT 1 FROM public.workers WHERE workers.phone=v_phone OR user_id=p_actor::text) THEN RAISE EXCEPTION 'existing_worker_use_registered_flow';END IF;
 INSERT INTO onboarding_private.drafts(actor_id,worker_id,phone) VALUES(p_actor,wid,v_phone);
 INSERT INTO public.workers(id,user_id,phone,full_name,is_active,is_available,payout_ready,approval_status)
 VALUES(wid,p_actor::text,v_phone,btrim(p_name),false,false,false,'pending_approval');
 RETURN jsonb_build_object('worker_id',wid,'onboarding_state','draft','restricts_work',true);
END $$;
CREATE FUNCTION public.rpd_onboarding_state(p_actor uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d onboarding_private.drafts;BEGIN
 SELECT d0.* INTO d FROM onboarding_private.drafts d0 JOIN public.workers w ON w.id=d0.worker_id WHERE d0.actor_id=p_actor AND w.user_id=p_actor::text AND w.deleted_at IS NULL;
 IF NOT FOUND THEN RETURN jsonb_build_object('onboarding_state','registered');END IF;
 RETURN jsonb_build_object('onboarding_state',d.state,'worker_id',d.worker_id,'restricts_work',d.state='draft');
END $$;
CREATE FUNCTION onboarding_private.guard_draft() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('worker_signup:'||NEW.phone,0));
  PERFORM pg_advisory_xact_lock(hashtextextended('worker_signup_login:'||NEW.user_id,0));
  IF EXISTS(SELECT 1 FROM public.workers w WHERE w.id<>NEW.id AND (w.phone=NEW.phone OR w.user_id=NEW.user_id)) THEN RAISE EXCEPTION 'duplicate_worker';END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM onboarding_private.drafts d WHERE d.worker_id=NEW.id AND d.state='draft') THEN
  IF NEW.is_active OR NEW.is_available OR NEW.payout_ready OR NEW.approval_status IS DISTINCT FROM 'pending_approval'
   OR NEW.bank_account_number IS NOT NULL OR NEW.ifsc_code IS NOT NULL THEN RAISE EXCEPTION 'onboarding_incomplete';END IF;
  IF TG_OP='UPDATE' AND (NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.phone IS DISTINCT FROM OLD.phone OR NEW.full_name IS DISTINCT FROM OLD.full_name OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at) THEN RAISE EXCEPTION 'draft_identity_immutable';END IF;
 END IF;RETURN NEW;
END $$;
CREATE TRIGGER a000_onboarding_incomplete BEFORE INSERT OR UPDATE ON public.workers FOR EACH ROW EXECUTE FUNCTION onboarding_private.guard_draft();
CREATE FUNCTION public.rpd_onboarding_complete(p_actor uuid,p_services text[],p_community text,p_session uuid DEFAULT NULL,p_bank jsonb DEFAULT NULL) RETURNS jsonb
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
 ELSIF p_bank IS NOT NULL THEN RAISE EXCEPTION 'candidate_mismatch';END IF;
 PERFORM pg_advisory_xact_lock(hashtext('hybrid_worker:'||d.worker_id::text));
 SELECT * INTO STRICT w FROM public.workers WHERE id=d.worker_id AND user_id=p_actor::text AND deleted_at IS NULL FOR UPDATE;
 IF w.phone<>v_phone THEN RAISE EXCEPTION 'identity_changed';END IF;
 IF EXISTS(SELECT 1 FROM public.workers WHERE id<>w.id AND (workers.phone=v_phone OR user_id=p_actor::text)) THEN RAISE EXCEPTION 'duplicate_worker';END IF;
 -- Installation dependency must suppress the existing bank-change registration side effect.
 IF public.worker_provider_operation_allowed('cashfree','register') OR public.worker_provider_operation_allowed('razorpayx','register') THEN RAISE EXCEPTION 'registration_controls_must_be_off';END IF;
 UPDATE onboarding_private.drafts SET state='completed',completed_at=now(),updated_at=now() WHERE actor_id=p_actor;
 UPDATE public.workers SET service_types=p_services,community=btrim(p_community),communities=ARRAY[btrim(p_community)],is_active=false,is_available=false,approval_status='pending_approval' WHERE id=w.id;
 IF p_session IS NOT NULL THEN result:=public.rpd_apply(p_actor,p_session,p_bank);END IF;
 RETURN jsonb_build_object('ok',true,'worker_id',w.id,'onboarding_state','completed','approval_status','pending_approval','bank_details_provided',p_session IS NOT NULL,'verification',result);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA onboarding_private FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.rpd_onboarding_prepare(uuid,text),public.rpd_onboarding_state(uuid),public.rpd_onboarding_complete(uuid,text[],text,uuid,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.rpd_onboarding_prepare(uuid,text),public.rpd_onboarding_state(uuid),public.rpd_onboarding_complete(uuid,text[],text,uuid,jsonb) TO service_role;
COMMIT;
