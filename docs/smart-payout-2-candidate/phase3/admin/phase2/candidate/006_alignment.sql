-- ISOLATED OVERLAY after reviewed 001–004. No production installation or scheduling authorized.
BEGIN;
ALTER TABLE smart_payout.obligations ADD COLUMN settlement_route text;
UPDATE smart_payout.obligations SET settlement_route=classification;
ALTER TABLE smart_payout.obligations ALTER COLUMN settlement_route SET NOT NULL;
ALTER TABLE smart_payout.obligations ADD CONSTRAINT settlement_route_values CHECK(settlement_route IN ('instant_upi','daily_upi','weekly_upi','daily_bank'));
-- New records inherit the immutable earning classification. Rerouting changes only settlement_route.
CREATE FUNCTION smart_payout.freeze_classification() RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $$BEGIN
 IF TG_OP='INSERT' THEN NEW.settlement_route:=NEW.classification;
 ELSIF ROW(NEW.booking_id,NEW.earning_id,NEW.worker_id,NEW.ordinal,NEW.amount_paise,NEW.classification,NEW.policy_version)
 IS DISTINCT FROM ROW(OLD.booking_id,OLD.earning_id,OLD.worker_id,OLD.ordinal,OLD.amount_paise,OLD.classification,OLD.policy_version) THEN RAISE EXCEPTION 'immutable earning classification';END IF;
 RETURN NEW;END$$;
CREATE TRIGGER freeze_classification BEFORE INSERT OR UPDATE ON smart_payout.obligations FOR EACH ROW EXECUTE FUNCTION smart_payout.freeze_classification();
CREATE OR REPLACE FUNCTION smart_payout.upgrade_bank(wid uuid,did uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d smart_payout.destinations;n integer;BEGIN
 PERFORM 1 FROM smart_payout.worker_state WHERE worker_id=wid FOR UPDATE;
 SELECT * INTO d FROM smart_payout.destinations WHERE id=did AND worker_id=wid;
 IF NOT smart_payout.bank_ready(d) THEN RAISE EXCEPTION 'accepted document ownership and beneficiary required';END IF;
 UPDATE smart_payout.worker_state SET active_destination=did,updated_at=now() WHERE worker_id=wid;
 UPDATE smart_payout.obligations o SET settlement_route='daily_bank',due_at=smart_payout.next_cycle(now(),false),hold_reason=NULL
 WHERE worker_id=wid AND state='queued' AND NOT EXISTS(SELECT 1 FROM smart_payout.allocations a WHERE a.obligation_id=o.id AND a.active);
 GET DIAGNOSTICS n=ROW_COUNT;
 INSERT INTO smart_payout.journal(event_key,event_type,evidence_hash,actor,reason) VALUES('upgrade:'||did,'bank_upgrade',d.evidence_hash,auth.uid(),n||' unsent obligations rerouted; original classification preserved') ON CONFLICT DO NOTHING;
 RETURN n;END$$;
-- Use route, not original classification, for the existing candidate's preparation function.
DO $$DECLARE body text;BEGIN
 SELECT pg_get_functiondef('smart_payout.prepare(uuid,timestamptz)'::regprocedure) INTO body;
 body:=replace(body,'o.classification','o.settlement_route');body:=replace(body,'g.classification','g.settlement_route');EXECUTE body;
END$$;
CREATE TABLE smart_payout.operational_proposals (
 id boolean PRIMARY KEY DEFAULT true CHECK(id),enabled boolean NOT NULL DEFAULT false CHECK(NOT enabled),
 grace_days integer NOT NULL DEFAULT 30 CHECK(grace_days>0),reminder_days integer[] NOT NULL DEFAULT ARRAY[15,7,3,1],
 combine_saturday boolean NOT NULL DEFAULT true,retention_days integer CHECK(retention_days>0),launch_at timestamptz,
 owner_approved_at timestamptz);
INSERT INTO smart_payout.operational_proposals(id) VALUES(true);
CREATE TABLE smart_payout.documents (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), worker_id uuid NOT NULL REFERENCES smart_payout.worker_state(worker_id),
 version integer NOT NULL CHECK(version>0),object_path text NOT NULL UNIQUE,normalized_sha256 text NOT NULL CHECK(length(normalized_sha256)=64),
 consent_version text NOT NULL,submitted_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'review_pending' CHECK(state IN ('review_pending','accepted','correction','superseded','deletion_pending','deleted')),
 review_evidence_hash text,reviewed_by uuid,reviewed_at timestamptz,delete_after timestamptz,deleted_at timestamptz,
 UNIQUE(worker_id,version));
