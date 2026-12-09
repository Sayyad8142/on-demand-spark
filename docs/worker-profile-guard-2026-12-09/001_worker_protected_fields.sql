-- STAGED — not applied. Admin must confirm the admin check (public.is_admin()) before running.
-- Signed-in workers may not change approval, blocking, payout readiness, bank verification,
-- ratings, scores/tiers, deletion or linkage fields on public.workers. Server code
-- (SECURITY DEFINER RPCs, service role) and admins are unaffected.
CREATE OR REPLACE FUNCTION public.guard_worker_protected_fields()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  protected text[] := ARRAY[
    'id','user_id','phone',
    'approval_status','approval_rejection_reason','approval_reviewed_at','approval_reviewed_by',
    'availability_requires_approval','is_active',
    'is_blocked','blocked_at','blocked_by','blocked_reason','blocked_until',
    'payout_ready','payout_verified_at','payout_last_error','bank_details_verified',
    'bank_verification_status','bank_verification_notes','bank_verified_at',
    'cashfree_beneficiary_id','cashfree_beneficiary_status','cashfree_review_flagged_at',
    'cashfree_review_reason','cashfree_review_related_worker_id',
    'cashfree_shared_bank_approved_at','cashfree_shared_bank_approved_by',
    'rating','total_ratings','admin_override_rating','rating_bucket',
    'priority_score','priority_score_updated_at','score_reason','reliability_score',
    'reachability_score','reachability_status','acceptance_rate_7d','admin_fault_7d',
    'not_reached_7d','total_requests_7d','is_core_worker',
    'total_bookings_completed','total_earnings','first_booking_completed_at','last_booking_completed_at',
    'dispatch_cooldown_until','push_deprioritized_until','push_block_reason','respect_availability',
    'reconnect_paused_by_admin','deleted_at','deleted_by','deletion_reason','pending_permanent_delete_at'
  ];
  o jsonb := to_jsonb(OLD);
  n jsonb := to_jsonb(NEW);
  c text;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') OR coalesce(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;
  FOREACH c IN ARRAY protected LOOP
    IF (o -> c) IS DISTINCT FROM (n -> c) THEN
      RAISE EXCEPTION 'WORKER_FIELD_PROTECTED:%', c USING ERRCODE = '42501';
    END IF;
  END LOOP;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_guard_worker_protected_fields ON public.workers;
CREATE TRIGGER trg_guard_worker_protected_fields
  BEFORE UPDATE ON public.workers
  FOR EACH ROW EXECUTE FUNCTION public.guard_worker_protected_fields();
