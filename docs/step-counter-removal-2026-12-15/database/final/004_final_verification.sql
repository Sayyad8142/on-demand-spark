-- READ ONLY. Run after final 001/002/003 and save the result with the private audit.
WITH fingerprints AS (
  SELECT md5(regexp_replace(pg_get_functiondef('public.recalc_worker_priority_score_one(uuid)'::regprocedure),'\s+$','')) AS priority,
    md5(regexp_replace(pg_get_functiondef('public.trg_auto_reach_event_from_movement()'::regprocedure),'\s+$','')) AS movement,
    md5(regexp_replace(pg_get_functiondef('public.compute_worker_reachability(uuid)'::regprocedure),'\s+$','')) AS reachability
), history AS (
  SELECT count(*) AS historical_step_events,
    count(DISTINCT worker_id) AS historical_step_workers,
    count(*) FILTER (WHERE created_at>=now()-interval '7 days') AS recent_step_events
  FROM public.worker_reach_events
  WHERE source='auto' AND note LIKE 'auto-detected: %' AND reach_outcome='not_reached'
), genuine AS (
  SELECT count(*) AS recent_genuine_not_reached
  FROM public.worker_reach_events
  WHERE reach_outcome='not_reached' AND created_at>=now()-interval '7 days'
    AND NOT public.is_step_generated_reach_event(source,note)
), settings AS (
  SELECT
    coalesce((SELECT value FROM public.ops_settings WHERE key='dispatch.heartbeat_auto_offline_enabled'),'off') AS auto_offline,
    coalesce((SELECT value FROM public.ops_settings WHERE key='dispatch.connection_freshness_hours'),'0') AS freshness_hours,
    coalesce((SELECT value FROM public.ops_settings WHERE key='dispatch.strict_reachability_filter'),'off') AS strict_filter
)
SELECT f.priority='f3fcdfaf14d2b4a2e215764d1838ed8f' AS score_policy_ok,
  f.movement='21d24f7ff617b572000635f3737e46f9' AS legacy_penalty_shield_ok,
  f.reachability='0d832b19c0a33f33a84afd351cfb03e8' AS connectivity_policy_ok,
  h.*, g.*, s.*
FROM fingerprints f CROSS JOIN history h CROSS JOIN genuine g CROSS JOIN settings s;

-- Confirm retained history tables remain present; no rows are changed or returned.
SELECT c.relname AS retained_history_table
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='public' AND c.relkind='r'
  AND c.relname IN ('booking_worker_movement_checks','worker_live_steps','worker_passive_movement','worker_reach_events')
ORDER BY c.relname;
