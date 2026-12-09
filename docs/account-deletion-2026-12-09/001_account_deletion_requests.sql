-- W09-06 — STAGED FOR ADMIN REVIEW ONLY. NOT APPLIED.
-- Own-session deletion requests only. This migration does not delete a worker,
-- an auth user, bookings, payouts or legally required financial records.

BEGIN;

CREATE TABLE public.worker_account_deletion_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  worker_id uuid NOT NULL REFERENCES public.workers(id) ON DELETE RESTRICT,
  auth_user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'completed')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid,
  review_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.worker_account_deletion_requests TO authenticated;
GRANT ALL ON public.worker_account_deletion_requests TO service_role;
ALTER TABLE public.worker_account_deletion_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY worker_account_deletion_requests_admin_read
  ON public.worker_account_deletion_requests FOR SELECT TO authenticated
  USING (COALESCE(public.is_admin(), false));

CREATE UNIQUE INDEX worker_account_deletion_one_open_request
  ON public.worker_account_deletion_requests(worker_id) WHERE status IN ('pending', 'approved');
CREATE INDEX worker_account_deletion_admin_queue
  ON public.worker_account_deletion_requests(status, requested_at);

CREATE OR REPLACE FUNCTION public._my_worker_id_for_deletion()
RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  SELECT id FROM public.workers
   WHERE auth.uid() IS NOT NULL AND (user_id = auth.uid()::text OR id = auth.uid())
   LIMIT 1;
$$;
REVOKE ALL ON FUNCTION public._my_worker_id_for_deletion() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public._my_worker_id_for_deletion() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.request_worker_account_deletion()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_worker uuid := public._my_worker_id_for_deletion();
  v_existing public.worker_account_deletion_requests%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'not_signed_in');
  END IF;
  IF v_worker IS NULL THEN
    RETURN jsonb_build_object('success', false, 'error', 'worker_not_found');
  END IF;

  SELECT * INTO v_existing FROM public.worker_account_deletion_requests
   WHERE worker_id = v_worker AND status IN ('pending', 'approved')
   ORDER BY requested_at DESC LIMIT 1;
  IF v_existing.id IS NOT NULL THEN
    RETURN jsonb_build_object('success', true, 'outcome', 'already_requested', 'status', v_existing.status);
  END IF;

  -- Serialise requests for this worker and prevent two open requests.
  PERFORM 1 FROM public.workers WHERE id = v_worker FOR UPDATE;
  IF EXISTS (SELECT 1 FROM public.bookings
    WHERE worker_id = v_worker AND status IN ('assigned', 'accepted', 'confirmed', 'on_the_way', 'started', 'in_progress')) THEN
    RETURN jsonb_build_object('success', false, 'error', 'active_booking');
  END IF;
  IF EXISTS (SELECT 1 FROM public.worker_payouts
    WHERE worker_id = v_worker AND COALESCE(status, 'pending') NOT IN ('paid', 'reversed', 'cancelled')) THEN
    RETURN jsonb_build_object('success', false, 'error', 'outstanding_earnings');
  END IF;

  INSERT INTO public.worker_account_deletion_requests(worker_id, auth_user_id)
  VALUES (v_worker, auth.uid());
  RETURN jsonb_build_object('success', true, 'outcome', 'requested', 'status', 'pending');
END;
$$;
REVOKE ALL ON FUNCTION public.request_worker_account_deletion() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_worker_account_deletion() TO authenticated;

CREATE OR REPLACE FUNCTION public.get_my_worker_account_deletion_status()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE
  v_worker uuid := public._my_worker_id_for_deletion();
  v_status text;
BEGIN
  IF auth.uid() IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'not_signed_in'); END IF;
  IF v_worker IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'worker_not_found'); END IF;
  SELECT status INTO v_status FROM public.worker_account_deletion_requests
   WHERE worker_id = v_worker ORDER BY requested_at DESC LIMIT 1;
  RETURN jsonb_build_object('success', true, 'status', COALESCE(v_status, 'none'));
END;
$$;
REVOKE ALL ON FUNCTION public.get_my_worker_account_deletion_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_worker_account_deletion_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_worker_account_deletion(
  p_request_id uuid, p_decision text, p_reason text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$
DECLARE v_request public.worker_account_deletion_requests%ROWTYPE;
BEGIN
  IF NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Admin access required' USING ERRCODE = '42501';
  END IF;
  IF p_decision NOT IN ('approved', 'rejected') OR length(btrim(COALESCE(p_reason, ''))) < 5 THEN
    RETURN jsonb_build_object('success', false, 'error', 'reason_required');
  END IF;
  SELECT * INTO v_request FROM public.worker_account_deletion_requests
   WHERE id = p_request_id AND status = 'pending' FOR UPDATE;
  IF v_request.id IS NULL THEN RETURN jsonb_build_object('success', false, 'error', 'request_not_pending'); END IF;

  -- Approval never deletes anything. The execution service must repeat these
  -- checks in its own transaction immediately before any account action.
  IF p_decision = 'approved' AND EXISTS (SELECT 1 FROM public.bookings
    WHERE worker_id = v_request.worker_id AND status IN ('assigned', 'accepted', 'confirmed', 'on_the_way', 'started', 'in_progress')) THEN
    RETURN jsonb_build_object('success', false, 'error', 'active_booking');
  END IF;
  IF p_decision = 'approved' AND EXISTS (SELECT 1 FROM public.worker_payouts
    WHERE worker_id = v_request.worker_id AND COALESCE(status, 'pending') NOT IN ('paid', 'reversed', 'cancelled')) THEN
    RETURN jsonb_build_object('success', false, 'error', 'outstanding_earnings');
  END IF;

  UPDATE public.worker_account_deletion_requests
     SET status = p_decision, reviewed_at = now(), reviewed_by = auth.uid(),
         review_reason = left(btrim(p_reason), 500), updated_at = now()
   WHERE id = v_request.id;
  RETURN jsonb_build_object('success', true, 'status', p_decision);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_review_worker_account_deletion(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_worker_account_deletion(uuid, text, text) TO authenticated;

COMMIT;
