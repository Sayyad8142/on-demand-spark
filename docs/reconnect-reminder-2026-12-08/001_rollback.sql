-- Rollback for 001 (does not touch last_verified_app_open_at values).
select cron.unschedule('run-reconnect-reminders') where exists (select 1 from cron.job where jobname='run-reconnect-reminders');
drop trigger if exists trg_reconnect_after_open on public.workers;
drop function if exists public._reconnect_after_open();
drop view if exists public.admin_reconnect_scheduler_health;
drop function if exists public.report_reconnect_reminder_event(uuid, text);
drop function if exists public.mark_reconnect_reminder(uuid, text, text, text, text);
drop function if exists public.reserve_reconnect_reminder(uuid, text);
drop function if exists public.reconnect_reminder_candidates(timestamptz);
drop function if exists public._reconnect_followup(uuid, text);
update public.reconnect_reminder_config set enabled = false;
-- Tables kept for audit; drop manually only after export:
-- drop table public.worker_reconnect_reminder_events; drop table public.worker_reconnect_reminders;
