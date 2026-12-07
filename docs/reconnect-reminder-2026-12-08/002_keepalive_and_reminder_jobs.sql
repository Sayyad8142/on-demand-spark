-- STAGED — NOT APPLIED. Run only after the staged fcm-keepalive (with key check) and
-- run-reconnect-reminders are deployed and verified with a manual authorized call.
-- Uses the existing vault secret 'didi_maintenance_internal_key'; no key is written in SQL.

-- Replace the broken placeholder job 28 (YOUR_PROJECT_REF → DNS failure every 30 min).
select cron.unschedule('fcm-keepalive-job');
select cron.schedule('fcm-keepalive-job', '*/30 * * * *', $job$
  SELECT net.http_post(
    url := 'https://paywwbuqycovjopryele.supabase.co/functions/v1/fcm-keepalive',
    headers := jsonb_build_object('Content-Type','application/json','x-didi-maintenance-key',s.decrypted_secret),
    body := '{}'::jsonb
  ) FROM vault.decrypted_secrets s WHERE s.name='didi_maintenance_internal_key';
$job$);

-- Inactivity reminder: hourly during 10:00–17:59 IST (04:30–12:30 UTC) = 8 runs/day.
select cron.schedule('run-reconnect-reminders', '30 4-11 * * *', $job$
  SELECT net.http_post(
    url := 'https://paywwbuqycovjopryele.supabase.co/functions/v1/run-reconnect-reminders',
    headers := jsonb_build_object('Content-Type','application/json','x-didi-maintenance-key',s.decrypted_secret),
    body := '{}'::jsonb
  ) FROM vault.decrypted_secrets s WHERE s.name='didi_maintenance_internal_key';
$job$);

-- Verification (HTTP outcome, not SQL success):
-- select status_code, error_msg, created from net._http_response order by created desc limit 10;
-- select * from public.admin_reconnect_scheduler_health;
