-- WORKER-BANK-BENEFICIARY-FIX-0812 — STAGED, NOT APPLIED. Requires verified backup + owner approval.
-- Changes: (1) a provider duplicate flag (review_required) no longer locks editing;
-- (2) saving different details clears that flag so the existing trigger re-registers;
-- (3) workers can request shared-account verification for their own account only.
-- Unchanged: admin 'blocked' lock, unresolved transfer-review lock, payouts, routing, retries, limits.
BEGIN;

CREATE TABLE IF NOT EXISTS public.shared_bank_verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.workers(id),
  account_fingerprint text NOT NULL,            -- sha256(account|ifsc); never the full number
  account_last4 text NOT NULL, ifsc text NOT NULL,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','approved','rejected','superseded')),
  consent_confirmed_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz, decided_by uuid, decision_note text
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sbvr_open ON public.shared_bank_verification_requests(worker_id) WHERE status = 'requested';
ALTER TABLE public.shared_bank_verification_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shared_bank_verification_requests FROM anon, authenticated;
GRANT ALL ON public.shared_bank_verification_requests TO service_role;
CREATE POLICY sbvr_admin_read ON public.shared_bank_verification_requests FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'admin'));
GRANT SELECT ON public.shared_bank_verification_requests TO authenticated;  -- admin-only via policy

CREATE OR REPLACE FUNCTION admin_private.worker_bank_status_core(p_worker_id uuid)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public','admin_private'
AS $function$
DECLARE w record; st text; reason text; can_edit boolean; submitted_at timestamptz; reg text; registered boolean; exhausted boolean; req text;
BEGIN
  SELECT * INTO w FROM workers WHERE id = p_worker_id;
  IF NOT FOUND THEN RETURN NULL; END IF;
  registered := _cashfree_bank_eligible(w.id);
  exhausted := coalesce(w.cashfree_beneficiary_retry_count,0) >= 6;
  SELECT max(created_at) INTO submitted_at FROM worker_payout_audit_log
   WHERE worker_id = p_worker_id AND action IN ('worker_bank_self_submitted','bank_details_submitted');
  SELECT status INTO req FROM shared_bank_verification_requests WHERE worker_id = p_worker_id AND status = 'requested' LIMIT 1;

  IF NOT worker_bank_fields_valid(w.bank_account_number, w.ifsc_code, w.account_holder_name, w.bank_name) THEN reg := 'not_submitted';
  ELSIF registered THEN reg := 'registered';
  ELSIF w.cashfree_beneficiary_status = 'review_required' THEN reg := 'review_required';
  ELSIF w.cashfree_beneficiary_status = 'failed' AND exhausted
    AND coalesce(w.cashfree_beneficiary_last_error,'') !~ '^\[(infrastructure|retryable)\]' THEN reg := 'failed';
  ELSE reg := 'registering';
  END IF;

  IF nullif(btrim(coalesce(w.bank_account_number,'')),'') IS NULL THEN st := 'not_submitted';
  ELSIF w.bank_verification_status = 'blocked' THEN st := 'verification_failed'; reason := 'blocked_by_admin';
  ELSIF w.bank_verification_status = 'rejected' THEN st := 'verification_failed'; reason := coalesce(nullif(btrim(w.bank_verification_notes),''),'rejected_by_admin');
  ELSIF NOT worker_bank_fields_valid(w.bank_account_number, w.ifsc_code, w.account_holder_name, w.bank_name) THEN st := 'verification_failed'; reason := 'incomplete_or_invalid_details';
  ELSIF w.bank_details_verified IS TRUE AND registered THEN st := 'verified';
  ELSIF reg = 'failed' THEN st := 'verification_failed'; reason := 'bank_registration_failed';  -- raw provider text stays in Admin
  ELSE st := 'pending';
  END IF;

  -- Only genuine locks remain: Admin block and an unresolved transfer review. A duplicate-beneficiary flag never locks editing.
  can_edit := coalesce(w.bank_verification_status,'') <> 'blocked'
    AND NOT _cashfree_needs_transfer_review(w.id,'00000000-0000-0000-0000-000000000000');
  RETURN jsonb_build_object(
    'worker_id', w.id, 'status', st, 'failure_reason', reason, 'can_edit', can_edit,
    'payout_registration', reg,
    'bank_setup_status', CASE WHEN st = 'not_submitted' THEN 'not_submitted'
      WHEN st = 'verification_failed' THEN 'needs_correction'
      WHEN reg = 'review_required' AND req IS NOT NULL THEN 'shared_review_requested'
      WHEN reg = 'review_required' THEN 'review_required'
      WHEN registered THEN 'registered'
      WHEN w.cashfree_beneficiary_status = 'failed' THEN 'retrying'
      ELSE 'registering' END,
    'manual_approval_required', reg = 'review_required' OR w.bank_verification_status = 'blocked',
    'shared_verification_available', reg = 'review_required' AND req IS NULL,
    'registration_error', NULL,   -- provider text no longer sent to the worker app
    'next_retry_at', CASE WHEN NOT registered THEN w.cashfree_beneficiary_next_retry_at END,
    'bank_verified', st = 'verified',
    'registered_at', CASE WHEN registered THEN w.cashfree_beneficiary_synced_at END,
    'account_holder_name', w.account_holder_name,
    'account_number_masked', CASE WHEN nullif(btrim(coalesce(w.bank_account_number,'')),'') IS NULL THEN NULL ELSE 'XXXX' || right(btrim(w.bank_account_number), 4) END,
    'ifsc', w.ifsc_code, 'bank_name', w.bank_name, 'submitted_at', submitted_at,
    'verified_at', CASE WHEN st = 'verified' THEN coalesce(w.bank_verified_at, w.cashfree_beneficiary_synced_at) END,
    'restricts_work', false);
