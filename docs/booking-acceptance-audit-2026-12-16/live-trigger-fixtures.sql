-- READ-ONLY AUDIT FIXTURES. Captured deployed definitions, 16 Dec 2026.
-- Used only by isolated tests; NOT a migration or deployment package.

CREATE OR REPLACE FUNCTION public.log_booking_offer_server_events()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_ev text;
BEGIN
  BEGIN
    IF NEW.push_sent_at IS NOT NULL AND (TG_OP = 'INSERT' OR OLD.push_sent_at IS NULL) THEN
      INSERT INTO booking_offer_events(booking_request_id, booking_id, worker_id, event_type, source, occurred_at)
      VALUES (NEW.id, NEW.booking_id, NEW.worker_id, 'push_sent', 'server', NEW.push_sent_at)
      ON CONFLICT DO NOTHING;
    END IF;
    IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
      v_ev := CASE NEW.status
        WHEN 'accepted' THEN 'server_accepted'
        WHEN 'rejected' THEN 'server_rejected'
        WHEN 'lost' THEN 'server_lost'
        WHEN 'timeout' THEN 'server_expired'
        WHEN 'expired' THEN 'server_expired'
        WHEN 'expired_unsent' THEN 'server_expired'
        WHEN 'unreachable' THEN 'server_unreachable'
        WHEN 'not_delivered' THEN 'server_not_delivered'
        ELSE NULL END;
      IF v_ev IS NOT NULL THEN
        INSERT INTO booking_offer_events(booking_request_id, booking_id, worker_id, event_type, source)
        VALUES (NEW.id, NEW.booking_id, NEW.worker_id, v_ev, 'server')
        ON CONFLICT DO NOTHING;
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'offer event log failed: %', SQLERRM; -- never block dispatch
  END;
  RETURN NEW;
END $function$;

CREATE OR REPLACE FUNCTION public._guard_worker_offer_write()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
BEGIN
  IF current_user NOT IN ('authenticated','anon') OR COALESCE(public.is_admin(), false) THEN
    RETURN NEW;
  END IF;
  IF public.offer_generation_required() THEN
    RAISE EXCEPTION 'offer_write_forbidden: use the offer-v2 actions' USING ERRCODE = '42501';
  END IF;
  IF NEW.booking_id IS DISTINCT FROM OLD.booking_id OR NEW.worker_id IS DISTINCT FROM OLD.worker_id
     OR NEW.timeout_at IS DISTINCT FROM OLD.timeout_at OR NEW.offered_at IS DISTINCT FROM OLD.offered_at
     OR NEW.first_timeout_at IS DISTINCT FROM OLD.first_timeout_at OR NEW.unacked_retry_at IS DISTINCT FROM OLD.unacked_retry_at
     OR NEW.redelivery_count IS DISTINCT FROM OLD.redelivery_count OR NEW.last_reoffered_at IS DISTINCT FROM OLD.last_reoffered_at
     OR NEW.order_sequence IS DISTINCT FROM OLD.order_sequence OR NEW.wave_number IS DISTINCT FROM OLD.wave_number
     OR NEW.selected_at IS DISTINCT FROM OLD.selected_at OR NEW.dispatch_route IS DISTINCT FROM OLD.dispatch_route
     OR NEW.offer_generation IS DISTINCT FROM OLD.offer_generation THEN
    RAISE EXCEPTION 'offer_write_forbidden: protected offer column' USING ERRCODE = '42501';
  END IF;
  IF NEW.status IS DISTINCT FROM OLD.status
     AND NOT (OLD.status = 'pending' AND NEW.status = 'rejected' AND OLD.timeout_at > clock_timestamp()) THEN
    RAISE EXCEPTION 'offer_write_forbidden: status change' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $function$;
