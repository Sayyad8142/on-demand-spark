-- STAGED ONLY — owner approval is required before production execution.
-- Additive, read-only login eligibility contract. No worker rows, grants, RLS or auth configuration change.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '2min';

-- Refuse to overwrite an independently installed function with either new signature.
do $$
begin
  if to_regprocedure('public.check_worker_login_eligibility(text)') is not null
    or to_regprocedure('public.get_my_login_eligibility()') is not null then
    raise exception 'LOGIN_ELIGIBILITY_BASELINE_CHANGED';
  end if;
end $$;

-- Signed-out precheck: only a minimal status crosses the security boundary.
-- No worker id, auth user id, name, block reason, approval detail or profile is returned.
create function public.check_worker_login_eligibility(p_phone text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
-- LOGIN ELIGIBILITY CONTRACT V1
declare
  v_digits text := regexp_replace(coalesce(p_phone, ''), '[^0-9]', '', 'g');
  v_phone10 text;
begin
  if not (v_digits ~ '^[6-9][0-9]{9}$' or v_digits ~ '^91[6-9][0-9]{9}$') then
    raise exception 'invalid_phone' using errcode = '22023';
  end if;
  v_phone10 := right(v_digits, 10);

  if not exists (
    select 1 from public.workers w
    where w.deleted_at is null
      and right(regexp_replace(w.phone, '[^0-9]', '', 'g'), 10) = v_phone10
  ) then
    return jsonb_build_object('contract_version', 1, 'status', 'not_registered');
  end if;

  -- A duplicate legacy phone group fails closed if any live row is restricted.
  if exists (
    select 1 from public.workers w
    where w.deleted_at is null
      and right(regexp_replace(w.phone, '[^0-9]', '', 'g'), 10) = v_phone10
      and (w.is_blocked or w.approval_status = 'suspended')
  ) then
    return jsonb_build_object('contract_version', 1, 'status', 'restricted');
  end if;

  -- Pending/rejected approval still controls work, not whether the worker may
  -- authenticate to see the existing account status and support experience.
  return jsonb_build_object('contract_version', 1, 'status', 'eligible');
end $$;

revoke all on function public.check_worker_login_eligibility(text) from public;
grant execute on function public.check_worker_login_eligibility(text) to anon, authenticated;

-- Post-verification and sensitive revalidation: identity comes only from the
-- verified session. The function accepts no phone, worker id or user id input.
create function public.get_my_login_eligibility()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
-- OWN VERIFIED LOGIN ELIGIBILITY CONTRACT V1
declare
  v_phone text := '+' || regexp_replace(coalesce(auth.jwt() ->> 'phone', auth.jwt() ->> 'phone_number', ''), '[^0-9]', '', 'g');
  v_phone10 text := right(regexp_replace(coalesce(auth.jwt() ->> 'phone', auth.jwt() ->> 'phone_number', ''), '[^0-9]', '', 'g'), 10);
begin
  if auth.uid() is null or not public.verified_worker_phone_matches(v_phone) then
    raise exception 'verified_phone_required' using errcode = '42501';
  end if;

  if exists (
    select 1 from public.workers w
    where w.user_id = auth.uid()::text and w.deleted_at is null
  ) then
    -- A stale/mismatched linkage must never be repaired from a phone match.
    if not exists (
      select 1 from public.workers w
      where w.user_id = auth.uid()::text and w.deleted_at is null
        and right(regexp_replace(w.phone, '[^0-9]', '', 'g'), 10) = v_phone10
    ) then
      return jsonb_build_object('contract_version', 1, 'status', 'recovery_required');
    end if;
    if exists (
      select 1 from public.workers w
      where w.user_id = auth.uid()::text and w.deleted_at is null
        and (w.is_blocked or w.approval_status = 'suspended')
    ) then
      return jsonb_build_object('contract_version', 1, 'status', 'restricted');
    end if;
    return jsonb_build_object('contract_version', 1, 'status', 'eligible');
  end if;

  if exists (
    select 1 from public.workers w
    where w.deleted_at is null
      and right(regexp_replace(w.phone, '[^0-9]', '', 'g'), 10) = v_phone10
  ) then
    return jsonb_build_object('contract_version', 1, 'status', 'recovery_required');
  end if;

  return jsonb_build_object('contract_version', 1, 'status', 'not_registered');
end $$;

revoke all on function public.get_my_login_eligibility() from public, anon;
grant execute on function public.get_my_login_eligibility() to authenticated;

commit;
