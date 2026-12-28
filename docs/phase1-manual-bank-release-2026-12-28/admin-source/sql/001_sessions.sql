-- STAGED ONLY. No payout/provider settings, jobs or live workers changed at installation.
BEGIN;
CREATE SCHEMA rpd_private;
REVOKE ALL ON SCHEMA rpd_private FROM PUBLIC,anon,authenticated;
CREATE TABLE rpd_private.settings(id boolean PRIMARY KEY DEFAULT true CHECK(id),enabled boolean NOT NULL DEFAULT false,bank_apply_enabled boolean NOT NULL DEFAULT false);
INSERT INTO rpd_private.settings VALUES(true,false,false);
CREATE TABLE rpd_private.sessions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),worker_id uuid NOT NULL REFERENCES public.workers(id),actor_id uuid NOT NULL,
 request_id uuid NOT NULL,consent_version text NOT NULL CHECK(consent_version='rpd-consent-v1'),consented_at timestamptz NOT NULL DEFAULT now(),
 worker_name text NOT NULL,bank_snapshot text NOT NULL,reference_id text NOT NULL UNIQUE,
 provider_id text UNIQUE,state text NOT NULL DEFAULT 'reserved' CHECK(state IN ('reserved','creating','pending','unknown','review_required','awaiting_confirmation','confirmed','applied','failed','rejected')),
 creation_burned_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 intent_expires_at timestamptz,closed_at timestamptz,intents jsonb,ciphertext text,key_version text,
 account_last4 text,ifsc text,bank_name text,holder_name text,account_status text,name_match text,
 bank_fingerprint text,verified_at timestamptz,confirmed_at timestamptz,reviewed_by uuid,review_note text,
 failure_code text,validation_utr text,refund_status text NOT NULL DEFAULT 'unknown' CHECK(refund_status IN ('unknown','confirmed_refunded','confirmed_no_payment')),
 refund_evidence text,UNIQUE(worker_id,request_id)
);
CREATE UNIQUE INDEX rpd_one_open ON rpd_private.sessions(worker_id) WHERE closed_at IS NULL;
CREATE INDEX rpd_sessions_worker ON rpd_private.sessions(worker_id,created_at DESC);
CREATE INDEX rpd_sessions_state ON rpd_private.sessions(state,created_at DESC);
CREATE INDEX rpd_bank_fingerprint ON rpd_private.sessions(bank_fingerprint);
CREATE TABLE rpd_private.events(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,session_id uuid NOT NULL REFERENCES rpd_private.sessions(id),action text NOT NULL,actor_id uuid,created_at timestamptz NOT NULL DEFAULT now(),details jsonb NOT NULL DEFAULT '{}');
CREATE INDEX rpd_events_session ON rpd_private.events(session_id,created_at);
ALTER TABLE rpd_private.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE rpd_private.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE rpd_private.settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA rpd_private FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION rpd_private.append_only() RETURNS trigger LANGUAGE plpgsql AS $$BEGIN RAISE EXCEPTION 'audit_is_append_only';END$$;
CREATE TRIGGER rpd_audit_immutable BEFORE UPDATE OR DELETE ON rpd_private.events FOR EACH ROW EXECUTE FUNCTION rpd_private.append_only();
CREATE FUNCTION rpd_private.bank_snapshot(w public.workers) RETURNS text LANGUAGE sql IMMUTABLE AS $$SELECT md5(jsonb_build_array(w.bank_account_number,w.ifsc_code,w.account_holder_name,w.bank_name)::text)$$;
CREATE FUNCTION rpd_private.safe(s rpd_private.sessions) RETURNS jsonb LANGUAGE sql STABLE AS $$SELECT jsonb_build_object(
 'session_id',s.id,'worker_id',s.worker_id,'method','razorpayx_reverse_penny_drop','state',s.state,'worker_name',s.worker_name,
 'verification_reference',s.provider_id,'created_at',s.created_at,'verified_at',s.verified_at,'intent_expires_at',s.intent_expires_at,
 'account_number_masked',CASE WHEN s.account_last4 IS NOT NULL THEN 'XXXX'||s.account_last4 END,'account_holder_name',s.holder_name,
 'bank_name',s.bank_name,'ifsc',s.ifsc,'account_status',s.account_status,'name_match',s.name_match,'refund_status',s.refund_status,
 'verification_payment_utr',s.validation_utr,'payment_status',CASE WHEN s.validation_utr IS NOT NULL THEN 'observed' ELSE 'unknown' END,'failure_code',s.failure_code,'reviewed_by_admin',s.reviewed_by IS NOT NULL,'restricts_work',false)$$;
