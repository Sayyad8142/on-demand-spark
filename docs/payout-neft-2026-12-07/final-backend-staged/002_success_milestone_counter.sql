-- STAGED ONLY: verified recoverable database backup and live definition drift check required. No financial data changes.
CREATE OR REPLACE FUNCTION public.enqueue_payout_success_notification(_payout_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE p worker_payouts; tf jsonb; m text; lim int; ok int; rem int; amt text; rail text; att int; rec boolean; k text; d jsonb;
BEGIN
 SELECT * INTO p FROM worker_payouts WHERE id=_payout_id;
 IF p.id IS NULL OR p.status<>'paid' OR p.paid_at IS NULL OR NOT _payout_is_v2_fresh(p) THEN RETURN; END IF;
 INSERT INTO payout_success_notifications(payout_id) VALUES(p.id) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN; END IF;
 amt:=_payout_amount_text(p.payout_amount);
 BEGIN tf:=coalesce(_payout_item_transfer_fields(p.id),'{}'::jsonb); EXCEPTION WHEN OTHERS THEN tf:='{}'::jsonb; END;
 m:=tf->>'transfer_method';
 rail:=CASE WHEN p.provider='razorpayx' THEN 'razorpayx_upi'
            WHEN m IS NOT NULL AND m<>'CASH' THEN coalesce(nullif(p.provider,''),'cashfree')||'_'||lower(m) END;
 att:=(SELECT coalesce(max(a.attempt_no),0) FROM worker_payout_attempts a WHERE a.payout_id=p.id);
 rec:=att>1;
 d:=jsonb_build_object('amount',amt,'amount_inr',amt,'currency','INR','attempt_no',att,'is_recovered',rec)
   ||jsonb_strip_nulls(jsonb_build_object('payout_rail',rail,'transfer_method',m,'transfer_method_source',tf->>'transfer_method_source',
      'requested_transfer_method',tf->>'requested_transfer_method','actual_transfer_method',tf->>'actual_transfer_method'));
 IF p.payout_type='daily_batch' THEN
  k:=CASE WHEN rec THEN 'PAYOUT_SUCCESS_RECOVERED' ELSE 'DAILY_SUCCESS' END;
  PERFORM _notify_payout_localized('success:'||p.id,p.worker_id,p.id,'PAYOUT_SUCCESS',k,d||jsonb_build_object('payout_type','daily_batch'));
 ELSE
  SELECT instant_limit INTO lim FROM payout_programme_settings WHERE id=1;
  SELECT count(*) INTO ok FROM worker_payouts x WHERE x.worker_id=p.worker_id AND x.payout_type='instant' AND x.status='paid'
    AND x.paid_at IS NOT NULL AND x.provider='cashfree' AND coalesce(x.payout_source,'system')='system'
    AND public._payout_is_v2_fresh(x);
  rem:=greatest(0,lim-ok);
  k:=CASE WHEN rec THEN 'PAYOUT_SUCCESS_RECOVERED' ELSE 'INSTANT_SUCCESS' END;
  PERFORM _notify_payout_localized('success:'||p.id,p.worker_id,p.id,'PAYOUT_SUCCESS',k,
    d||jsonb_build_object('remaining',rem,'limit',lim,'payout_type',coalesce(p.payout_type,'instant')));
  IF p.payout_type='instant' AND rem=1 THEN
   PERFORM _notify_payout_localized('instant_one_left:'||p.worker_id,p.worker_id,p.id,'INSTANT_ONE_LEFT','INSTANT_ONE_LEFT',jsonb_build_object('remaining',1,'limit',lim));
  ELSIF p.payout_type='instant' AND rem=0 THEN
   PERFORM _notify_payout_localized('instant_completed:'||p.worker_id,p.worker_id,p.id,'INSTANT_COMPLETED','INSTANT_COMPLETED',jsonb_build_object('remaining',0,'limit',lim));
  END IF;
 END IF;
 IF rec THEN
  INSERT INTO worker_payout_notifications(dedupe_key,worker_id,payout_id,event_type,payload,enqueue_error)
   VALUES('recovered:'||p.id,p.worker_id,p.id,'PAYOUT_RECOVERED',d||jsonb_build_object('audit_only',true),'audit_only_no_push') ON CONFLICT DO NOTHING;
 END IF;
EXCEPTION WHEN OTHERS THEN NULL;
END $function$;