END $function$;

-- submit: same validation/locks/throttle as live; additionally clears a duplicate flag when details change
-- and supersedes the worker's open shared request. The existing trigger then requests registration.
CREATE OR REPLACE FUNCTION admin_private.submit_my_bank_details(p_account_holder_name text, p_account_number text, p_account_number_confirm text, p_ifsc text, p_bank_name text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','admin_private'
AS $function$
DECLARE wid uuid; w record; cur jsonb; holder text; acct text; acct2 text; ifsc text; bank text; recent int;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  wid := _my_worker_id();
  IF wid IS NULL THEN RETURN jsonb_build_object('error','worker_not_found'); END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('worker_bank_submit:' || wid::text, 0));
  holder := btrim(coalesce(p_account_holder_name,''));
  acct := regexp_replace(coalesce(p_account_number,''), '\s', '', 'g');
  acct2 := regexp_replace(coalesce(p_account_number_confirm,''), '\s', '', 'g');
  ifsc := upper(btrim(coalesce(p_ifsc,''))); bank := btrim(coalesce(p_bank_name,''));
  IF holder = '' OR length(holder) > 100 THEN RETURN jsonb_build_object('error','account_holder_required'); END IF;
  IF acct !~ '^[0-9]{9,18}$' THEN RETURN jsonb_build_object('error','invalid_account'); END IF;
  IF acct <> acct2 THEN RETURN jsonb_build_object('error','account_mismatch'); END IF;
  IF ifsc !~ '^[A-Z]{4}0[A-Z0-9]{6}$' THEN RETURN jsonb_build_object('error','invalid_ifsc'); END IF;
  IF bank = '' OR length(bank) > 100 THEN RETURN jsonb_build_object('error','bank_name_required'); END IF;
  PERFORM pg_advisory_xact_lock(hashtext('hybrid_worker:'||wid::text));
  cur := worker_bank_status_core(wid);
  IF (cur->>'can_edit')::boolean IS NOT TRUE THEN RETURN jsonb_build_object('error','bank_blocked','bank',cur); END IF;
  SELECT * INTO w FROM workers WHERE id = wid FOR UPDATE;
  IF btrim(coalesce(w.bank_account_number,'')) = acct AND upper(btrim(coalesce(w.ifsc_code,''))) = ifsc
     AND btrim(coalesce(w.account_holder_name,'')) = holder AND btrim(coalesce(w.bank_name,'')) = bank THEN
    IF cur->>'status' = 'verification_failed' THEN RETURN jsonb_build_object('error','same_details_as_failed','bank',cur); END IF;
    RETURN jsonb_build_object('success', true, 'outcome', 'unchanged', 'bank', cur);
  END IF;
  SELECT count(*) INTO recent FROM worker_payout_audit_log
   WHERE worker_id = wid AND action = 'worker_bank_self_submitted' AND created_at > now() - interval '24 hours';
  IF recent >= 5 THEN RETURN jsonb_build_object('error','too_many_attempts'); END IF;
  UPDATE workers SET account_holder_name = holder, bank_account_number = acct, ifsc_code = ifsc, bank_name = bank,
    bank_verification_status = 'pending', bank_verification_notes = NULL, bank_details_verified = false, bank_details_source = 'worker_app',
    cashfree_beneficiary_status = CASE WHEN cashfree_beneficiary_status = 'review_required' THEN 'pending' ELSE cashfree_beneficiary_status END,
    cashfree_review_reason = NULL, cashfree_review_flagged_at = NULL, cashfree_review_related_worker_id = NULL,
    cashfree_shared_bank_approved_at = NULL, cashfree_shared_bank_approved_by = NULL
  WHERE id = wid;
  UPDATE shared_bank_verification_requests SET status = 'superseded', decided_at = now() WHERE worker_id = wid AND status = 'requested';
  INSERT INTO worker_payout_audit_log(worker_id, action, details) VALUES (wid, 'worker_bank_self_submitted', jsonb_build_object(
    'account_last4', right(acct,4), 'ifsc', ifsc, 'previous_status', cur->>'status',
    'previous_setup', cur->>'bank_setup_status', 'by_login', auth.uid()));
  RETURN jsonb_build_object('success', true, 'outcome', CASE WHEN cur->>'status' = 'not_submitted' THEN 'submitted' ELSE 'corrected' END,
    'bank', worker_bank_status_core(wid));
