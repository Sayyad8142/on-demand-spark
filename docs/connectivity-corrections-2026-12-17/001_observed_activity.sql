-- STAGED ONLY. Admin must review, back up and obtain execution approval.
-- Additive original-time ledger. Does not overwrite receipt-time legacy worker fields.
begin;
create table public.worker_foreground_open_events (
  event_id uuid primary key,
  worker_id uuid not null references public.workers(id),
  observed_at timestamptz not null,
  received_at timestamptz not null default now()
);
grant select on public.worker_foreground_open_events to authenticated;
grant all on public.worker_foreground_open_events to service_role;
alter table public.worker_foreground_open_events enable row level security;
create policy foreground_events_read on public.worker_foreground_open_events for select to authenticated
  using (worker_id = public._my_worker_id() or public.is_admin());
create index foreground_events_worker_time on public.worker_foreground_open_events(worker_id, observed_at desc);

create table public.worker_foreground_activity (
  worker_id uuid primary key references public.workers(id),
  last_observed_open_at timestamptz not null,
  last_open_received_at timestamptz not null,
  last_event_id uuid not null references public.worker_foreground_open_events(event_id)
);
grant select on public.worker_foreground_activity to authenticated;
grant all on public.worker_foreground_activity to service_role;
alter table public.worker_foreground_activity enable row level security;
create policy foreground_activity_read on public.worker_foreground_activity for select to authenticated
  using (worker_id = public._my_worker_id() or public.is_admin());

create function public.record_verified_app_open_observed(_observed_at timestamptz, _event_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare w uuid; e public.worker_foreground_open_events;
begin
  if auth.uid() is null then return jsonb_build_object('success',false,'code','UNAUTHORIZED'); end if;
  w := public._my_worker_id();
  if w is null or not exists (select 1 from public.workers where id=w and user_id=auth.uid()::text and deleted_at is null)
    then return jsonb_build_object('success',false,'code','UNAUTHORIZED'); end if;
  if _event_id is null or _observed_at is null or _observed_at > now()+interval '5 minutes' or _observed_at < now()-interval '7 days'
    then return jsonb_build_object('success',false,'code','INVALID_OBSERVATION'); end if;
  insert into public.worker_foreground_open_events(event_id,worker_id,observed_at)
    values (_event_id,w,_observed_at) on conflict do nothing;
  select * into e from public.worker_foreground_open_events where event_id=_event_id;
  if e.worker_id is distinct from w or e.observed_at is distinct from _observed_at
    then return jsonb_build_object('success',false,'code','INVALID_REPLAY'); end if;
  insert into public.worker_foreground_activity(worker_id,last_observed_open_at,last_open_received_at,last_event_id)
    values(w,e.observed_at,e.received_at,e.event_id)
  on conflict(worker_id) do update set last_observed_open_at=excluded.last_observed_open_at,
    last_open_received_at=excluded.last_open_received_at,last_event_id=excluded.last_event_id
    where excluded.last_observed_open_at > public.worker_foreground_activity.last_observed_open_at;
  return jsonb_build_object('success',true,'observed_at',e.observed_at,'received_at',e.received_at);
end $$;
revoke all on function public.record_verified_app_open_observed(timestamptz,uuid) from public,anon;
grant execute on function public.record_verified_app_open_observed(timestamptz,uuid) to authenticated;
commit;
