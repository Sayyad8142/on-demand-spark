-- ISOLATED ONLY. Review with 006–007; never copy into active migrations.
BEGIN;
ALTER TABLE smart_payout.transfers ADD COLUMN approval_state text CHECK(approval_state IN ('pending','approved','rejected'));
CREATE TABLE smart_payout.webhook_receipts(event_id text PRIMARY KEY,payload_hash text NOT NULL,received_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE smart_payout.webhook_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_payout.webhook_receipts FROM PUBLIC,anon,authenticated;
GRANT ALL ON smart_payout.webhook_receipts TO service_role;
CREATE TRIGGER immutable_receipts BEFORE UPDATE OR DELETE ON smart_payout.webhook_receipts FOR EACH ROW EXECUTE FUNCTION smart_payout.immutable();
CREATE FUNCTION smart_payout.record_razorpay_event(eid text,hash text,tid uuid,ref text,amount bigint,provider_status text,observed timestamptz) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE oldhash text;result text;outcome text;BEGIN
 -- Only the signed raw-body server boundary calls this; no worker/admin can invent evidence.
 IF eid IS NULL OR eid='' OR length(hash)<>64 THEN RAISE EXCEPTION 'event identity required';END IF;
 PERFORM pg_advisory_xact_lock(hashtext('rx-webhook:'||eid));
 SELECT payload_hash INTO oldhash FROM smart_payout.webhook_receipts WHERE event_id=eid;
 IF FOUND THEN IF oldhash<>hash THEN RAISE EXCEPTION 'conflicting replay';END IF;RETURN 'duplicate';END IF;
 outcome:=CASE provider_status WHEN 'pending' THEN 'processing' WHEN 'processing' THEN 'processing' WHEN 'queued' THEN 'processing' WHEN 'processed' THEN 'paid' WHEN 'rejected' THEN 'failed' WHEN 'failed' THEN 'failed' WHEN 'reversed' THEN 'reversed' ELSE 'unknown' END;
 result:=smart_payout.apply_event('razorpayx',eid,hash,tid,ref,amount,outcome,observed,'signed_webhook');
 IF result='applied' THEN UPDATE smart_payout.transfers SET approval_state=CASE provider_status WHEN 'pending' THEN 'pending' WHEN 'rejected' THEN 'rejected' WHEN 'processing' THEN 'approved' WHEN 'processed' THEN 'approved' ELSE approval_state END WHERE id=tid;END IF;
 INSERT INTO smart_payout.webhook_receipts(event_id,payload_hash) VALUES(eid,hash);RETURN result;
END$$;
REVOKE ALL ON FUNCTION smart_payout.record_razorpay_event(text,text,uuid,text,bigint,text,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION smart_payout.record_razorpay_event(text,text,uuid,text,bigint,text,timestamptz) TO service_role;
-- Preserve safe private pending-approval presentation without changing existing finality states.
DO $$DECLARE body text;BEGIN
 SELECT pg_get_functiondef('smart_payout.worker_v2(bigint,uuid,integer,text)'::regprocedure) INTO body;
 body:=replace(body,'CASE t.status WHEN ''reversed'' THEN ''returned'' ELSE t.status END','CASE WHEN t.status=''processing'' AND t.approval_state=''pending'' THEN ''pending_approval'' WHEN t.status=''reversed'' THEN ''returned'' ELSE t.status END');EXECUTE body;
END$$;
-- Null approval expiry must fail closed; unresolved older reservations remain capacity obligations.
DO $$DECLARE body text;BEGIN
 SELECT pg_get_functiondef('smart_payout.reserve(uuid)'::regprocedure) INTO body;
 body:=replace(body,'OR l.approval_valid_until<=now()','OR l.approval_valid_until IS NULL OR l.approval_valid_until<=now()');
 body:=replace(body,'WHERE state IN (''reserved'',''unknown'')','WHERE state IN (''reserved'',''unknown'') OR (state=''success'' AND reserved_at>=l.balance_at)');
 EXECUTE body;
END$$;
-- Prepared but NEVER claimed/submitted originals can be superseded on an accepted bank upgrade.
ALTER TABLE smart_payout.transfers DROP CONSTRAINT transfers_status_check;
ALTER TABLE smart_payout.transfers ADD CONSTRAINT transfers_status_check CHECK(status IN ('prepared','processing','unknown','paid','failed','reversed','superseded'));
DO $$DECLARE body text;BEGIN
 SELECT pg_get_functiondef('smart_payout.upgrade_bank(uuid,uuid)'::regprocedure) INTO body;
 body:=replace(body,'UPDATE smart_payout.worker_state SET active_destination=did',
 $patch$UPDATE smart_payout.obligations o SET state='queued' WHERE o.worker_id=wid AND o.state='allocated' AND EXISTS(SELECT 1 FROM smart_payout.allocations a JOIN smart_payout.transfers t ON t.id=a.transfer_id WHERE a.obligation_id=o.id AND a.active AND t.status='prepared' AND t.claimed_at IS NULL AND t.provider_ref IS NULL AND NOT EXISTS(SELECT 1 FROM smart_payout.reservations WHERE transfer_id=t.id) AND NOT EXISTS(SELECT 1 FROM smart_payout.canonical_binding b WHERE b.transfer_id=t.id AND b.attempt_id IS NOT NULL));
 UPDATE smart_payout.allocations a SET active=false FROM smart_payout.obligations o WHERE o.id=a.obligation_id AND o.worker_id=wid AND o.state='queued' AND a.active;
 UPDATE smart_payout.transfers t SET status='superseded' WHERE t.worker_id=wid AND t.status='prepared' AND t.claimed_at IS NULL AND NOT EXISTS(SELECT 1 FROM smart_payout.allocations WHERE transfer_id=t.id AND active);
 UPDATE smart_payout.worker_state SET active_destination=did$patch$);EXECUTE body;
 SELECT pg_get_functiondef('smart_payout.worker_v2(bigint,uuid,integer,text)'::regprocedure) INTO body;
 body:=replace(body,'WHEN t.status=''reversed'' THEN ''returned''','WHEN t.status=''superseded'' THEN ''cancelled_unsent'' WHEN t.status=''reversed'' THEN ''returned''');EXECUTE body;
END$$;
-- Recovery uses the effective route; original earning classification remains immutable.
DO $$DECLARE body text;BEGIN
 SELECT pg_get_functiondef('smart_payout.authorize_recovery(uuid,text,text)'::regprocedure) INTO body;
 body:=replace(body,'o.classification=''weekly_upi''','o.settlement_route=''weekly_upi''');EXECUTE body;
END$$;
COMMIT;