CREATE INDEX ON smart_payout.documents(worker_id,state);
ALTER TABLE smart_payout.documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE smart_payout.operational_proposals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_payout.documents,smart_payout.operational_proposals FROM PUBLIC,anon,authenticated;
GRANT ALL ON smart_payout.documents,smart_payout.operational_proposals TO service_role;
-- Strict private bridge: reuse an EXISTING authoritative payout. Never create a second payout.
CREATE TABLE smart_payout.canonical_binding (
 transfer_id uuid PRIMARY KEY REFERENCES smart_payout.transfers(id),payout_id uuid NOT NULL UNIQUE,
 attempt_id uuid UNIQUE,created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE smart_payout.canonical_binding ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON smart_payout.canonical_binding FROM PUBLIC,anon,authenticated;
GRANT ALL ON smart_payout.canonical_binding TO service_role;
CREATE FUNCTION smart_payout.isolated_claim(tid uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE t smart_payout.transfers;b smart_payout.canonical_binding;p public.worker_payouts;r text;c record;BEGIN
 -- Physical isolated DB guard, not caller-settable flags. This can NEVER claim on hosted production.
 IF current_database()<>'smart_payout_rehearsal' OR session_user<>'test_owner' THEN RAISE EXCEPTION 'isolated_database_required';END IF;
 SELECT * INTO t FROM smart_payout.transfers WHERE id=tid FOR UPDATE;
 SELECT * INTO b FROM smart_payout.canonical_binding WHERE transfer_id=tid FOR UPDATE;
 IF b.payout_id IS NULL THEN RAISE EXCEPTION 'existing canonical payout required';END IF;
 IF t.status<>'prepared' OR b.attempt_id IS NOT NULL THEN RETURN NULL;END IF;
 SELECT * INTO p FROM public.worker_payouts WHERE id=b.payout_id FOR UPDATE;
 IF p.worker_id IS DISTINCT FROM t.worker_id OR round(p.payout_amount*100) IS DISTINCT FROM t.amount_paise THEN RAISE EXCEPTION 'canonical amount/worker mismatch';END IF;
 IF EXISTS(SELECT 1 FROM smart_payout.allocations a JOIN smart_payout.obligations o ON o.id=a.obligation_id
 WHERE a.transfer_id=tid AND a.active AND (o.state<>'allocated' OR NOT EXISTS(SELECT 1 FROM public.worker_payout_items i WHERE i.payout_id=p.id AND i.earning_id=o.earning_id AND i.active AND i.amount_inr*100=o.amount_paise)))
 OR EXISTS(SELECT 1 FROM public.worker_payout_items i WHERE i.payout_id=p.id AND i.active AND NOT EXISTS(SELECT 1 FROM smart_payout.allocations a JOIN smart_payout.obligations o ON o.id=a.obligation_id WHERE a.transfer_id=tid AND a.active AND o.earning_id=i.earning_id))
 THEN RAISE EXCEPTION 'exact canonical membership required';END IF;
 IF EXISTS(SELECT 1 FROM public.worker_payout_items i JOIN public.payout_owner_holds h ON h.earning_id=i.earning_id WHERE i.payout_id=p.id AND i.active AND h.released_at IS NULL) THEN RAISE EXCEPTION 'owner protected';END IF;
 -- Reservation and original canonical claim commit or roll back together. Existing caller guards remain.
 r:=smart_payout.reserve(tid);IF r NOT IN ('ok','already_reserved') THEN RAISE EXCEPTION 'reservation refused: %',r;END IF;
 IF t.method='bank' THEN
 SELECT * INTO c FROM public.claim_payout_for_initiation(p.id,'cashfree_imps');
 ELSE SELECT * INTO c FROM public.claim_upi_payout_for_initiation(p.id);END IF;
 IF c.attempt_id IS NULL THEN RAISE EXCEPTION 'canonical claim refused';END IF;
 UPDATE smart_payout.canonical_binding SET attempt_id=c.attempt_id WHERE transfer_id=tid;
 UPDATE smart_payout.transfers SET claimed_at=now(),status='processing' WHERE id=tid;
 UPDATE smart_payout.obligations SET state='processing' WHERE id IN (SELECT obligation_id FROM smart_payout.allocations WHERE transfer_id=tid AND active);
 RETURN jsonb_build_object('payout_id',p.id,'attempt_id',c.attempt_id,'idempotency_key',c.idempotency_key,'amount_paise',t.amount_paise,'destination_version',t.destination_version,'beneficiary_ref',t.beneficiary_ref,'method',CASE t.method WHEN 'bank' THEN 'neft' ELSE 'upi' END);
END$$;
-- Public canonical claims/senders/settings remain byte-for-byte unchanged.
REVOKE ALL ON FUNCTION smart_payout.isolated_claim(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION smart_payout.isolated_claim(uuid) TO service_role;
COMMIT;
-- Follow-up private document readers/review. Storage operations remain in the validated server adapter.
BEGIN;
CREATE FUNCTION smart_payout.my_documents() RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE wid uuid;BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'login required';END IF;
 SELECT id INTO wid FROM public.workers WHERE user_id=auth.uid()::text AND deleted_at IS NULL;
 IF wid IS NULL THEN RAISE EXCEPTION 'worker identity unavailable';END IF;
 RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'version',version,'status',state,'submitted_at',submitted_at,'reviewed_at',reviewed_at,'deleted_at',deleted_at) ORDER BY version DESC) FROM smart_payout.documents WHERE worker_id=wid),'[]'::jsonb);