CREATE FUNCTION public.rpd_reserve(p_actor uuid,p_request uuid,p_consent text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE w workers;s rpd_private.sessions;sid uuid:=gen_random_uuid();BEGIN
 IF NOT (SELECT enabled FROM rpd_private.settings) THEN RAISE EXCEPTION 'feature_disabled';END IF;
 IF p_consent IS DISTINCT FROM 'rpd-consent-v1' THEN RAISE EXCEPTION 'consent_required';END IF;
 SELECT * INTO STRICT w FROM workers WHERE user_id=p_actor::text;
 PERFORM pg_advisory_xact_lock(hashtextextended('rpd:'||w.id::text,0));
 SELECT * INTO s FROM rpd_private.sessions WHERE worker_id=w.id AND actor_id=p_actor AND request_id=p_request;
 IF FOUND THEN RETURN rpd_private.safe(s);END IF;
 IF EXISTS(SELECT 1 FROM rpd_private.sessions WHERE worker_id=w.id AND closed_at IS NULL) THEN RAISE EXCEPTION 'verification_in_progress';END IF;
 INSERT INTO rpd_private.sessions(id,worker_id,actor_id,request_id,consent_version,worker_name,bank_snapshot,reference_id)
 VALUES(sid,w.id,p_actor,p_request,p_consent,w.full_name,rpd_private.bank_snapshot(w),'rpd_'||replace(sid::text,'-','')) RETURNING * INTO s;
 INSERT INTO rpd_private.events(session_id,action,actor_id) VALUES(s.id,'consent_and_session_created',p_actor);
 RETURN rpd_private.safe(s);
END$$;
CREATE FUNCTION public.rpd_get(p_actor uuid,p_session uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE s rpd_private.sessions;BEGIN
 SELECT s0.* INTO STRICT s FROM rpd_private.sessions s0 JOIN workers w ON w.id=s0.worker_id WHERE s0.id=p_session AND s0.actor_id=p_actor AND w.user_id=p_actor::text;
 RETURN rpd_private.safe(s)||jsonb_build_object('intent_expired',s.intent_expires_at<=now(),'upi_intent',CASE WHEN s.state='pending' AND s.intent_expires_at>now() THEN s.intents ELSE NULL END);
END$$;
CREATE FUNCTION public.rpd_current(p_actor uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE sid uuid;BEGIN
 SELECT s.id INTO sid FROM rpd_private.sessions s JOIN workers w ON w.id=s.worker_id WHERE w.user_id=p_actor::text AND s.actor_id=p_actor ORDER BY s.created_at DESC,s.id LIMIT 1;
 IF sid IS NULL THEN RETURN jsonb_build_object('session',NULL);END IF;RETURN public.rpd_get(p_actor,sid);END$$;
CREATE FUNCTION public.rpd_claim_creation(p_actor uuid,p_session uuid,p_intent_seconds integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE s rpd_private.sessions;BEGIN
 IF NOT (SELECT enabled FROM rpd_private.settings) THEN RAISE EXCEPTION 'feature_disabled';END IF;
 IF p_intent_seconds NOT BETWEEN 60 AND 3600 THEN RAISE EXCEPTION 'intent_window_unapproved';END IF;
 SELECT s0.* INTO STRICT s FROM rpd_private.sessions s0 JOIN workers w ON w.id=s0.worker_id WHERE s0.id=p_session AND s0.actor_id=p_actor AND w.user_id=p_actor::text FOR UPDATE OF s0;
 IF s.creation_burned_at IS NOT NULL THEN RETURN jsonb_build_object('claimed',false);END IF;
 UPDATE rpd_private.sessions SET state='creating',creation_burned_at=now(),intent_expires_at=now()+make_interval(secs=>p_intent_seconds),updated_at=now() WHERE id=s.id;
 INSERT INTO rpd_private.events(session_id,action,actor_id) VALUES(s.id,'single_creation_claimed',p_actor);
 RETURN jsonb_build_object('claimed',true,'reference_id',s.reference_id,'worker_id',s.worker_id);
END$$;
CREATE FUNCTION public.rpd_provider_record(p_session uuid) RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path=public,rpd_private AS $$
 SELECT jsonb_build_object('session_id',id,'worker_id',worker_id,'worker_name',worker_name,'provider_id',provider_id,'reference_id',reference_id,'ciphertext',ciphertext,'bank_fingerprint',bank_fingerprint,'key_version',key_version,'state',state) FROM rpd_private.sessions WHERE id=p_session
$$;
CREATE FUNCTION public.rpd_find_provider(p_provider text,p_reference text) RETURNS uuid LANGUAGE sql SECURITY DEFINER SET search_path=public,rpd_private AS $$
 SELECT id FROM rpd_private.sessions WHERE provider_id=p_provider OR (provider_id IS NULL AND reference_id=p_reference)
$$;
CREATE FUNCTION public.rpd_record_creation(p_session uuid,p_provider text,p_reference text,p_intents jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE s rpd_private.sessions;BEGIN
 SELECT * INTO STRICT s FROM rpd_private.sessions WHERE id=p_session FOR UPDATE;
 IF s.creation_burned_at IS NULL OR s.reference_id<>p_reference OR p_provider !~ '^fav_[A-Za-z0-9]+$' OR (s.provider_id IS NOT NULL AND s.provider_id<>p_provider) THEN RAISE EXCEPTION 'provider_binding_mismatch';END IF;
 UPDATE rpd_private.sessions SET provider_id=p_provider,intents=p_intents,state=CASE WHEN state IN ('creating','unknown','reserved') THEN 'pending' ELSE state END,updated_at=now() WHERE id=s.id;
 INSERT INTO rpd_private.events(session_id,action) VALUES(s.id,'provider_session_bound');
END$$;
CREATE FUNCTION public.rpd_unknown(p_session uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$BEGIN
 UPDATE rpd_private.sessions SET state='unknown',failure_code='provider_outcome_unknown',updated_at=now() WHERE id=p_session AND state IN ('creating','reserved');
 INSERT INTO rpd_private.events(session_id,action) VALUES(p_session,'provider_outcome_unknown_no_retry');END$$;
CREATE FUNCTION public.rpd_ingest(p_session uuid,p_provider text,p_reference text,p_result jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE s rpd_private.sessions;w workers;shared boolean;BEGIN
 SELECT * INTO STRICT s FROM rpd_private.sessions WHERE id=p_session FOR UPDATE;
 IF s.creation_burned_at IS NULL OR s.reference_id<>p_reference OR p_provider !~ '^fav_[A-Za-z0-9]+$' OR (s.provider_id IS NOT NULL AND s.provider_id<>p_provider) THEN RAISE EXCEPTION 'provider_binding_mismatch';END IF;
 IF s.state IN ('applied','rejected','confirmed','awaiting_confirmation','review_required','failed') THEN
 INSERT INTO rpd_private.events(session_id,action) VALUES(s.id,'late_provider_evidence_no_regression');RETURN;END IF;
 IF p_result->>'outcome'='pending' THEN RETURN;END IF;
 IF coalesce(p_result->>'utr','') ~ '^[A-Za-z0-9]{1,64}$' THEN UPDATE rpd_private.sessions SET validation_utr=p_result->>'utr' WHERE id=s.id;END IF;
 IF p_result->>'outcome'='failed' THEN
 UPDATE rpd_private.sessions SET provider_id=p_provider,state='failed',failure_code='provider_validation_failed',updated_at=now() WHERE id=s.id;
 ELSE
 IF coalesce(p_result->>'outcome','') NOT IN ('valid','invalid') THEN RAISE EXCEPTION 'invalid_result';END IF;
 IF p_result->>'outcome'='invalid' THEN
 UPDATE rpd_private.sessions SET provider_id=p_provider,state='failed',failure_code='unsupported_or_incomplete_bank',updated_at=now() WHERE id=s.id;
 ELSE
 IF coalesce(p_result->>'last4','') !~ '^[0-9]{4}$' OR coalesce(p_result->>'ifsc','') !~ '^[A-Z]{4}0[A-Z0-9]{6}$' OR length(coalesce(p_result->>'ciphertext',''))<20 OR p_result->>'account_status' IS DISTINCT FROM 'active' OR nullif(p_result->>'fingerprint','') IS NULL OR nullif(p_result->>'holder_name','') IS NULL OR nullif(p_result->>'bank_name','') IS NULL THEN RAISE EXCEPTION 'invalid_verified_bank';END IF;
 SELECT * INTO STRICT w FROM workers WHERE id=s.worker_id;
 -- Exact normalized identity only. Every discrepancy or shared account requires human review.
 shared:=coalesce((p_result->>'shared')::boolean,true) OR EXISTS(SELECT 1 FROM rpd_private.sessions WHERE worker_id<>s.worker_id AND bank_fingerprint=p_result->>'fingerprint' AND state NOT IN ('failed','rejected'));
 UPDATE rpd_private.sessions SET provider_id=p_provider,ciphertext=p_result->>'ciphertext',key_version=p_result->>'key_version',account_last4=p_result->>'last4',
 ifsc=p_result->>'ifsc',bank_name=p_result->>'bank_name',holder_name=p_result->>'holder_name',account_status='active',bank_fingerprint=p_result->>'fingerprint',verified_at=now(),
 name_match=CASE WHEN length(regexp_replace(lower(w.full_name),'[^a-z0-9]','','g'))>0 AND regexp_replace(lower(w.full_name),'[^a-z0-9]','','g')=regexp_replace(lower(p_result->>'holder_name'),'[^a-z0-9]','','g') THEN 'exact' ELSE 'review_required' END,
 state=CASE WHEN shared OR nullif(w.bank_account_number,'') IS NOT NULL OR length(regexp_replace(lower(w.full_name),'[^a-z0-9]','','g'))=0 OR regexp_replace(lower(w.full_name),'[^a-z0-9]','','g')<>regexp_replace(lower(p_result->>'holder_name'),'[^a-z0-9]','','g') THEN 'review_required' ELSE 'awaiting_confirmation' END,updated_at=now() WHERE id=s.id;
 END IF;END IF;
 INSERT INTO rpd_private.events(session_id,action,details) VALUES(s.id,'provider_evidence_received',jsonb_build_object('outcome',p_result->>'outcome'));
END$$;
CREATE FUNCTION public.rpd_confirm(p_actor uuid,p_session uuid,p_confirm boolean) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE s rpd_private.sessions;w workers;BEGIN
 IF p_confirm IS NOT TRUE THEN RAISE EXCEPTION 'confirmation_required';END IF;
 SELECT s0.* INTO STRICT s FROM rpd_private.sessions s0 JOIN workers w0 ON w0.id=s0.worker_id WHERE s0.id=p_session AND s0.actor_id=p_actor AND w0.user_id=p_actor::text FOR UPDATE OF s0;
 SELECT * INTO STRICT w FROM workers WHERE id=s.worker_id;
 IF s.bank_snapshot<>rpd_private.bank_snapshot(w) OR regexp_replace(lower(w.full_name),'[^a-z0-9]','','g')<>regexp_replace(lower(s.worker_name),'[^a-z0-9]','','g') THEN RAISE EXCEPTION 'bank_or_identity_changed';END IF;
 IF s.state NOT IN ('review_required','awaiting_confirmation','confirmed','applied') THEN RAISE EXCEPTION 'not_confirmable';END IF;
 IF s.state='applied' THEN RETURN rpd_private.safe(s);END IF;
 UPDATE rpd_private.sessions SET confirmed_at=coalesce(confirmed_at,now()),state=CASE WHEN state='awaiting_confirmation' THEN 'confirmed' ELSE state END,updated_at=now() WHERE id=s.id RETURNING * INTO s;
 INSERT INTO rpd_private.events(session_id,action,actor_id) VALUES(s.id,'worker_confirmed_masked_account',p_actor);
 RETURN rpd_private.safe(s);
END$$;
CREATE FUNCTION rpd_private.admin_review(p_session uuid,p_action text,p_note text,p_refund text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE s rpd_private.sessions;BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden';END IF;
 IF length(btrim(coalesce(p_note,'')))<10 THEN RAISE EXCEPTION 'review_evidence_required';END IF;
 SELECT * INTO STRICT s FROM rpd_private.sessions WHERE id=p_session FOR UPDATE;
 IF p_action='approve' AND s.state='review_required' AND s.confirmed_at IS NOT NULL THEN
 UPDATE rpd_private.sessions SET state='confirmed',reviewed_by=auth.uid(),review_note=p_note,updated_at=now() WHERE id=s.id RETURNING * INTO s;
 ELSIF p_action='reject' AND s.state IN ('review_required','awaiting_confirmation','confirmed') THEN
 UPDATE rpd_private.sessions SET state='rejected',reviewed_by=auth.uid(),review_note=p_note,updated_at=now() WHERE id=s.id RETURNING * INTO s;
 ELSIF p_action='close' AND s.state IN ('failed','rejected','unknown','creating','pending') AND p_refund IN ('confirmed_refunded','confirmed_no_payment') THEN
 IF s.state IN ('unknown','creating','pending') AND (position('CONFIRM PAYMENT RESOLVED '||s.id::text||':' in p_note)<>1 OR position('SESSION CLOSED' in p_note)=0) THEN RAISE EXCEPTION 'provider_payment_resolution_evidence_required';END IF;
 UPDATE rpd_private.sessions SET state=CASE WHEN state IN ('unknown','creating','pending') THEN 'failed' ELSE state END,refund_status=p_refund,refund_evidence=p_note,closed_at=now(),reviewed_by=auth.uid(),updated_at=now() WHERE id=s.id RETURNING * INTO s;
 ELSE RAISE EXCEPTION 'unsafe_review_transition';END IF;
 INSERT INTO rpd_private.events(session_id,action,actor_id) VALUES(s.id,'admin_'||p_action,auth.uid());RETURN rpd_private.safe(s);
END$$;
CREATE FUNCTION public.admin_rpd_review(p_session uuid,p_action text,p_note text,p_refund text DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden';END IF;
 RETURN rpd_private.admin_review(p_session,p_action,p_note,p_refund);END$$;
CREATE FUNCTION rpd_private.admin_list(p_worker uuid,p_state text,p_offset integer) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE payload jsonb;BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden';END IF;
 IF p_offset<0 OR p_offset>1000000 OR p_state NOT IN ('all','missing','pending','verified','failed','review','manual') THEN RAISE EXCEPTION 'invalid_filter';END IF;
 WITH current_workers AS (
 SELECT w.id,s.id AS session_id,nullif(w.bank_account_number,'') IS NULL AS bank_missing,
 CASE WHEN s.id IS NULL THEN jsonb_build_object('session_id',NULL,'worker_id',w.id,'worker_name',w.full_name,'state',CASE WHEN nullif(w.bank_account_number,'') IS NULL THEN 'missing' ELSE 'not_started' END,'reviewed_by_admin',false)
 ELSE rpd_private.safe(s) END AS record
 FROM workers w LEFT JOIN LATERAL (SELECT s0.* FROM rpd_private.sessions s0 WHERE s0.worker_id=w.id ORDER BY s0.created_at DESC,s0.id LIMIT 1)s ON true
 WHERE p_worker IS NULL OR w.id=p_worker),filtered AS (
 SELECT * FROM current_workers WHERE p_state='all' OR p_state='missing' AND bank_missing
 OR p_state='pending' AND record->>'state' IN ('reserved','creating','pending','unknown','awaiting_confirmation','confirmed')
 OR p_state='verified' AND record->>'state'='applied' OR p_state='failed' AND record->>'state' IN ('failed','rejected')
 OR p_state='review' AND record->>'state'='review_required' OR p_state='manual' AND (record->>'reviewed_by_admin')::boolean)
 SELECT jsonb_build_object('enabled',(SELECT enabled FROM rpd_private.settings),'apply_enabled',(SELECT bank_apply_enabled FROM rpd_private.settings),
 'total',(SELECT count(*) FROM filtered),'rows',(SELECT coalesce(jsonb_agg(record),'[]'::jsonb) FROM (SELECT record FROM filtered ORDER BY id LIMIT 50 OFFSET p_offset)x)) INTO payload;
 RETURN payload;END$$;
CREATE FUNCTION public.admin_rpd_list(p_worker uuid DEFAULT NULL,p_state text DEFAULT 'all',p_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $$BEGIN
 IF NOT public.has_role(auth.uid(),'admin') THEN RAISE EXCEPTION 'forbidden';END IF;RETURN rpd_private.admin_list(p_worker,p_state,p_offset);END$$;
-- Backend-only bridge: never writes payout rows or provider policy. Current master uses legacy plaintext; candidates/history remain encrypted.
CREATE FUNCTION public.rpd_apply(p_actor uuid,p_session uuid,p_bank jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,rpd_private AS $$
DECLARE s rpd_private.sessions;w workers;BEGIN
 IF NOT (SELECT bank_apply_enabled FROM rpd_private.settings) THEN RAISE EXCEPTION 'bank_apply_disabled';END IF;
 SELECT s0.* INTO STRICT s FROM rpd_private.sessions s0 JOIN workers w0 ON w0.id=s0.worker_id WHERE s0.id=p_session AND s0.actor_id=p_actor AND w0.user_id=p_actor::text FOR UPDATE OF s0;
 IF s.state='applied' THEN RETURN rpd_private.safe(s);END IF;
 IF s.state<>'confirmed' OR s.confirmed_at IS NULL THEN RAISE EXCEPTION 'approval_required';END IF;
 PERFORM pg_advisory_xact_lock(hashtext('hybrid_worker:'||s.worker_id::text));
 SELECT * INTO STRICT w FROM workers WHERE id=s.worker_id FOR UPDATE;
 IF s.bank_snapshot<>rpd_private.bank_snapshot(w) OR regexp_replace(lower(w.full_name),'[^a-z0-9]','','g')<>regexp_replace(lower(s.worker_name),'[^a-z0-9]','','g') THEN RAISE EXCEPTION 'bank_or_identity_changed';END IF;
 IF nullif(w.bank_account_number,'') IS NOT NULL AND s.reviewed_by IS NULL THEN RAISE EXCEPTION 'replacement_review_required';END IF;
 IF public._cashfree_needs_transfer_review(w.id,'00000000-0000-0000-0000-000000000000') THEN RAISE EXCEPTION 'existing_transfer_needs_review';END IF;
 IF coalesce(p_bank->>'account_number','') !~ '^[0-9]{9,18}$' OR right(p_bank->>'account_number',4) IS DISTINCT FROM s.account_last4 OR p_bank->>'ifsc' IS DISTINCT FROM s.ifsc OR p_bank->>'holder_name' IS DISTINCT FROM s.holder_name OR p_bank->>'bank_name' IS DISTINCT FROM s.bank_name THEN RAISE EXCEPTION 'candidate_mismatch';END IF;
 UPDATE workers SET bank_account_number=p_bank->>'account_number',ifsc_code=s.ifsc,account_holder_name=s.holder_name,bank_name=s.bank_name,
 bank_details_source='razorpayx_reverse_penny_drop',bank_details_verified=true,bank_verified_at=s.verified_at,bank_verification_status='auto_approved',
 cashfree_beneficiary_id=CASE WHEN bank_account_number IS DISTINCT FROM p_bank->>'account_number' OR ifsc_code IS DISTINCT FROM s.ifsc THEN NULL ELSE cashfree_beneficiary_id END,
 razorpay_bank_fund_account_id=CASE WHEN bank_account_number IS DISTINCT FROM p_bank->>'account_number' OR ifsc_code IS DISTINCT FROM s.ifsc THEN NULL ELSE razorpay_bank_fund_account_id END WHERE id=w.id;
 UPDATE rpd_private.sessions SET state='applied',closed_at=now(),updated_at=now() WHERE id=s.id RETURNING * INTO s;
 INSERT INTO rpd_private.events(session_id,action,actor_id) VALUES(s.id,'approved_bank_applied_no_payout',p_actor);
 RETURN rpd_private.safe(s);END$$;
-- Service functions are inaccessible to every client login, including Admins.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA rpd_private FROM PUBLIC,anon,authenticated;
GRANT USAGE ON SCHEMA rpd_private TO authenticated;
GRANT EXECUTE ON FUNCTION rpd_private.admin_list(uuid,text,integer),rpd_private.admin_review(uuid,text,text,text) TO authenticated;
DO $$DECLARE f record;BEGIN FOR f IN SELECT p.oid::regprocedure AS signature FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('rpd_reserve','rpd_get','rpd_current','rpd_claim_creation','rpd_provider_record','rpd_find_provider','rpd_record_creation','rpd_unknown','rpd_ingest','rpd_confirm','rpd_apply') LOOP
 EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated',f.signature);EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.signature);END LOOP;END$$;
REVOKE ALL ON FUNCTION public.admin_rpd_list(uuid,text,integer),public.admin_rpd_review(uuid,text,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_rpd_list(uuid,text,integer),public.admin_rpd_review(uuid,text,text,text) TO authenticated;
COMMIT;
