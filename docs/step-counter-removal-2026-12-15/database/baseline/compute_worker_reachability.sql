CREATE OR REPLACE FUNCTION public.compute_worker_reachability(p_worker_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_heartbeat_age interval;
  v_no_ack integer;
  v_has_token boolean;
  v_notif_perm boolean;
  v_score integer := 100;
  v_status text := 'healthy';
BEGIN
  SELECT 
    CASE WHEN last_heartbeat_at IS NOT NULL THEN now() - last_heartbeat_at ELSE interval '999 hours' END,
    COALESCE(no_ack_count, 0),
    fcm_token IS NOT NULL,
    COALESCE(notification_permission_granted, true)
  INTO v_heartbeat_age, v_no_ack, v_has_token, v_notif_perm
  FROM public.workers WHERE id = p_worker_id;

  -- No token = unreachable
  IF NOT v_has_token THEN
    v_score := 0;
    v_status := 'unreachable';
  ELSE
    -- Heartbeat stale (>2 min) = risky, (>5 min) = unreachable
    IF v_heartbeat_age > interval '5 minutes' THEN
      v_score := v_score - 50;
    ELSIF v_heartbeat_age > interval '2 minutes' THEN
      v_score := v_score - 25;
    END IF;

    -- No ack history penalizes
    IF v_no_ack >= 5 THEN
      v_score := v_score - 30;
    ELSIF v_no_ack >= 3 THEN
      v_score := v_score - 15;
    END IF;

    -- No notification permission
    IF NOT v_notif_perm THEN
      v_score := v_score - 20;
    END IF;

    IF v_score <= 20 THEN
      v_status := 'unreachable';
    ELSIF v_score <= 60 THEN
      v_status := 'risky';
    ELSE
      v_status := 'healthy';
    END IF;
  END IF;

  -- Update worker record
  UPDATE public.workers 
  SET reachability_status = v_status, reachability_score = v_score
  WHERE id = p_worker_id;

  RETURN v_status;
END;
$function$;