END$$;
CREATE FUNCTION smart_payout.review_document(did uuid,accepted boolean,evidence text,note text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE d smart_payout.documents;BEGIN
 IF auth.uid() IS NULL OR NOT coalesce(public.is_admin(),false) THEN RAISE EXCEPTION 'admin required';END IF;
 IF length(trim(note))<10 OR length(evidence)<16 THEN RAISE EXCEPTION 'review evidence and reason required';END IF;
 SELECT * INTO d FROM smart_payout.documents WHERE id=did FOR UPDATE;
 IF d.id IS NULL OR d.state<>'review_pending' OR EXISTS(SELECT 1 FROM smart_payout.documents WHERE worker_id=d.worker_id AND version>d.version) THEN RAISE EXCEPTION 'stale document version';END IF;
 UPDATE smart_payout.documents SET state=CASE WHEN accepted THEN 'accepted' ELSE 'correction' END,review_evidence_hash=evidence,reviewed_by=auth.uid(),reviewed_at=now() WHERE id=did;
 INSERT INTO smart_payout.journal(event_key,event_type,evidence_hash,actor,reason) VALUES('document-review:'||did,'document_review',evidence,auth.uid(),note);
 -- Document review alone does NOT set ownership acceptance or activate Cashfree/bank eligibility.
 RETURN CASE WHEN accepted THEN 'accepted' ELSE 'correction' END;
END$$;
REVOKE ALL ON FUNCTION smart_payout.my_documents(),smart_payout.review_document(uuid,boolean,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION smart_payout.my_documents(),smart_payout.review_document(uuid,boolean,text,text) TO authenticated;
COMMIT;
