CREATE OR REPLACE FUNCTION public.trg_auto_reach_event_from_movement()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_user_id uuid;
BEGIN
  IF NEW.checked_at IS NOT NULL
     AND (NEW.low_movement_flag = true OR NEW.movement_status = 'not_started') THEN
    IF NOT EXISTS (
      SELECT 1 FROM worker_reach_events
      WHERE booking_id = NEW.booking_id AND worker_id = NEW.worker_id AND source = 'auto'
    ) THEN
      SELECT user_id INTO v_user_id FROM bookings WHERE id = NEW.booking_id;
      INSERT INTO worker_reach_events (
        booking_id, worker_id, user_id, reach_outcome, source, note
      ) VALUES (
        NEW.booking_id, NEW.worker_id, v_user_id, 'not_reached', 'auto',
        'auto-detected: ' || COALESCE(NEW.low_movement_reason, NEW.movement_status)
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