END $function$;

CREATE OR REPLACE FUNCTION public.request_shared_bank_verification(p_consent_confirmed boolean)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public','admin_private'
AS $function$
DECLARE wid uuid; w record;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'not_signed_in'; END IF;
  IF p_consent_confirmed IS NOT TRUE THEN RETURN jsonb_build_object('error','consent_required'); END IF;
  wid := admin_private._my_worker_id();              -- identity from the session only
  IF wid IS NULL THEN RETURN jsonb_build_object('error','worker_not_found'); END IF;
  SELECT * INTO w FROM workers WHERE id = wid FOR UPDATE;
  IF w.cashfree_beneficiary_status IS DISTINCT FROM 'review_required' THEN RETURN jsonb_build_object('error','not_eligible'); END IF;
  IF EXISTS (SELECT 1 FROM shared_bank_verification_requests WHERE worker_id = wid AND status = 'requested') THEN
    RETURN jsonb_build_object('success', true, 'outcome', 'already_requested'); END IF;
  INSERT INTO shared_bank_verification_requests(worker_id, account_fingerprint, account_last4, ifsc, consent_confirmed_at)
  VALUES (wid, encode(extensions.digest(btrim(w.bank_account_number)||'|'||upper(w.ifsc_code),'sha256'),'hex'), right(btrim(w.bank_account_number),4), upper(w.ifsc_code), now());
  INSERT INTO worker_payout_audit_log(worker_id, action, details) VALUES (wid, 'worker_shared_bank_verification_requested', jsonb_build_object('account_last4', right(btrim(w.bank_account_number),4), 'by_login', auth.uid()));
  RETURN jsonb_build_object('success', true, 'outcome', 'requested');
END $function$;
REVOKE ALL ON FUNCTION public.request_shared_bank_verification(boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_shared_bank_verification(boolean) TO authenticated;
COMMIT;
