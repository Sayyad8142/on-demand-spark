-- Prepared only. Suppress auto-approval/readiness audit for onboarding pending workers.
-- Preserve the original function for all existing/approved workers. Pin must match hosted capture.
BEGIN;
DO $$DECLARE body text;BEGIN
 SELECT pg_get_functiondef('public.set_worker_payout_ready()'::regprocedure) INTO body;
 IF md5(body)<>'1a154fdda19017a27061615ea37ccf41' THEN RAISE EXCEPTION 'worker_readiness_trigger_drift';END IF;
 body:=replace(body,E'BEGIN\n',E'BEGIN\n  IF EXISTS(SELECT 1 FROM onboarding_private.drafts WHERE worker_id=NEW.id) AND NEW.approval_status=''pending_approval'' THEN\n    NEW.payout_ready:=false;\n    IF NOT coalesce(NEW.bank_details_verified,false) THEN NEW.bank_verification_status:=''pending''; NEW.bank_verified_at:=NULL; END IF;\n    RETURN NEW;\n  END IF;\n');
 IF position('onboarding_private.drafts' in body)=0 THEN RAISE EXCEPTION 'readiness_patch_missing';END IF;
 EXECUTE body;
END $$;
COMMIT;