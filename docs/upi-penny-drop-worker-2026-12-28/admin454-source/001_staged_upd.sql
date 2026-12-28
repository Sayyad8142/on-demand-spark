-- SOURCE ONLY, NOT INSTALLED. Dependencies: reviewed rpd_private and onboarding_private drafts/pilot.
-- No worker, bank master, payout, beneficiary, booking or scheduler writes.
BEGIN;
CREATE TABLE rpd_private.upd_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),enabled boolean NOT NULL DEFAULT false,
 actor_id uuid,privacy_certified boolean NOT NULL DEFAULT false,cost_approved boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON rpd_private.upd_settings FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE rpd_private.upd_settings ENABLE ROW LEVEL SECURITY;
INSERT INTO rpd_private.upd_settings(id) VALUES(true);
CREATE TABLE rpd_private.upd_sessions (
 id uuid PRIMARY KEY,actor_id uuid NOT NULL UNIQUE,worker_id uuid NOT NULL,request_id uuid NOT NULL,
 verification_id text NOT NULL UNIQUE,vpa text NOT NULL CHECK(vpa='success@upi'),consent_version text NOT NULL,consented_at timestamptz NOT NULL,
 worker_name text NOT NULL,creation_burned_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'unknown' CHECK(state IN ('unknown','failed','review_required','awaiting_confirmation','confirmed')),
 reference_id text,provider_status text,ciphertext text,key_version text,fingerprint text,last4 text,ifsc text,
 holder_name text,bank_name text,utr text,name_match_result text,name_match_score text,
 provider_error_code text,provider_http_status integer,confirmed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(actor_id,request_id)
);
CREATE INDEX upd_sessions_worker_idx ON rpd_private.upd_sessions(worker_id);
REVOKE ALL ON rpd_private.upd_sessions FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE rpd_private.upd_sessions ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.upd_authorize(p_actor uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT coalesce((SELECT s.enabled AND s.actor_id=p_actor AND s.privacy_certified AND s.cost_approved
 FROM rpd_private.upd_settings s WHERE s.id),false)
 AND public.rpd_onboarding_authorize(p_actor)
 AND NOT public.worker_provider_operation_allowed('cashfree','register')
 AND NOT public.worker_provider_operation_allowed('razorpayx','register')
 AND EXISTS(SELECT 1 FROM onboarding_private.drafts d JOIN public.workers w ON w.id=d.worker_id
 JOIN auth.users u ON u.id=d.actor_id WHERE d.actor_id=p_actor AND d.state='draft'
 AND w.user_id=p_actor::text AND w.deleted_at IS NULL AND NOT w.is_active AND NOT w.is_available AND NOT w.payout_ready
 AND w.approval_status='pending_approval' AND u.phone_confirmed_at IS NOT NULL
 AND '+'||regexp_replace(u.phone,'[^0-9]','','g')=d.phone AND w.phone=d.phone);
$$;
CREATE FUNCTION rpd_private.upd_safe(s rpd_private.upd_sessions) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('session_id',s.id,'provider','cashfree_upi_penny_drop_sandbox','sandbox',true,
 'sandbox_bank_not_registrable',true,'state',s.state,'verification_status',s.provider_status,
 'account_number_masked',CASE WHEN s.last4 IS NOT NULL THEN 'XXXX'||s.last4 END,
 'ifsc',s.ifsc,'bank_name',s.bank_name,'account_holder_name',s.holder_name,
 'name_match_result',CASE WHEN s.name_match_result='MATCH' THEN 'MATCH' WHEN s.name_match_result IS NOT NULL THEN 'REVIEW_REQUIRED' END,
 'name_match_score',s.name_match_score,'provider_error_code',s.provider_error_code,'provider_http_status',s.provider_http_status);
$$;
REVOKE ALL ON FUNCTION rpd_private.upd_safe(rpd_private.upd_sessions) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.upd_get(p_actor uuid,p_session uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s rpd_private.upd_sessions;BEGIN
 SELECT s0.* INTO s FROM rpd_private.upd_sessions s0 JOIN public.workers w ON w.id=s0.worker_id
 WHERE s0.id=p_session AND s0.actor_id=p_actor AND w.user_id=p_actor::text AND w.deleted_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'not_found';END IF;RETURN rpd_private.upd_safe(s);END$$;
CREATE FUNCTION public.upd_current(p_actor uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE sid uuid;BEGIN
 SELECT id INTO sid FROM rpd_private.upd_sessions WHERE actor_id=p_actor;
 RETURN jsonb_build_object('verification_ready',public.upd_authorize(p_actor),'provider','cashfree_upi_penny_drop_sandbox',
 'sandbox',true,'sandbox_bank_not_registrable',true,'session',CASE WHEN sid IS NOT NULL THEN public.upd_get(p_actor,sid) END);END$$;
CREATE FUNCTION public.upd_claim(p_actor uuid,p_request uuid,p_vpa text,p_consent text,p_consented_at timestamptz) RETURNS jsonb
 LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s rpd_private.upd_sessions;wid uuid;nm text;sid uuid:=gen_random_uuid();BEGIN
 IF NOT public.upd_authorize(p_actor) THEN RAISE EXCEPTION 'feature_disabled';END IF;
 IF p_vpa IS DISTINCT FROM 'success@upi' OR p_request IS NULL OR p_consent IS DISTINCT FROM 'cashfree-upd-consent-v1'
 OR p_consented_at IS NULL OR p_consented_at>now() OR p_consented_at<now()-interval '5 minutes' THEN RAISE EXCEPTION 'invalid_request';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('upd:'||p_actor::text,0));
 SELECT * INTO s FROM rpd_private.upd_sessions WHERE actor_id=p_actor;
 IF FOUND THEN
 IF s.request_id<>p_request THEN RAISE EXCEPTION 'single_creation_used';END IF;
 IF s.vpa<>p_vpa OR s.consent_version<>p_consent THEN RAISE EXCEPTION 'request_conflict';END IF;
 RETURN jsonb_build_object('claimed',false,'session_id',s.id);END IF;
 SELECT w.id,w.full_name INTO STRICT wid,nm FROM public.workers w JOIN onboarding_private.drafts d ON d.worker_id=w.id
 WHERE d.actor_id=p_actor AND d.state='draft' AND w.user_id=p_actor::text;
 INSERT INTO rpd_private.upd_sessions(id,actor_id,worker_id,request_id,verification_id,vpa,consent_version,consented_at,worker_name)
 VALUES(sid,p_actor,wid,p_request,'upd_'||replace(sid::text,'-',''),p_vpa,p_consent,p_consented_at,nm) RETURNING * INTO s;
 RETURN jsonb_build_object('claimed',true,'session_id',s.id,'worker_id',s.worker_id,'worker_name',s.worker_name,
 'verification_id',s.verification_id,'vpa',s.vpa,'consented_at',s.consented_at);
 END$$;
CREATE FUNCTION public.upd_record(p_actor uuid,p_session uuid,p_evidence jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s rpd_private.upd_sessions;review boolean;BEGIN
 PERFORM public.upd_get(p_actor,p_session);
 SELECT * INTO STRICT s FROM rpd_private.upd_sessions WHERE id=p_session AND actor_id=p_actor FOR UPDATE;
 IF s.state<>'unknown' OR s.provider_status IS NOT NULL THEN RETURN;END IF;
 IF coalesce(p_evidence->>'status','') NOT IN ('VALID','INVALID','ACCOUNT_BLOCKED') OR coalesce(p_evidence->>'reference_id','') !~ '^[0-9]{1,20}$' THEN RAISE EXCEPTION 'invalid_result';END IF;
 IF p_evidence->>'status'='VALID' THEN
 IF coalesce(p_evidence->>'ciphertext','') !~ '^[A-Za-z0-9+/=]+\.[A-Za-z0-9+/=]+$' OR p_evidence->>'key_version' IS DISTINCT FROM 'v1'
 OR coalesce(p_evidence->>'fingerprint','') !~ '^[a-f0-9]{64}$' OR coalesce(p_evidence->>'last4','') !~ '^[0-9]{4}$'
 OR coalesce(p_evidence->>'ifsc','') !~ '^[A-Z]{4}0[A-Z0-9]{6}$'
 OR length(coalesce(p_evidence->>'holder_name','')) NOT BETWEEN 2 AND 100 OR length(coalesce(p_evidence->>'bank_name','')) NOT BETWEEN 2 AND 100
 OR coalesce(p_evidence->>'utr','') !~ '^[A-Za-z0-9_-]{1,64}$' THEN RAISE EXCEPTION 'invalid_result';END IF;
 review:=coalesce((p_evidence->>'review')::boolean,true) OR p_evidence->>'name_match_result' IS DISTINCT FROM 'MATCH'
 OR regexp_replace(lower(s.worker_name),'[^a-z0-9]','','g')='' OR regexp_replace(lower(s.worker_name),'[^a-z0-9]','','g')<>regexp_replace(lower(p_evidence->>'holder_name'),'[^a-z0-9]','','g')
 OR EXISTS(SELECT 1 FROM rpd_private.upd_sessions u WHERE u.actor_id<>p_actor AND u.fingerprint=p_evidence->>'fingerprint')
 OR EXISTS(SELECT 1 FROM rpd_private.sessions u WHERE u.worker_id<>s.worker_id AND u.bank_fingerprint=p_evidence->>'fingerprint');
 UPDATE rpd_private.upd_sessions SET state=CASE WHEN review THEN 'review_required' ELSE 'awaiting_confirmation' END,
 ciphertext=p_evidence->>'ciphertext',key_version='v1',fingerprint=p_evidence->>'fingerprint',last4=p_evidence->>'last4',
 ifsc=p_evidence->>'ifsc',holder_name=p_evidence->>'holder_name',bank_name=p_evidence->>'bank_name' WHERE id=s.id;
 ELSE UPDATE rpd_private.upd_sessions SET state='failed' WHERE id=s.id;END IF;
 UPDATE rpd_private.upd_sessions SET reference_id=p_evidence->>'reference_id',provider_status=p_evidence->>'status',utr=p_evidence->>'utr',
 name_match_result=p_evidence->>'name_match_result',name_match_score=p_evidence->>'name_match_score',provider_error_code=NULL,provider_http_status=NULL,updated_at=now() WHERE id=s.id;
 END$$;
CREATE FUNCTION public.upd_unknown(p_actor uuid,p_session uuid,p_error jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 BEGIN PERFORM public.upd_get(p_actor,p_session);
 UPDATE rpd_private.upd_sessions SET provider_error_code=CASE WHEN p_error->>'code'=ANY(ARRAY['invalid_request','invalid_verification_id','verification_id_missing','authentication_failed','ip_validation_failed','x-client-id_missing','x-client-secret_missing','x-client-secret_value_invalid','insufficient_balance','request_failed','verification_failed','too_many_requests_per_operation','too_many_requests_per_ip','api_error','provider_binding_mismatch','provider_response_invalid','provider_response_incomplete']) THEN p_error->>'code' ELSE 'provider_outcome_unknown' END,
 provider_http_status=CASE WHEN p_error->>'http_status' ~ '^[1-5][0-9]{2}$' THEN (p_error->>'http_status')::integer END,updated_at=now()
 WHERE id=p_session AND actor_id=p_actor AND state='unknown' AND provider_status IS NULL;
 END$$;
CREATE FUNCTION public.upd_confirm(p_actor uuid,p_session uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
 DECLARE s rpd_private.upd_sessions;BEGIN PERFORM public.upd_get(p_actor,p_session);
 SELECT * INTO STRICT s FROM rpd_private.upd_sessions WHERE id=p_session AND actor_id=p_actor FOR UPDATE;
 IF s.state='review_required' THEN RAISE EXCEPTION 'review_required';END IF;
 IF s.state NOT IN ('awaiting_confirmation','confirmed') THEN RAISE EXCEPTION 'not_confirmable';END IF;
 UPDATE rpd_private.upd_sessions SET state='confirmed',confirmed_at=coalesce(confirmed_at,now()),updated_at=now() WHERE id=s.id RETURNING * INTO s;
 RETURN rpd_private.upd_safe(s); -- Deliberately NO rpd_apply or registration bridge.
 END$$;
DO $$DECLARE f record;BEGIN FOR f IN SELECT p.oid::regprocedure sig FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'upd\_%' ESCAPE '\' LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.sig);
 EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.sig);END LOOP;END$$;
COMMIT;
