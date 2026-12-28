-- PREPARED ONLY: install after 001_sessions + 003_onboarding; no live activation.
-- Existing masters remain intact. Full bank-access remediation is a separate release gate.
BEGIN;
CREATE TABLE onboarding_private.controls(
 id boolean PRIMARY KEY DEFAULT true CHECK(id), enabled boolean NOT NULL DEFAULT false,
 pilot_actor uuid, privacy_certified boolean NOT NULL DEFAULT false,creation_limit integer NOT NULL DEFAULT 1 CHECK(creation_limit=1)
);
INSERT INTO onboarding_private.controls(id) VALUES(true);
ALTER TABLE onboarding_private.controls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON onboarding_private.controls FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE onboarding_private.manual_candidates(
 id uuid PRIMARY KEY,actor_id uuid NOT NULL REFERENCES onboarding_private.drafts(actor_id),
 worker_id uuid NOT NULL REFERENCES public.workers(id),ciphertext text NOT NULL,key_version text NOT NULL,
 fingerprint text NOT NULL,bank_snapshot text NOT NULL,last4 text NOT NULL,ifsc text NOT NULL,
 holder_name text NOT NULL,bank_name text NOT NULL,source text NOT NULL CHECK(source IN ('manual','passbook_scan')),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 confirmed_at timestamptz,applied_at timestamptz
);
ALTER TABLE onboarding_private.manual_candidates ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON onboarding_private.manual_candidates FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.rpd_onboarding_authorize(p_actor uuid) RETURNS boolean
LANGUAGE sql SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM onboarding_private.controls WHERE enabled AND privacy_certified AND pilot_actor=p_actor)
$$;
CREATE FUNCTION onboarding_private.require_pilot(p_actor uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$BEGIN
 IF NOT public.rpd_onboarding_authorize(p_actor) THEN RAISE EXCEPTION 'onboarding_disabled';END IF;
 PERFORM onboarding_private.phone(p_actor);
END $$;
-- All RPD creation remains single-account and capped even if an endpoint is called directly.
ALTER FUNCTION public.rpd_reserve(uuid,uuid,text) RENAME TO rpd_reserve_before_mandatory;
ALTER FUNCTION public.rpd_claim_creation(uuid,uuid,integer) RENAME TO rpd_claim_creation_before_mandatory;
ALTER FUNCTION public.rpd_apply(uuid,uuid,jsonb) RENAME TO rpd_apply_before_mandatory;
CREATE FUNCTION public.rpd_reserve(p_actor uuid,p_request uuid,p_consent text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 RETURN public.rpd_reserve_before_mandatory(p_actor,p_request,p_consent);
END $$;
CREATE FUNCTION public.rpd_claim_creation(p_actor uuid,p_session uuid,p_intent_seconds integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$DECLARE burned timestamptz;BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 PERFORM pg_advisory_xact_lock(hashtextextended('rpd_pilot_cap:'||p_actor::text,0));
 SELECT creation_burned_at INTO STRICT burned FROM rpd_private.sessions WHERE id=p_session AND actor_id=p_actor;
 IF burned IS NULL AND (SELECT count(*) FROM rpd_private.sessions WHERE actor_id=p_actor AND creation_burned_at IS NOT NULL)>=(SELECT creation_limit FROM onboarding_private.controls WHERE id)
 THEN RAISE EXCEPTION 'pilot_payment_limit_reached';END IF;
 RETURN public.rpd_claim_creation_before_mandatory(p_actor,p_session,p_intent_seconds);
END $$;
CREATE FUNCTION public.rpd_apply(p_actor uuid,p_session uuid,p_bank jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 RETURN public.rpd_apply_before_mandatory(p_actor,p_session,p_bank);
END $$;
REVOKE ALL ON FUNCTION public.rpd_reserve_before_mandatory(uuid,uuid,text),public.rpd_claim_creation_before_mandatory(uuid,uuid,integer),
 public.rpd_apply_before_mandatory(uuid,uuid,jsonb),public.rpd_apply(uuid,uuid,jsonb),
 public.rpd_reserve(uuid,uuid,text),public.rpd_claim_creation(uuid,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.rpd_reserve(uuid,uuid,text),public.rpd_claim_creation(uuid,uuid,integer),public.rpd_apply(uuid,uuid,jsonb) TO service_role;
ALTER FUNCTION public.rpd_onboarding_prepare(uuid,text) RENAME TO rpd_onboarding_prepare_before_mandatory;
CREATE FUNCTION public.rpd_onboarding_prepare(p_actor uuid,p_name text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 RETURN public.rpd_onboarding_prepare_before_mandatory(p_actor,p_name);
END $$;
CREATE FUNCTION onboarding_private.safe_manual(c onboarding_private.manual_candidates) RETURNS jsonb
LANGUAGE sql STABLE SET search_path='' AS $$SELECT jsonb_build_object(
 'candidate_id',c.id,'method',c.source,'account_number_masked','XXXX'||c.last4,
 'ifsc',c.ifsc,'account_holder_name',c.holder_name,'bank_name',c.bank_name,
 'confirmed',c.confirmed_at IS NOT NULL,'bank_verified',false,'applied',c.applied_at IS NOT NULL)
$$;
CREATE FUNCTION public.rpd_onboarding_save_manual(p_actor uuid,p_request uuid,p_evidence jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d onboarding_private.drafts;w public.workers;c onboarding_private.manual_candidates;BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 PERFORM pg_advisory_xact_lock(hashtextextended('worker_signup:'||onboarding_private.phone(p_actor),0));
 SELECT * INTO STRICT d FROM onboarding_private.drafts WHERE actor_id=p_actor AND state='draft' FOR UPDATE;
 SELECT * INTO STRICT w FROM public.workers WHERE id=d.worker_id AND user_id=p_actor::text AND deleted_at IS NULL;
 IF coalesce(p_evidence->>'last4','') !~ '^[0-9]{4}$' OR coalesce(p_evidence->>'ifsc','') !~ '^[A-Z]{4}0[A-Z0-9]{6}$'
 OR length(coalesce(p_evidence->>'holder_name','')) NOT BETWEEN 2 AND 100 OR length(coalesce(p_evidence->>'bank_name','')) NOT BETWEEN 2 AND 100
 OR coalesce(p_evidence->>'source','') NOT IN ('manual','passbook_scan') OR p_evidence->>'key_version' IS DISTINCT FROM 'v1'
 OR length(coalesce(p_evidence->>'ciphertext',''))<20 OR coalesce(p_evidence->>'fingerprint','') !~ '^[a-f0-9]{64}$'
 THEN RAISE EXCEPTION 'invalid_bank_details';END IF;
 SELECT * INTO c FROM onboarding_private.manual_candidates WHERE id=p_request;
 IF FOUND THEN
  IF c.actor_id<>p_actor OR c.worker_id<>w.id OR c.fingerprint<>p_evidence->>'fingerprint' OR c.holder_name<>p_evidence->>'holder_name'
  OR c.bank_name<>p_evidence->>'bank_name' OR c.source<>p_evidence->>'source' THEN RAISE EXCEPTION 'request_id_conflict';END IF;
  RETURN onboarding_private.safe_manual(c);
 END IF;
 INSERT INTO onboarding_private.manual_candidates(id,actor_id,worker_id,ciphertext,key_version,fingerprint,bank_snapshot,last4,ifsc,holder_name,bank_name,source)
 VALUES(p_request,p_actor,w.id,p_evidence->>'ciphertext','v1',p_evidence->>'fingerprint',rpd_private.bank_snapshot(w),p_evidence->>'last4',p_evidence->>'ifsc',p_evidence->>'holder_name',p_evidence->>'bank_name',p_evidence->>'source') RETURNING * INTO c;
 RETURN onboarding_private.safe_manual(c);
END $$;
CREATE FUNCTION public.rpd_onboarding_manual_record(p_actor uuid,p_candidate uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$DECLARE c onboarding_private.manual_candidates;BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 SELECT c0.* INTO STRICT c FROM onboarding_private.manual_candidates c0 JOIN public.workers w ON w.id=c0.worker_id
 WHERE c0.id=p_candidate AND c0.actor_id=p_actor AND w.user_id=p_actor::text AND w.deleted_at IS NULL;
 RETURN to_jsonb(c); -- service only: never forward ciphertext or fingerprint to a client
END $$;
CREATE FUNCTION public.rpd_onboarding_confirm_manual(p_actor uuid,p_candidate uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$DECLARE c onboarding_private.manual_candidates;BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 PERFORM pg_advisory_xact_lock(hashtextextended('worker_signup:'||onboarding_private.phone(p_actor),0));
 SELECT c0.* INTO STRICT c FROM onboarding_private.manual_candidates c0 JOIN public.workers w ON w.id=c0.worker_id
 JOIN onboarding_private.drafts d ON d.worker_id=w.id AND d.actor_id=p_actor
 WHERE c0.id=p_candidate AND c0.actor_id=p_actor AND w.user_id=p_actor::text AND d.state='draft' FOR UPDATE OF c0;
 UPDATE onboarding_private.manual_candidates SET confirmed_at=coalesce(confirmed_at,now()),updated_at=now() WHERE id=c.id RETURNING * INTO c;
 RETURN onboarding_private.safe_manual(c);
END $$;
ALTER FUNCTION public.rpd_onboarding_complete(uuid,text[],text,uuid,jsonb) RENAME TO rpd_onboarding_complete_before_mandatory;
CREATE FUNCTION public.rpd_onboarding_complete(p_actor uuid,p_services text[],p_community text,p_session uuid DEFAULT NULL,p_bank jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$DECLARE d onboarding_private.drafts;s rpd_private.sessions;BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 IF p_session IS NULL THEN RAISE EXCEPTION 'bank_details_required';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('worker_signup:'||onboarding_private.phone(p_actor),0));
 SELECT * INTO STRICT d FROM onboarding_private.drafts WHERE actor_id=p_actor FOR UPDATE;
 SELECT * INTO STRICT s FROM rpd_private.sessions WHERE id=p_session AND actor_id=p_actor AND worker_id=d.worker_id;
 IF d.state='completed' AND s.state<>'applied' THEN RAISE EXCEPTION 'candidate_mismatch';END IF;
 RETURN public.rpd_onboarding_complete_before_mandatory(p_actor,p_services,p_community,p_session,p_bank);
END $$;
CREATE FUNCTION public.rpd_onboarding_complete_manual(p_actor uuid,p_services text[],p_community text,p_candidate uuid,p_bank jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d onboarding_private.drafts;w public.workers;c onboarding_private.manual_candidates;v_phone text;BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);v_phone:=onboarding_private.phone(p_actor);
 IF p_services IS NULL OR cardinality(p_services) NOT BETWEEN 1 AND 20 OR EXISTS(SELECT 1 FROM unnest(p_services)x WHERE x IS NULL OR btrim(x)='' OR length(x)>100 OR lower(x)='cook') THEN RAISE EXCEPTION 'service_required';END IF;
 IF length(btrim(coalesce(p_community,''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'community_required';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('worker_signup:'||v_phone,0));
 SELECT * INTO STRICT d FROM onboarding_private.drafts WHERE actor_id=p_actor AND phone=v_phone FOR UPDATE;
 SELECT * INTO STRICT c FROM onboarding_private.manual_candidates WHERE id=p_candidate AND actor_id=p_actor AND worker_id=d.worker_id FOR UPDATE;
 IF d.state='completed' THEN
  IF c.applied_at IS NULL THEN RAISE EXCEPTION 'candidate_mismatch';END IF;
  RETURN jsonb_build_object('ok',true,'worker_id',d.worker_id,'onboarding_state','completed','bank_details_provided',true,'bank_verified',false,'replayed',true);
 END IF;
 IF c.confirmed_at IS NULL THEN RAISE EXCEPTION 'confirmation_required';END IF;
 PERFORM pg_advisory_xact_lock(hashtext('hybrid_worker:'||d.worker_id::text));
 SELECT * INTO STRICT w FROM public.workers WHERE id=d.worker_id AND user_id=p_actor::text AND deleted_at IS NULL FOR UPDATE;
 IF w.phone<>v_phone OR c.bank_snapshot<>rpd_private.bank_snapshot(w) THEN RAISE EXCEPTION 'bank_or_identity_changed';END IF;
 IF EXISTS(SELECT 1 FROM public.workers WHERE id<>w.id AND (workers.phone=v_phone OR user_id=p_actor::text)) THEN RAISE EXCEPTION 'duplicate_worker';END IF;
 IF coalesce(p_bank->>'account_number','') !~ '^[0-9]{9,18}$' OR right(p_bank->>'account_number',4) IS DISTINCT FROM c.last4
 OR p_bank->>'ifsc' IS DISTINCT FROM c.ifsc OR p_bank->>'holder_name' IS DISTINCT FROM c.holder_name OR p_bank->>'bank_name' IS DISTINCT FROM c.bank_name THEN RAISE EXCEPTION 'candidate_mismatch';END IF;
 IF public.worker_provider_operation_allowed('cashfree','register') OR public.worker_provider_operation_allowed('razorpayx','register') THEN RAISE EXCEPTION 'registration_controls_must_be_off';END IF;
 IF public._cashfree_needs_transfer_review(w.id,'00000000-0000-0000-0000-000000000000') THEN RAISE EXCEPTION 'existing_transfer_needs_review';END IF;
 UPDATE onboarding_private.drafts SET state='completed',completed_at=now(),updated_at=now() WHERE actor_id=p_actor;
 UPDATE public.workers SET service_types=p_services,community=btrim(p_community),communities=ARRAY[btrim(p_community)],
 bank_account_number=p_bank->>'account_number',ifsc_code=c.ifsc,account_holder_name=c.holder_name,bank_name=c.bank_name,
 bank_details_source=c.source,bank_details_verified=false,bank_verified_at=NULL,bank_verification_status='pending',
 is_active=false,is_available=false,payout_ready=false,approval_status='pending_approval' WHERE id=w.id;
 UPDATE onboarding_private.manual_candidates SET applied_at=now(),updated_at=now() WHERE id=c.id;
 RETURN jsonb_build_object('ok',true,'worker_id',w.id,'onboarding_state','completed','approval_status','pending_approval','bank_details_provided',true,'bank_verified',false);
END $$;
-- Force inactive new registrations and refuse legacy bank-less inserts, without touching existing rows.
CREATE FUNCTION onboarding_private.require_new_bank() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$BEGIN
 IF NOT EXISTS(SELECT 1 FROM onboarding_private.drafts WHERE worker_id=NEW.id AND state='draft') THEN
  IF coalesce(NEW.bank_account_number,'') !~ '^[0-9]{9,18}$' OR coalesce(NEW.ifsc_code,'') !~ '^[A-Z]{4}0[A-Z0-9]{6}$'
  OR length(btrim(coalesce(NEW.account_holder_name,''))) NOT BETWEEN 2 AND 100 OR length(btrim(coalesce(NEW.bank_name,''))) NOT BETWEEN 2 AND 100 THEN RAISE EXCEPTION 'bank_details_required';END IF;
 END IF;
 NEW.is_active:=false;NEW.is_available:=false;NEW.payout_ready:=false;NEW.approval_status:='pending_approval';RETURN NEW;
END $$;
CREATE TRIGGER a001_new_worker_bank_required BEFORE INSERT ON public.workers FOR EACH ROW EXECUTE FUNCTION onboarding_private.require_new_bank();
-- Last-line protection also covers manual/older writers; existing registered workers are unaffected.
CREATE FUNCTION onboarding_private.guard_draft_work() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$BEGIN
 IF EXISTS(SELECT 1 FROM onboarding_private.drafts WHERE worker_id=NEW.worker_id AND state='draft') THEN RAISE EXCEPTION 'onboarding_incomplete';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER zzzz_incomplete_worker_guard BEFORE INSERT OR UPDATE ON public.bookings FOR EACH ROW EXECUTE FUNCTION onboarding_private.guard_draft_work();
CREATE TRIGGER zzzz_incomplete_worker_guard BEFORE INSERT OR UPDATE ON public.booking_requests FOR EACH ROW EXECUTE FUNCTION onboarding_private.guard_draft_work();
CREATE TRIGGER zzzz_incomplete_worker_guard BEFORE INSERT OR UPDATE ON public.booking_prealert_sends FOR EACH ROW EXECUTE FUNCTION onboarding_private.guard_draft_work();
CREATE TRIGGER zzzz_incomplete_worker_guard BEFORE INSERT OR UPDATE ON public.worker_payouts FOR EACH ROW EXECUTE FUNCTION onboarding_private.guard_draft_work();
-- Only metadata is surfaced on recovery; full numbers and encryption material stay service-only.
ALTER FUNCTION public.rpd_onboarding_state(uuid) RENAME TO rpd_onboarding_state_before_mandatory;
CREATE FUNCTION public.rpd_onboarding_state(p_actor uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$DECLARE c onboarding_private.manual_candidates;result jsonb;BEGIN
 PERFORM onboarding_private.require_pilot(p_actor);
 result:=public.rpd_onboarding_state_before_mandatory(p_actor);
 SELECT * INTO c FROM onboarding_private.manual_candidates WHERE actor_id=p_actor ORDER BY created_at DESC,id LIMIT 1;
 RETURN result||jsonb_build_object('bank_details_required',true,'manual_bank',CASE WHEN c.id IS NULL THEN NULL ELSE onboarding_private.safe_manual(c) END);
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA onboarding_private FROM PUBLIC,anon,authenticated,service_role;
DO $$DECLARE f record;BEGIN
 FOR f IN SELECT p.oid::regprocedure AS signature,p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'rpd_onboarding_%' LOOP
  EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC,anon,authenticated,service_role',f.signature);
  IF f.proname NOT LIKE '%before_mandatory' THEN EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO service_role',f.signature);END IF;
 END LOOP;
END $$;
COMMIT;