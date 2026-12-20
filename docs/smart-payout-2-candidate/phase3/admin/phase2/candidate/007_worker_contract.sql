-- Shared strict Worker v2 reader. Admin contracts stay separate. ISOLATED ONLY.
BEGIN;
CREATE FUNCTION smart_payout.safe_state(s text,hold text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT CASE WHEN s='owner_settled' THEN 'manually_settled' WHEN s='historical_unknown' THEN 'reconciliation_pending'
 WHEN s='paid' THEN 'paid' WHEN s='reversed' THEN 'returned' WHEN s='processing' THEN 'processing'
 WHEN s='failed' OR hold IS NOT NULL THEN 'held' ELSE 'pending' END$$;
CREATE FUNCTION smart_payout.worker_v2(bcursor bigint,pcursor uuid,lim integer,expected_revision text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE wid uuid;sess text;w smart_payout.worker_state;d smart_payout.destinations;r jsonb;rev text;bk jsonb;pay jsonb;summary jsonb;cert boolean;plan text;reason text;st text;bn bigint;pn uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required';END IF;
 sess:=auth.jwt()->>'session_id';IF sess IS NULL OR sess='' THEN RAISE EXCEPTION 'session identity required';END IF;
 IF lim NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'page limit 1..100';END IF;
 SELECT id INTO wid FROM public.workers WHERE user_id=auth.uid()::text AND deleted_at IS NULL;
 IF wid IS NULL THEN RAISE EXCEPTION 'worker identity unavailable';END IF;
 SELECT * INTO w FROM smart_payout.worker_state WHERE worker_id=wid;
 SELECT * INTO d FROM smart_payout.destinations WHERE id=w.active_destination AND worker_id=wid;
 cert:=coalesce(w.history_certified,false);
 SELECT md5(coalesce(w::text,'not_enrolled')||coalesce(d::text,'')||
 coalesce((SELECT jsonb_agg(to_jsonb(o) ORDER BY ordinal)::text FROM smart_payout.obligations o WHERE worker_id=wid),'')||
 coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY id)::text FROM smart_payout.transfers t WHERE worker_id=wid),'')) INTO rev;
 IF expected_revision IS NOT NULL AND expected_revision<>rev THEN RAISE EXCEPTION 'revision_changed_restart_pagination';END IF;
 plan:=CASE WHEN NOT cert OR d.id IS NULL THEN 'unavailable' WHEN smart_payout.bank_ready(d) THEN 'bank_daily'
 WHEN d.method='upi' AND d.format_valid AND d.beneficiary_registered THEN CASE WHEN w.eligible_count<3 THEN 'upi_instant' WHEN w.eligible_count<10 THEN 'upi_daily' ELSE 'upi_weekly' END ELSE 'unavailable' END;
 reason:=CASE WHEN w.worker_id IS NULL THEN 'not_enrolled' WHEN NOT cert THEN 'history_reconciliation' WHEN d.id IS NULL THEN 'payment_details_required' WHEN plan='unavailable' THEN 'bank_review' ELSE 'execution_not_authorized' END;
 SELECT jsonb_build_object('pending_paise',coalesce(sum(amount_paise) FILTER(WHERE state='pending'),0),
 'processing_paise',coalesce(sum(amount_paise) FILTER(WHERE state='processing'),0),'paid_paise',coalesce(sum(amount_paise) FILTER(WHERE state='paid'),0),
 'held_paise',coalesce(sum(amount_paise) FILTER(WHERE state='held'),0),'returned_paise',coalesce(sum(amount_paise) FILTER(WHERE state='returned'),0),
 'manually_settled_paise',coalesce(sum(amount_paise) FILTER(WHERE state='manually_settled'),0),'reconciliation_pending_paise',coalesce(sum(amount_paise) FILTER(WHERE state='reconciliation_pending'),0),
 'recorded_total_paise',coalesce(sum(amount_paise),0)) INTO summary FROM (SELECT amount_paise,smart_payout.safe_state(state,hold_reason) state FROM smart_payout.obligations WHERE worker_id=wid) x;
 st:=CASE WHEN (summary->>'reconciliation_pending_paise')::bigint>0 THEN 'reconciliation_pending' WHEN (summary->>'processing_paise')::bigint>0 THEN 'processing'
 WHEN (summary->>'held_paise')::bigint>0 THEN 'held' WHEN (summary->>'returned_paise')::bigint>0 THEN 'returned' WHEN (summary->>'pending_paise')::bigint>0 THEN 'pending'
 WHEN (summary->>'paid_paise')::bigint>0 THEN 'paid' WHEN (summary->>'manually_settled_paise')::bigint>0 THEN 'manually_settled' ELSE 'pending' END;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',booking_id,'obligation_id',id,'ordinal',ordinal,'completed_at',eligible_at,'earnings_paise',amount_paise,
 'plan',CASE classification WHEN 'instant_upi' THEN 'upi_instant' WHEN 'daily_upi' THEN 'upi_daily' WHEN 'weekly_upi' THEN 'upi_weekly' ELSE 'bank_daily' END,
 'settlement_route',CASE settlement_route WHEN 'instant_upi' THEN 'upi_instant' WHEN 'daily_upi' THEN 'upi_daily' WHEN 'weekly_upi' THEN 'upi_weekly' ELSE 'bank_daily' END,
 'status',smart_payout.safe_state(state,hold_reason),'next_processing_at',NULL,'approved_retry_at',NULL) ORDER BY ordinal DESC),'[]'::jsonb),min(ordinal) INTO bk,bn
 FROM (SELECT * FROM smart_payout.obligations WHERE worker_id=wid AND (bcursor IS NULL OR ordinal<bcursor) ORDER BY ordinal DESC LIMIT lim) q;
 SELECT coalesce(jsonb_agg(jsonb_build_object('id',t.id,'amount_paise',t.amount_paise,'at',t.created_at,'method',CASE t.method WHEN 'bank' THEN 'cashfree_neft' ELSE 'upi' END,
 'status',CASE t.status WHEN 'reversed' THEN 'returned' ELSE t.status END,'next_processing_at',NULL,'approved_retry_at',NULL,
 'membership',(SELECT jsonb_agg(jsonb_build_object('booking_id',o.booking_id,'obligation_id',o.id,'amount_paise',o.amount_paise,'active',a.active) ORDER BY o.ordinal) FROM smart_payout.allocations a JOIN smart_payout.obligations o ON o.id=a.obligation_id WHERE a.transfer_id=t.id)) ORDER BY t.id DESC),'[]'::jsonb) INTO pay
 FROM (SELECT * FROM smart_payout.transfers WHERE worker_id=wid AND (pcursor IS NULL OR id<pcursor) ORDER BY id DESC LIMIT lim) t;
 pn:=CASE WHEN jsonb_array_length(pay)>0 THEN (pay->(jsonb_array_length(pay)-1)->>'id')::uuid ELSE NULL END;
 r:=jsonb_build_object('contract','smart-payout-worker-v2','policy_version','smart_booking_v2','account_key',md5(wid::text||':'||sess),'revision',rev,'server_now',now(),'valid_until',now()+interval '2 minutes',
 'feature_authorized',false,'upi_collection_authorized',false,'upi_execution_authorized',false,
 'methods',coalesce((SELECT jsonb_agg(jsonb_build_object('method',method,'status',CASE WHEN (method='bank' AND smart_payout.bank_ready(x)) OR (method='upi' AND format_valid AND beneficiary_registered) THEN 'accepted' ELSE 'checking' END,'masked_details',masked_details) ORDER BY version) FROM smart_payout.destinations x WHERE worker_id=wid),'[]'::jsonb),
 'method',CASE WHEN plan='bank_daily' THEN 'bank' WHEN plan LIKE 'upi_%' THEN 'upi' ELSE 'none' END,'plan',plan,'history_certified',cert,
 'eligible_completed_bookings',CASE WHEN cert THEN w.eligible_count ELSE NULL END,'instant_opportunities_remaining',CASE WHEN cert THEN greatest(0,3-w.eligible_count) ELSE NULL END,
 'bookings_before_weekly',CASE WHEN cert THEN greatest(0,10-w.eligible_count) ELSE NULL END,'actual_successful_payout_count',(SELECT count(*) FROM smart_payout.transfers WHERE worker_id=wid AND status='paid'),
 'bank_status',CASE WHEN smart_payout.bank_ready(d) THEN 'accepted' WHEN EXISTS(SELECT 1 FROM smart_payout.destinations WHERE worker_id=wid AND method='bank') THEN 'checking' ELSE 'not_added' END,
 'passbook_status',CASE WHEN d.document_accepted THEN 'accepted' WHEN d.document_submitted THEN 'checking' ELSE 'missing' END,'bank_daily_eligible',smart_payout.bank_ready(d),
 'payment_status',st,'summary',summary,'next_processing_at',NULL,'approved_retry_at',NULL,'reason_code',reason,
 'action_code',CASE reason WHEN 'payment_details_required' THEN 'add_payment_method' WHEN 'bank_review' THEN 'complete_bank_review' WHEN 'history_reconciliation' THEN 'contact_support' ELSE 'none' END,
 'bookings',bk,'payments',pay,
 'booking_page',jsonb_build_object('next_cursor',CASE WHEN EXISTS(SELECT 1 FROM smart_payout.obligations WHERE worker_id=wid AND ordinal<bn) THEN bn::text ELSE NULL END,'total_records',(SELECT count(*) FROM smart_payout.obligations WHERE worker_id=wid)),
 'payment_page',jsonb_build_object('next_cursor',CASE WHEN EXISTS(SELECT 1 FROM smart_payout.transfers WHERE worker_id=wid AND id<pn) THEN pn::text ELSE NULL END,'total_records',(SELECT count(*) FROM smart_payout.transfers WHERE worker_id=wid)));
 RETURN r;
END$$;
DROP FUNCTION public.get_my_smart_payout_contract();
CREATE FUNCTION public.get_my_smart_payout_contract(p_booking_cursor bigint DEFAULT NULL,p_payment_cursor uuid DEFAULT NULL,p_limit integer DEFAULT 50,p_revision text DEFAULT NULL) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT smart_payout.worker_v2(p_booking_cursor,p_payment_cursor,p_limit,p_revision)$$;
-- Revoke obsolete private Worker-readable v1 entry point (Admin still has its explicit reader).
REVOKE ALL ON FUNCTION smart_payout.my_contract() FROM authenticated;
REVOKE ALL ON FUNCTION smart_payout.worker_v2(bigint,uuid,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION smart_payout.worker_v2(bigint,uuid,integer,text) TO authenticated;
REVOKE ALL ON FUNCTION public.get_my_smart_payout_contract(bigint,uuid,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.get_my_smart_payout_contract(bigint,uuid,integer,text) TO authenticated;
COMMIT;
