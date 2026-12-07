-- STAGED — NOT APPLIED. Inactivity ("Stay Connected") reminder backend.
-- Requires owner approval + a verified database backup before running.
-- Touches no booking, dispatch, availability, pricing, payout or OTP object.

-- 1. Lifecycle record: one row per reminder, append-only event log.
create table if not exists public.worker_reconnect_reminders (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null,
  state text not null default 'eligible',
  token_fingerprint text,              -- sha256 prefix only, never the token
  reserved_at timestamptz not null default now(),
  attempted_at timestamptz, fcm_accepted_at timestamptz, fcm_message_name text,
  device_received_at timestamptz, displayed_at timestamptz, display_mode text,
  clicked_at timestamptz, remind_later_at timestamptz,
  app_reopened_at timestamptz, token_synchronized_at timestamptz, connectivity_verified_at timestamptz,
  failed_at timestamptz, failure_class text, failure_code text,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.worker_reconnect_reminder_events (
  id bigserial primary key,
  reminder_id uuid not null references public.worker_reconnect_reminders(id) on delete cascade,
  event text not null,
  source text not null check (source in ('server','device')),
  created_at timestamptz not null default now(),
  unique (reminder_id, event)
);
grant all on public.worker_reconnect_reminders, public.worker_reconnect_reminder_events to service_role;
grant select on public.worker_reconnect_reminders, public.worker_reconnect_reminder_events to authenticated;
grant usage on sequence public.worker_reconnect_reminder_events_id_seq to service_role;
alter table public.worker_reconnect_reminders enable row level security;
alter table public.worker_reconnect_reminder_events enable row level security;
create policy "Admins read reminders" on public.worker_reconnect_reminders for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create policy "Admins read reminder events" on public.worker_reconnect_reminder_events for select to authenticated using (public.has_role(auth.uid(), 'admin'));
create index if not exists worker_reconnect_reminders_worker_idx on public.worker_reconnect_reminders (worker_id, reserved_at desc);

-- 2. Follow-ups: richer reasons + required action, still deduped by the existing open unique index.
alter table public.worker_reconnect_followups drop constraint if exists worker_reconnect_followups_reason_check;
alter table public.worker_reconnect_followups add constraint worker_reconnect_followups_reason_check
  check (reason in ('missing_fcm_token','invalid_fcm_token','unregistered_fcm_token','sender_mismatch','no_response','notifications_disabled'));
alter table public.worker_reconnect_followups add column if not exists required_action text;
alter table public.worker_reconnect_followups add column if not exists last_seen_at timestamptz not null default now();
alter table public.worker_reconnect_followups add column if not exists occurrences int not null default 1;

create or replace function public._reconnect_followup(_worker uuid, _reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.worker_reconnect_followups (worker_id, reason, required_action)
  values (_worker, _reason, case _reason
    when 'missing_fcm_token' then 'Call the worker: ask them to open Didi Now and sign in; notifications must be allowed.'
    when 'invalid_fcm_token' then 'Call the worker: ask them to open Didi Now once so the phone re-registers.'
    when 'unregistered_fcm_token' then 'App likely uninstalled or data cleared: ask the worker to reinstall/open Didi Now and sign in.'
    when 'sender_mismatch' then 'Old or wrong app build: ask the worker to update Didi Now from Play Store.'
    when 'notifications_disabled' then 'Ask the worker to allow notifications for Didi Now in phone settings.'
    else 'Reminder not opened: call the worker.' end)
  on conflict (worker_id, reason) where resolved_at is null
  do update set last_seen_at = now(), occurrences = worker_reconnect_followups.occurrences + 1, updated_at = now();
end $$;
revoke all on function public._reconnect_followup(uuid, text) from public, anon, authenticated;
grant execute on function public._reconnect_followup(uuid, text) to service_role;

-- 3. Rollout baseline. Never back-fills last_verified_app_open_at.
create table if not exists public.reconnect_reminder_config (
  id boolean primary key default true check (id),
  enabled boolean not null default false,
  rollout_at timestamptz,
  max_per_run int not null default 20 check (max_per_run between 1 and 100),
  cohort_days int not null default 3 check (cohort_days between 1 and 7),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
grant select on public.reconnect_reminder_config to authenticated;
grant all on public.reconnect_reminder_config to service_role;
alter table public.reconnect_reminder_config enable row level security;
create policy "Admins read reminder config" on public.reconnect_reminder_config for select to authenticated using (public.has_role(auth.uid(), 'admin'));
insert into public.reconnect_reminder_config (id) values (true) on conflict do nothing;
-- Owner GO step (later, separately): update reconnect_reminder_config set enabled = true, rollout_at = now();

-- 4. Eligibility (server mirror of src/lib/reconnectReminder.ts decideReconnectReminder).
create or replace function public.reconnect_reminder_candidates(_now timestamptz default now())
returns table (worker_id uuid, action text, reason text)
language sql stable security definer set search_path = public as $$
  with cfg as (
    select enabled, rollout_at, max_per_run, cohort_days from reconnect_reminder_config where id
  ), base as (
    select w.id, w.fcm_token, w.fcm_token_status
    from workers w, cfg
    where cfg.enabled and cfg.rollout_at is not null
      and w.approval_status = 'approved' and coalesce(w.is_active, false) and not coalesce(w.is_blocked, false)
      and (w.blocked_until is null or w.blocked_until < _now) and w.deleted_at is null
      and not w.reconnect_paused_by_worker and not w.reconnect_paused_by_admin
      and coalesce(w.fcm_token_status, '') <> 'missing'            -- logged out
      and exists (select 1 from worker_availability a where a.worker_id = w.id and coalesce(array_length(a.slots, 1), 0) > 0)
      and not exists (select 1 from bookings b where b.worker_id = w.id and b.status not in ('completed','cancelled','pending','expired','rejected'))
      and _now - cfg.rollout_at >= interval '72 hours' + make_interval(days => (abs(hashtext(w.id::text)) % cfg.cohort_days))
      and (w.last_verified_app_open_at is null or w.last_verified_app_open_at <= _now - interval '72 hours')
      and (w.last_reconnect_reminder_at is null or w.last_reconnect_reminder_at <= _now - interval '72 hours')
  )
  select id,
    case when fcm_token is null or fcm_token_status <> 'active' then 'admin_followup' else 'send_reminder' end,
    case when fcm_token is null then 'missing_fcm_token' when fcm_token_status <> 'active' then 'invalid_fcm_token' else null end
  from base, cfg
  where (fcm_token is null or fcm_token_status <> 'active')
     or extract(hour from (_now at time zone 'Asia/Kolkata')) between 10 and 17
  limit (select max_per_run from cfg);
$$;
revoke all on function public.reconnect_reminder_candidates(timestamptz) from public, anon, authenticated;
grant execute on function public.reconnect_reminder_candidates(timestamptz) to service_role;

-- 5. Atomic cooldown reservation: row lock + recheck; returns the reminder id or null.
create or replace function public.reserve_reconnect_reminder(_worker uuid, _token_fingerprint text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_last timestamptz;
begin
  select last_reconnect_reminder_at into v_last from workers where id = _worker for update;
  if not found or (v_last is not null and v_last > now() - interval '72 hours') then return null; end if;
  perform set_config('app.reconnect_rpc', '1', true);
  update workers set last_reconnect_reminder_at = now() where id = _worker;
  perform set_config('app.reconnect_rpc', '', true);
  insert into worker_reconnect_reminders (worker_id, token_fingerprint, expires_at)
  values (_worker, _token_fingerprint, now() + interval '3 hours') returning id into v_id;
  insert into worker_reconnect_reminder_events (reminder_id, event, source) values (v_id, 'eligible', 'server');
  return v_id;
end $$;
revoke all on function public.reserve_reconnect_reminder(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_reconnect_reminder(uuid, text) to service_role;

-- 6. Server-side step recording (sender only).
create or replace function public.mark_reconnect_reminder(_id uuid, _event text, _class text default null, _code text default null, _message_name text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if _event not in ('attempted','fcm_accepted','failed','expired','admin_followup_required') then raise exception 'bad event'; end if;
  insert into worker_reconnect_reminder_events (reminder_id, event, source) values (_id, _event, 'server') on conflict do nothing;
  update worker_reconnect_reminders set state = _event, updated_at = now(),
    attempted_at = case when _event='attempted' then now() else attempted_at end,
    fcm_accepted_at = case when _event='fcm_accepted' then now() else fcm_accepted_at end,
    fcm_message_name = coalesce(_message_name, fcm_message_name),
    failed_at = case when _event in ('failed','expired') then now() else failed_at end,
    failure_class = coalesce(_class, failure_class), failure_code = coalesce(_code, failure_code)
  where id = _id;
end $$;
revoke all on function public.mark_reconnect_reminder(uuid, text, text, text, text) from public, anon, authenticated;
grant execute on function public.mark_reconnect_reminder(uuid, text, text, text, text) to service_role;

-- 7. Device-reported steps: worker identity from the session only; own reminders only; unexpired.
create or replace function public.report_reconnect_reminder_event(_reminder_id uuid, _event text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_worker uuid := public._my_worker_id(); v_n int;
begin
  if v_worker is null then return jsonb_build_object('success', false, 'code', 'UNAUTHORIZED'); end if;
  if _event not in ('device_received','overlay_displayed','notification_displayed','button_clicked','remind_later','expired') then
    return jsonb_build_object('success', false, 'code', 'BAD_EVENT'); end if;
  update worker_reconnect_reminders set updated_at = now(),
    state = case when state in ('failed','admin_followup_required') then state else _event end,
    device_received_at = case when _event='device_received' then coalesce(device_received_at, now()) else device_received_at end,
    displayed_at = case when _event in ('overlay_displayed','notification_displayed') then coalesce(displayed_at, now()) else displayed_at end,
    display_mode = case when _event='overlay_displayed' then 'overlay' when _event='notification_displayed' then coalesce(display_mode,'notification') else display_mode end,
    clicked_at = case when _event='button_clicked' then coalesce(clicked_at, now()) else clicked_at end,
    remind_later_at = case when _event='remind_later' then coalesce(remind_later_at, now()) else remind_later_at end
  where id = _reminder_id and worker_id = v_worker and created_at > now() - interval '24 hours';
  get diagnostics v_n = row_count;
  if v_n > 0 then insert into worker_reconnect_reminder_events (reminder_id, event, source) values (_reminder_id, _event, 'device') on conflict do nothing; end if;
  return jsonb_build_object('success', v_n > 0);
end $$;
revoke all on function public.report_reconnect_reminder_event(uuid, text) from public, anon;
grant execute on function public.report_reconnect_reminder_event(uuid, text) to authenticated;

-- 8. Reopen / token / connectivity are derived from server truth, never claimed by the phone.
create or replace function public._reconnect_after_open() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.last_verified_app_open_at is distinct from old.last_verified_app_open_at then
    update worker_reconnect_reminders set app_reopened_at = coalesce(app_reopened_at, new.last_verified_app_open_at), state = 'app_reopened', updated_at = now()
     where worker_id = new.id and app_reopened_at is null and reserved_at < new.last_verified_app_open_at and reserved_at > now() - interval '7 days';
  end if;
  if new.fcm_token_updated_at is distinct from old.fcm_token_updated_at and new.fcm_token_status = 'active' then
    update worker_reconnect_reminders set token_synchronized_at = coalesce(token_synchronized_at, now()), updated_at = now()
     where worker_id = new.id and app_reopened_at is not null and token_synchronized_at is null and reserved_at > now() - interval '7 days';
    update worker_reconnect_followups set resolved_at = now(), note = coalesce(note,'') || ' auto-resolved: token re-registered'
     where worker_id = new.id and resolved_at is null and reason in ('missing_fcm_token','invalid_fcm_token','unregistered_fcm_token');
  end if;
  -- Connectivity = a later device receipt of any FCM (not a Firebase accept).
  if new.last_notification_received_at is distinct from old.last_notification_received_at then
    update worker_reconnect_reminders set connectivity_verified_at = coalesce(connectivity_verified_at, new.last_notification_received_at), state = 'connectivity_verified', updated_at = now()
     where worker_id = new.id and app_reopened_at is not null and connectivity_verified_at is null and new.last_notification_received_at > app_reopened_at;
  end if;
  return new;
end $$;
drop trigger if exists trg_reconnect_after_open on public.workers;
create trigger trg_reconnect_after_open after update of last_verified_app_open_at, fcm_token_updated_at, last_notification_received_at on public.workers
  for each row execute function public._reconnect_after_open();

-- 9. Scheduler health view for Admin (HTTP outcome, not SQL success).
create or replace view public.admin_reconnect_scheduler_health with (security_invoker = true) as
select j.jobname, j.active, d.status as last_sql_status, d.start_time as last_run,
  (select count(*) from net._http_response r where r.created > now() - interval '24 hours' and r.error_msg is not null) as http_errors_24h
from cron.job j left join lateral (select status, start_time from cron.job_run_details x where x.jobid = j.jobid order by start_time desc limit 1) d on true
where j.jobname in ('run-reconnect-reminders','fcm-keepalive-job');
revoke all on public.admin_reconnect_scheduler_health from anon, authenticated;
grant select on public.admin_reconnect_scheduler_health to service_role;
